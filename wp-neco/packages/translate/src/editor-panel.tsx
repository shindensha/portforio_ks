/**
 * Editor panel "翻訳（WP-NECO）" (design §7.5.1, §7.5.6, §7.5.8).
 *
 * - Translates the saved post into the chosen languages as linked drafts (Polylang).
 * - For an existing translation, only the blocks that changed in the source are re-translated.
 *   Blocks a person edited in the translation are kept unless explicitly chosen.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useRef, useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import {
	Button,
	CheckboxControl,
	ExternalLink,
	Notice,
	PanelBody,
	SelectControl,
	Spinner,
} from '@wordpress/components';
import { engineFor, keepAwake, plamoLang } from './engine';
import { translatePost } from './content';
import { lookup, message, prepare, saveDraft, type Prepared } from './api';
import { LicenseNotice, licenseAccepted } from './license';
import { CompareModal } from './compare';

const config = ( window as any ).necoTranslate || {};

export default function Panel() {
	const { postId, dirty, saving } = useSelect( ( s: any ) => {
		const editor = s( 'core/editor' );
		return {
			postId: Number( editor.getCurrentPostId() ) || 0,
			dirty: editor.isEditedPostDirty(),
			saving: editor.isSavingPost(),
		};
	}, [] );
	const [ data, setData ] = useState< Prepared | null >( null );
	const [ error, setError ] = useState( '' );
	const [ targets, setTargets ] = useState< string[] >( [] );
	const [ overwrite, setOverwrite ] = useState< Record< string, number[] > >(
		{}
	);
	const [ engine, setEngine ] = useState( 'browser' );
	const [ status, setStatus ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const [ results, setResults ] = useState<
		Record<
			string,
			{ editUrl?: string; error?: string; skipped?: string[] }
		>
	>( {} );
	const [ accepted, setAccepted ] = useState( licenseAccepted() );
	const abort = useRef< AbortController | null >( null );
	const [ comparing, setComparing ] = useState< string | null >( null );

	const reload = () => {
		if ( ! postId ) {
			return;
		}
		prepare( postId )
			.then( ( prepared ) => {
				setData( prepared );
				setError( '' );
			} )
			.catch( ( e ) => setError( message( e ) ) );
	};
	useEffect( reload, [ postId, saving ] ); // eslint-disable-line react-hooks/exhaustive-deps

	if ( ! config.available ) {
		return (
			<Notice status="warning" isDismissible={ false }>
				{ __( '翻訳には Polylang が必要です。', 'wp-neco' ) }
			</Notice>
		);
	}
	if ( error ) {
		return (
			<Notice status="error" isDismissible={ false }>
				{ error }
			</Notice>
		);
	}
	if ( ! data ) {
		return <Spinner />;
	}
	if ( ! data.post.lang ) {
		return (
			<Notice status="warning" isDismissible={ false }>
				{ __(
					'この記事の言語が設定されていません。Polylang の「言語」で設定して保存してください。',
					'wp-neco'
				) }
			</Notice>
		);
	}
	const others = data.languages.filter( ( l ) => l.slug !== data.post.lang );
	const sourceLang = data.languages.find(
		( l ) => l.slug === data.post.lang
	);

	const run = async () => {
		const controller = new AbortController();
		abort.current = controller;
		setBusy( true );
		setResults( {} );
		const release = await keepAwake();
		const chosen = engineFor( engine );
		try {
			await chosen.load( setStatus, controller.signal );
			for ( const slug of targets ) {
				const lang = data.languages.find( ( l ) => l.slug === slug );
				const existing = data.translations[ slug ];
				const changed = existing ? existing.updates.changed : undefined;
				const protectedBlocks = existing
					? existing.updates.human.filter(
							( i ) => ! ( overwrite[ slug ] || [] ).includes( i )
					  )
					: [];
				const only =
					existing && changed
						? changed.filter(
								( i ) => ! protectedBlocks.includes( i )
						  )
						: undefined;
				try {
					const source = plamoLang(
						data.post.lang,
						sourceLang?.locale
					);
					const target = plamoLang( slug, lang?.locale );
					const result = await translatePost( data.post, {
						engine: chosen,
						source,
						target,
						glossary: data.glossary,
						lookup: ( texts ) =>
							lookup( texts, data.post.lang, slug ),
						signal: controller.signal,
						progress: ( done, total ) =>
							setStatus(
								sprintf(
									/* translators: 1: language, 2: done, 3: total */ __(
										'%1$s：%2$d / %3$d',
										'wp-neco'
									),
									lang?.name || slug,
									done,
									total
								)
							),
						only,
						keepFrom: only ? existing?.content : undefined,
					} );
					const saved = await saveDraft( data.post.id, {
						lang: slug,
						title: result.title,
						excerpt: result.excerpt,
						content: result.content,
						segments: result.segments,
					} );
					setResults( ( r ) => ( {
						...r,
						[ slug ]: {
							editUrl: saved.editUrl,
							skipped: result.skipped,
						},
					} ) );
				} catch ( e ) {
					if ( controller.signal.aborted ) {
						throw e;
					}
					setResults( ( r ) => ( {
						...r,
						[ slug ]: { error: message( e ) },
					} ) );
				}
			}
			setStatus( __( '完了しました。', 'wp-neco' ) );
		} catch ( e ) {
			setStatus( message( e ) );
		} finally {
			release();
			setBusy( false );
			reload();
		}
	};

	return (
		<>
			{ comparing && (
				<CompareModal
					data={ data }
					lang={ comparing }
					onClose={ () => setComparing( null ) }
					onSaved={ reload }
				/>
			) }
			<PanelBody>
				{ dirty && (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'保存していない変更があります。保存してから翻訳してください（翻訳するのは保存済みの内容です）。',
							'wp-neco'
						) }
					</Notice>
				) }
				<p>
					{ sprintf(
						/* translators: %s: language name */ __(
							'原文の言語：%s',
							'wp-neco'
						),
						sourceLang?.name || data.post.lang
					) }
				</p>
				{ others.map( ( lang ) => {
					const existing = data.translations[ lang.slug ];
					const changed = existing?.updates.changed.length || 0;
					const human = existing?.updates.human || [];
					const conflict = human.filter(
						( i ) => existing?.updates.changed.includes( i )
					);
					let state: string = __( '未翻訳', 'wp-neco' );
					if ( existing ) {
						state = changed
							? sprintf(
									/* translators: %d: number of blocks */ __(
										'翻訳済み・原文の変更 %d ブロック',
										'wp-neco'
									),
									changed
							  )
							: __( '翻訳済み・最新', 'wp-neco' );
					}
					return (
						<div key={ lang.slug } className="neco-tr-lang">
							<CheckboxControl
								__nextHasNoMarginBottom
								label={ `${ lang.name }（${ state }）` }
								checked={ targets.includes( lang.slug ) }
								disabled={
									busy ||
									( !! existing &&
										! changed &&
										! existing.updates.stale )
								}
								onChange={ ( on: boolean ) =>
									setTargets(
										on
											? [ ...targets, lang.slug ]
											: targets.filter(
													( t ) => t !== lang.slug
											  )
									)
								}
							/>
							{ existing?.editUrl && (
								<ExternalLink href={ existing.editUrl }>
									{ __( '翻訳を編集', 'wp-neco' ) }
								</ExternalLink>
							) }
							{ existing?.preview && data.post.preview && (
								<Button
									variant="link"
									className="neco-tr-compare-open"
									onClick={ () => setComparing( lang.slug ) }
								>
									{ __(
										'並べて確認（ボタンのはみ出し）',
										'wp-neco'
									) }
								</Button>
							) }
							{ conflict.length > 0 && (
								<div className="neco-tr-conflict">
									<p>
										{ __(
											'人が編集したブロックの原文が変わっています。上書きするブロックを選んでください（選ばないブロックは今の訳文を残します）。',
											'wp-neco'
										) }
									</p>
									{ conflict.map( ( index ) => (
										<CheckboxControl
											key={ index }
											__nextHasNoMarginBottom
											label={ sprintf(
												/* translators: %d: block position */ __(
													'%d 番目のブロックを機械翻訳で上書き',
													'wp-neco'
												),
												index + 1
											) }
											checked={ (
												overwrite[ lang.slug ] || []
											).includes( index ) }
											onChange={ ( on: boolean ) =>
												setOverwrite( {
													...overwrite,
													[ lang.slug ]: on
														? [
																...( overwrite[
																	lang.slug
																] || [] ),
																index,
														  ]
														: (
																overwrite[
																	lang.slug
																] || []
														  ).filter(
																( i ) =>
																	i !== index
														  ),
												} )
											}
										/>
									) ) }
								</div>
							) }
							{ results[ lang.slug ]?.error && (
								<Notice status="error" isDismissible={ false }>
									{ results[ lang.slug ].error }
								</Notice>
							) }
							{ results[ lang.slug ]?.editUrl && (
								<Notice
									status="success"
									isDismissible={ false }
								>
									<ExternalLink
										href={ results[ lang.slug ].editUrl! }
									>
										{ __(
											'翻訳の下書きを開く',
											'wp-neco'
										) }
									</ExternalLink>
									{ !! results[ lang.slug ].skipped
										?.length && (
										<p>
											{ sprintf(
												/* translators: %s: block names */ __(
													'翻訳しなかったブロック：%s',
													'wp-neco'
												),
												results[
													lang.slug
												].skipped!.join( '、' )
											) }
										</p>
									) }
								</Notice>
							) }
						</div>
					);
				} ) }
				{ config.local?.localEnabled && (
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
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
				{ ! accepted ? (
					<LicenseNotice onAccept={ () => setAccepted( true ) } />
				) : (
					<div className="neco-tr-actions">
						<Button
							variant="primary"
							disabled={ busy || dirty || ! targets.length }
							onClick={ run }
						>
							{ __( '翻訳の下書きを作成・更新', 'wp-neco' ) }
						</Button>
						{ busy && (
							<Button
								variant="secondary"
								onClick={ () => abort.current?.abort() }
							>
								{ __( '中止', 'wp-neco' ) }
							</Button>
						) }
					</div>
				) }
				{ status && (
					<p className="neco-tr-status" role="status">
						{ busy && <Spinner /> }
						{ status }
					</p>
				) }
				<p className="description">
					{ __(
						'翻訳中はこのタブを開いたままにしてください。翻訳は下書きとして保存され、公開は確認してから行います。',
						'wp-neco'
					) }
				</p>
				{ config.canBulk && (
					<ExternalLink href={ config.bulkUrl }>
						{ __( 'サイト全体をまとめて翻訳する', 'wp-neco' ) }
					</ExternalLink>
				) }
			</PanelBody>
		</>
	);
}
