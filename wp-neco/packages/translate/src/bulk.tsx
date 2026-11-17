/**
 * "WP-NECO → 翻訳" bulk screen (design §7.5.7): create a job (scope and target languages) and
 * run this browser as a worker. Each item is leased for 5 minutes and the lease is renewed every
 * minute while it is translated (a long article can take longer); closing the tab or a sleeping
 * PC lets any session continue later. Failed items can be retried; reasons are listed.
 */
import { __, sprintf } from '@wordpress/i18n';
import { createRoot, useEffect, useRef, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import domReady from '@wordpress/dom-ready';
import {
	Button,
	CheckboxControl,
	Notice,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { engineFor, keepAwake, plamoLang } from './engine';
import { translatePost } from './content';
import { lookup, message } from './api';
import { LicenseNotice, licenseAccepted } from './license';
import './editor.css';

const config = ( window as any ).necoTranslate || {};

interface Job {
	id: number;
	status: string;
	sourceLang: string;
	targetLangs: string[];
	createdAt: string;
	counts: Record< string, number >;
	failed: Array< {
		id: number;
		post: number;
		title: string;
		lang: string;
		error: string;
	} >;
}

/**
 * A path no cache on the way can answer from memory (a unique query each time).
 *
 * @param path REST path.
 */
function fresh( path: string ): string {
	return `${ path }${
		path.includes( '?' ) ? '&' : '?'
	}_neco=${ Date.now().toString( 36 ) }${ Math.random()
		.toString( 36 )
		.slice( 2, 8 ) }`;
}

/** A random lease key for one run (32 letters and digits). */
function leaseKey(): string {
	const bytes = new Uint8Array( 16 );
	window.crypto.getRandomValues( bytes );
	return Array.from( bytes, ( b ) =>
		b.toString( 16 ).padStart( 2, '0' )
	).join( '' );
}

/**
 * Holds the browser-wide "bulk translation" lock (Web Locks) while a run lasts. Resolves to the
 * release function, or null when another tab holds it. Browsers without Web Locks always run.
 */
export function holdTab(): Promise< ( () => void ) | null > {
	const locks = ( navigator as any ).locks;
	if ( ! locks?.request ) {
		return Promise.resolve( () => {} );
	}
	return new Promise( ( resolve ) => {
		locks
			.request(
				'neco-translate-bulk',
				{ ifAvailable: true },
				( lock: unknown ) => {
					if ( ! lock ) {
						resolve( null );
						return undefined;
					}
					return new Promise< void >( ( done ) => resolve( done ) );
				}
			)
			.catch( () => resolve( () => {} ) );
	} );
}
function Glossary() {
	const [ terms, setTerms ] = useState<
		Array< {
			source: string;
			target: string;
			lang: string;
			noTranslate: boolean;
		} >
	>( [] );
	const [ saved, setSaved ] = useState( '' );
	useEffect( () => {
		apiFetch( { path: '/neco/v1/translate/glossary' } ).then(
			( list: any ) => setTerms( list || [] )
		);
	}, [] );
	const update = ( i: number, patch: any ) =>
		setTerms(
			terms.map( ( t, j ) => ( j === i ? { ...t, ...patch } : t ) )
		);
	return (
		<div className="neco-tr-bulk__card">
			<h2>{ __( '用語集', 'wp-neco' ) }</h2>
			<p>
				{ __(
					'固有名詞の訳語や、翻訳しない語（製品名など）を登録します。',
					'wp-neco'
				) }
			</p>
			{ terms.map( ( term, i ) => (
				<div key={ i } className="neco-tr-bulk__grid">
					<TextControl
						__nextHasNoMarginBottom
						label={ __( '原文の語', 'wp-neco' ) }
						value={ term.source }
						onChange={ ( source: string ) =>
							update( i, { source } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						label={ __( '訳語', 'wp-neco' ) }
						value={ term.target }
						disabled={ term.noTranslate }
						onChange={ ( target: string ) =>
							update( i, { target } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						label={ __( '言語', 'wp-neco' ) }
						value={ term.lang }
						options={ [
							{ value: '', label: __( 'すべて', 'wp-neco' ) },
							...( config.languages || [] ).map(
								( [ slug, name ]: [ string, string ] ) => ( {
									value: slug,
									label: name,
								} )
							),
						] }
						onChange={ ( lang: string ) => update( i, { lang } ) }
					/>
					<CheckboxControl
						__nextHasNoMarginBottom
						label={ __( '翻訳しない', 'wp-neco' ) }
						checked={ term.noTranslate }
						onChange={ ( noTranslate: boolean ) =>
							update( i, { noTranslate } )
						}
					/>
				</div>
			) ) }
			<Button
				variant="secondary"
				onClick={ () =>
					setTerms( [
						...terms,
						{
							source: '',
							target: '',
							lang: '',
							noTranslate: false,
						},
					] )
				}
			>
				{ __( '語を追加', 'wp-neco' ) }
			</Button>{ ' ' }
			<Button
				variant="primary"
				onClick={ () =>
					apiFetch( {
						path: '/neco/v1/translate/glossary',
						method: 'POST',
						data: { terms },
					} ).then( ( list: any ) => {
						setTerms( list );
						setSaved( __( '保存しました。', 'wp-neco' ) );
					} )
				}
			>
				{ __( '用語集を保存', 'wp-neco' ) }
			</Button>
			{ saved && <span className="neco-tr-saved"> { saved }</span> }
		</div>
	);
}

function App() {
	const [ jobs, setJobs ] = useState< Job[] >( [] );
	const [ types, setTypes ] = useState< string[] >( [ 'post' ] );
	const [ statuses, setStatuses ] = useState< string[] >( [ 'publish' ] );
	const [ after, setAfter ] = useState( '' );
	const [ targets, setTargets ] = useState< string[] >( [] );
	const [ engine, setEngine ] = useState( 'browser' );
	const [ running, setRunning ] = useState< number | null >( null );
	const [ log, setLog ] = useState< string[] >( [] );
	const [ error, setError ] = useState( '' );
	const [ accepted, setAccepted ] = useState( licenseAccepted() );
	const abort = useRef< AbortController | null >( null );

	const say = ( line: string ) =>
		setLog( ( lines ) =>
			[
				`${ new Date().toLocaleTimeString() } ${ line }`,
				...lines,
			].slice( 0, 200 )
		);
	const reload = () =>
		apiFetch( { path: '/neco/v1/translate/jobs' } )
			.then( ( list: any ) => setJobs( list || [] ) )
			.catch( ( e ) => setError( message( e ) ) );
	useEffect( () => {
		reload();
	}, [] );

	const create = async () => {
		setError( '' );
		try {
			await apiFetch( {
				path: '/neco/v1/translate/jobs',
				method: 'POST',
				data: {
					scope: {
						post_types: types,
						statuses,
						modified_after: after,
					},
					targets,
				},
			} );
			reload();
		} catch ( e ) {
			setError( message( e ) );
		}
	};

	const work = async ( job: Job ) => {
		// One run per screen: a second start (double click) would lease items twice.
		if ( abort.current ) {
			return;
		}
		const controller = new AbortController();
		abort.current = controller;
		// One run per browser: another tab running the bulk translation would take the same
		// items over (and load a second model).
		const releaseTab = await holdTab();
		if ( ! releaseTab ) {
			abort.current = null;
			say(
				__(
					'別のタブで一括翻訳を実行中です。そのタブで終わるのを待つか、そのタブを閉じてから実行してください。',
					'wp-neco'
				)
			);
			return;
		}
		setRunning( job.id );
		// This run's lease key: sent with each lease and kept by the server as the item's token,
		// so the run does not depend on reading the token back from the response.
		const runKey = leaseKey();
		const release = await keepAwake();
		const chosen = engineFor( engine );
		const glossary = ( await apiFetch( {
			path: '/neco/v1/translate/glossary',
		} ).catch( () => [] ) ) as any[];
		try {
			await chosen.load( say, controller.signal );
			// eslint-disable-next-line no-constant-condition
			while ( true ) {
				controller.signal.throwIfAborted();
				let leased: any;
				try {
					leased = await apiFetch( {
						path: fresh(
							`/neco/v1/translate/jobs/${ job.id }/lease`
						),
						method: 'POST',
						data: { lease: runKey },
					} );
				} catch ( e: any ) {
					if ( e?.code === 'neco_locked' ) {
						await new Promise( ( resolve ) =>
							setTimeout( resolve, 2000 )
						);
						continue;
					}
					throw e;
				}
				if ( leased.done ) {
					say( __( 'すべての項目が終わりました。', 'wp-neco' ) );
					break;
				}
				const { item, source } = leased;
				// The server says whether this run's key became the item's token (the key itself
				// is not sent back, so nothing on the way can change it).
				if ( leased.keyAccepted !== true ) {
					throw new Error(
						leased.keyReceived === false
							? __(
									'サーバーがこの画面の合言葉を受け取れませんでした。送った内容が途中（セキュリティ機能など）で削られている可能性があります。',
									'wp-neco'
							  )
							: __(
									'サーバーがこの画面の合言葉を記録できませんでした。プラグインを最新の版に入れ替えてから、もう一度実行してください。',
									'wp-neco'
							  )
					);
				}
				say(
					sprintf(
						/* translators: 1: title, 2: language */ __(
							'「%1$s」を %2$s に翻訳しています…',
							'wp-neco'
						),
						source?.title || item.postId,
						item.targetLang
					)
				);
				const title = source?.title || item.postId;
				// Keep the item while it is being translated.
				const renew = window.setInterval( () => {
					apiFetch( {
						path: fresh(
							`/neco/v1/translate/items/${ item.id }/renew`
						),
						method: 'POST',
						data: { lease: runKey },
					} ).catch( () => {} );
				}, 60000 );
				let stage: 'translate' | 'save' = 'translate';
				try {
					if ( ! source ) {
						throw new Error(
							__( '原文が見つかりません。', 'wp-neco' )
						);
					}
					const result = await translatePost( source, {
						engine: chosen,
						source: plamoLang( source.lang ),
						target: plamoLang( item.targetLang ),
						glossary,
						lookup: ( texts ) =>
							lookup( texts, source.lang, item.targetLang ),
						signal: controller.signal,
						progress: ( done: number, total: number ) =>
							say(
								sprintf(
									/* translators: 1: title, 2: language, 3: done, 4: total */ __(
										'「%1$s」を %2$s に翻訳しています…（%3$d / %4$d）',
										'wp-neco'
									),
									title,
									item.targetLang,
									done,
									total
								)
							),
					} );
					controller.signal.throwIfAborted();
					stage = 'save';
					await apiFetch( {
						path: fresh(
							`/neco/v1/translate/items/${ item.id }/complete`
						),
						method: 'POST',
						data: {
							lease: runKey,
							lang: item.targetLang,
							title: result.title,
							excerpt: result.excerpt,
							content: result.content,
							segments: result.segments,
						},
					} );
					say( __( '下書きを保存しました。', 'wp-neco' ) );
				} catch ( e: any ) {
					if ( controller.signal.aborted ) {
						throw e;
					}
					const reason = message( e );
					say(
						stage === 'save'
							? sprintf(
									/* translators: %s: reason */
									__( '失敗（翻訳後の保存）：%s', 'wp-neco' ),
									reason
							  )
							: sprintf(
									/* translators: %s: reason */
									__( '失敗（翻訳中）：%s', 'wp-neco' ),
									reason
							  )
					);
					// A screen that no longer holds the item cannot report it either.
					if (
						e?.code !== 'neco_tr_structure' &&
						e?.code !== 'neco_tr_lease'
					) {
						await apiFetch( {
							path: fresh(
								`/neco/v1/translate/items/${ item.id }/fail`
							),
							method: 'POST',
							data: { lease: runKey, error: message( e ) },
						} ).catch( () => {} );
					}
				} finally {
					window.clearInterval( renew );
				}
				reload();
			}
		} catch ( e ) {
			say( message( e ) );
		} finally {
			if ( abort.current === controller ) {
				abort.current = null;
			}
			releaseTab();
			release();
			setRunning( null );
			reload();
		}
	};

	const typeOptions: Array< { name: string; label: string } > =
		config.postTypes || [];
	const languages: Array< [ string, string ] > = (
		config.languages || []
	).filter( ( [ slug ]: [ string ] ) => slug !== config.defaultLang );

	return (
		<div className="neco-tr-bulk">
			{ error && (
				<Notice
					status="error"
					isDismissible
					onRemove={ () => setError( '' ) }
				>
					{ error }
				</Notice>
			) }
			<div className="neco-tr-bulk__card">
				<h2>{ __( '一括翻訳ジョブを作る', 'wp-neco' ) }</h2>
				<p>
					{ sprintf(
						/* translators: %s: language */ __(
							'原文の言語：%s（Polylang の既定の言語）',
							'wp-neco'
						),
						config.defaultLang
					) }
				</p>
				<div className="neco-tr-bulk__grid">
					<div>
						<strong>{ __( '投稿タイプ', 'wp-neco' ) }</strong>
						{ typeOptions.map( ( type ) => (
							<CheckboxControl
								key={ type.name }
								__nextHasNoMarginBottom
								label={ type.label }
								checked={ types.includes( type.name ) }
								onChange={ ( on: boolean ) =>
									setTypes(
										on
											? [ ...types, type.name ]
											: types.filter(
													( t ) => t !== type.name
											  )
									)
								}
							/>
						) ) }
					</div>
					<div>
						<strong>{ __( '公開状態', 'wp-neco' ) }</strong>
						{ [
							[ 'publish', __( '公開', 'wp-neco' ) ],
							[ 'draft', __( '下書き', 'wp-neco' ) ],
							[ 'private', __( '非公開', 'wp-neco' ) ],
						].map( ( [ value, label ] ) => (
							<CheckboxControl
								key={ value }
								__nextHasNoMarginBottom
								label={ label }
								checked={ statuses.includes( value ) }
								onChange={ ( on: boolean ) =>
									setStatuses(
										on
											? [ ...statuses, value ]
											: statuses.filter(
													( s ) => s !== value
											  )
									)
								}
							/>
						) ) }
					</div>
					<div>
						<strong>{ __( '翻訳先', 'wp-neco' ) }</strong>
						{ languages.map( ( [ slug, name ] ) => (
							<CheckboxControl
								key={ slug }
								__nextHasNoMarginBottom
								label={ name }
								checked={ targets.includes( slug ) }
								onChange={ ( on: boolean ) =>
									setTargets(
										on
											? [ ...targets, slug ]
											: targets.filter(
													( t ) => t !== slug
											  )
									)
								}
							/>
						) ) }
					</div>
					<TextControl
						__nextHasNoMarginBottom
						type="date"
						label={ __(
							'この日以降に更新した記事だけ（任意）',
							'wp-neco'
						) }
						value={ after }
						onChange={ setAfter }
					/>
				</div>
				<p className="description">
					{ __(
						'翻訳先の言語の記事がすでにある原文は対象にしません（重複して作りません）。',
						'wp-neco'
					) }
				</p>
				<Button
					variant="primary"
					disabled={ ! targets.length || ! types.length }
					onClick={ create }
				>
					{ __( 'ジョブを作成', 'wp-neco' ) }
				</Button>
			</div>

			<div className="neco-tr-bulk__card">
				<h2>{ __( 'ジョブ', 'wp-neco' ) }</h2>
				{ config.local?.localEnabled && (
					<SelectControl
						__nextHasNoMarginBottom
						label={ __( '翻訳エンジン', 'wp-neco' ) }
						value={ engine as 'browser' | 'local' }
						options={ [
							{
								value: 'browser',
								label: __(
									'標準（このブラウザーで 0.8B）',
									'wp-neco'
								),
							},
							{
								value: 'local',
								label: __( '高品質（PC の 8B）', 'wp-neco' ),
							},
						] }
						onChange={ setEngine }
					/>
				) }
				{ ! accepted && (
					<LicenseNotice onAccept={ () => setAccepted( true ) } />
				) }
				{ ! jobs.length && (
					<p>{ __( 'まだジョブはありません。', 'wp-neco' ) }</p>
				) }
				{ jobs.map( ( job ) => {
					const total = Object.values( job.counts ).reduce(
						( a, b ) => a + b,
						0
					);
					return (
						<div key={ job.id } className="neco-tr-job">
							<p>
								<strong>#{ job.id }</strong>{ ' ' }
								{ job.targetLangs.join( ', ' ) } —{ ' ' }
								{ sprintf(
									/* translators: 1: done, 2: total, 3: failed */
									__(
										'完了 %1$d / %2$d、失敗 %3$d',
										'wp-neco'
									),
									job.counts.done || 0,
									total,
									job.counts.failed || 0
								) }{ ' ' }
								{ running === job.id ? (
									<Button
										variant="secondary"
										onClick={ () => abort.current?.abort() }
									>
										{ __( '停止', 'wp-neco' ) }
									</Button>
								) : (
									<Button
										variant="primary"
										disabled={
											running !== null ||
											! accepted ||
											( job.counts.pending || 0 ) +
												( job.counts.leased || 0 ) ===
												0
										}
										onClick={ () => work( job ) }
									>
										{ __(
											'このブラウザーで翻訳を進める',
											'wp-neco'
										) }
									</Button>
								) }{ ' ' }
								{ ( job.counts.failed || 0 ) > 0 && (
									<Button
										variant="tertiary"
										onClick={ () =>
											apiFetch( {
												path: `/neco/v1/translate/jobs/${ job.id }/retry`,
												method: 'POST',
											} ).then( reload )
										}
									>
										{ __(
											'失敗した項目を再試行',
											'wp-neco'
										) }
									</Button>
								) }
							</p>
							{ job.failed.length > 0 && (
								<ul>
									{ job.failed.map( ( item ) => (
										<li key={ item.id }>
											{ item.title }（{ item.lang }）：
											{ item.error }
										</li>
									) ) }
								</ul>
							) }
						</div>
					);
				} ) }
				{ log.length > 0 && (
					<div className="neco-tr-bulk__log" role="log">
						{ log.map( ( line, i ) => (
							<div key={ i }>{ line }</div>
						) ) }
					</div>
				) }
			</div>
			<Glossary />
		</div>
	);
}

domReady( () => {
	const root = document.getElementById( 'neco-translate-bulk' );
	if ( ! root ) {
		return;
	}
	// Core blocks, so translated content is regenerated with their save functions.
	( window as any ).wp?.blockLibrary?.registerCoreBlocks?.();
	createRoot( root ).render( <App /> );
} );
