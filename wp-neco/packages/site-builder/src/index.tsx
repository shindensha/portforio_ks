/**
 * "ひな形からサイトを作る" (presentation release §1): the wizard.
 *
 * 1. ひな形を選ぶ — the finished sample (PC and phone) and the scope.
 * 2. 素材を入れる — one input of 店名・紹介文・画像・問い合わせ先 fills every page; the
 *    sample follows the input; optional sections can be left out.
 * 3. 確認       — pages, navigation and home page that will be proposed; missing required
 *    materials lead back to their field.
 * 4. 下書きを作成 — drafts only (a retry resumes the same request), with "取り消す" that
 *    removes the drafts nobody edited.
 * 5. 適用       — publish / home page / new menu, each one ticked explicitly.
 */
import { createRoot, useEffect, useRef, useState } from '@wordpress/element';
import domReady from '@wordpress/dom-ready';
import apiFetch from '@wordpress/api-fetch';
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	CheckboxControl,
	Notice,
	Spinner,
	TextControl,
	TextareaControl,
} from '@wordpress/components';
import './builder.css';

interface Field {
	key: string;
	label: string;
	required?: boolean;
	multiline?: boolean;
	type?: 'text' | 'image' | 'url' | 'email';
	example?: string;
}
interface Template {
	id: string;
	title: string;
	description: string;
	scopes: Record< string, string >;
	materials: Field[];
	sections: Record<
		string,
		{ label: string; required: boolean; why: string; lesson: string }
	>;
	pages: Record< string, { title: string; slug: string; scope: string } >;
}
interface PageResult {
	role: string;
	id: number;
	title: string;
	status: string;
	edit: string;
	preview: string;
	resumed?: boolean;
	edited?: boolean;
}
type Materials = Record< string, any >;

const STORE = 'neco-site-builder';

function load(): any {
	try {
		return JSON.parse( window.localStorage.getItem( STORE ) || 'null' );
	} catch {
		return null;
	}
}
function save( value: any ) {
	try {
		if ( value ) {
			window.localStorage.setItem( STORE, JSON.stringify( value ) );
		} else {
			window.localStorage.removeItem( STORE );
		}
	} catch {
		// Storage unavailable: the wizard still works, without resuming.
	}
}
function newRequest(): string {
	const random =
		( window.crypto as any )?.randomUUID?.() ||
		`${ Date.now().toString( 36 ) }-${ Math.random()
			.toString( 36 )
			.slice( 2, 10 ) }`;
	return String( random )
		.replace( /[^A-Za-z0-9-]/g, '' )
		.slice( 0, 64 );
}

function feature( value: string | undefined, example: string | undefined ) {
	const [ title, text ] = String( value || example || '' ).split( /[｜|]/ );
	return { title: title?.trim() || '', text: text?.trim() || '' };
}

/**
 * The finished sample, drawn with the user's materials (examples until filled).
 * @param root0
 * @param root0.template
 * @param root0.materials
 * @param root0.sections
 * @param root0.device
 */
function Sample( {
	template,
	materials,
	sections,
	device,
}: {
	template: Template;
	materials: Materials;
	sections: string[];
	device: 'pc' | 'phone';
} ) {
	const value = ( key: string ) => {
		const field = template.materials.find( ( item ) => item.key === key );
		return materials[ key ] || field?.example || '';
	};
	const image = materials.image?.url;
	return (
		<div
			className={ `neco-sb-sample is-${ device }` }
			aria-label={
				device === 'pc'
					? __( '完成見本（PC）', 'wp-neco' )
					: __( '完成見本（スマホ）', 'wp-neco' )
			}
		>
			<div className="neco-sb-sample__bar">
				<span>{ value( 'shopName' ) }</span>
				<span className="neco-sb-sample__menu" aria-hidden="true">
					{ device === 'pc' ? '店舗案内　ご予約' : '≡' }
				</span>
			</div>
			<div
				className={ `neco-sb-sample__hero${
					image ? ' has-image' : ''
				}` }
			>
				<div>
					<small>{ value( 'shopName' ) }</small>
					<strong>{ value( 'tagline' ) }</strong>
					<p>{ value( 'intro' ) }</p>
					<span className="neco-sb-sample__btn">
						{ __( '予約する', 'wp-neco' ) }
					</span>
				</div>
				{ image && <img src={ image } alt="" /> }
			</div>
			{ sections.includes( 'features' ) && (
				<div className="neco-sb-sample__section">
					<b>
						{ sprintf(
							/* translators: %s: shop */
							__( '%sの3つのこだわり', 'wp-neco' ),
							value( 'shopName' )
						) }
					</b>
					<div className="neco-sb-sample__cards">
						{ [ 1, 2, 3 ].map( ( n ) => {
							const f = feature(
								materials[ `feature${ n }` ],
								template.materials.find(
									( item ) => item.key === `feature${ n }`
								)?.example
							);
							return (
								<div key={ n } className="neco-sb-sample__card">
									<i>0{ n }</i>
									<b>{ f.title }</b>
									<span>{ f.text }</span>
								</div>
							);
						} ) }
					</div>
				</div>
			) }
			{ sections.includes( 'info' ) && (
				<div className="neco-sb-sample__section">
					<b>{ __( '店舗情報', 'wp-neco' ) }</b>
					<dl>
						{ [
							[ '住所', 'address' ],
							[ '営業時間', 'hours' ],
							[ '電話', 'phone' ],
						].map( ( [ label, key ] ) =>
							value( key ) ? (
								<div key={ key }>
									<dt>{ label }</dt>
									<dd>{ value( key ) }</dd>
								</div>
							) : null
						) }
					</dl>
				</div>
			) }
			<div className="neco-sb-sample__band">
				<b>{ __( 'ご予約・お問い合わせ', 'wp-neco' ) }</b>
				<span className="neco-sb-sample__btn is-light">
					{ __( '予約する', 'wp-neco' ) }
				</span>
			</div>
		</div>
	);
}

function pickImage( onPick: ( image: { id: number; url: string } ) => void ) {
	const media = ( window as any ).wp?.media;
	if ( ! media ) {
		return;
	}
	const frame = media( {
		title: __( 'お店の写真を選ぶ', 'wp-neco' ),
		library: { type: 'image' },
		multiple: false,
	} );
	frame.on( 'select', () => {
		const item = frame.state().get( 'selection' ).first().toJSON();
		onPick( {
			id: item.id,
			url: item.sizes?.large?.url || item.url,
		} );
	} );
	frame.open();
}

const ROLE_LABEL: Record< string, string > = {
	home: __( 'トップ', 'wp-neco' ),
	about: __( '店舗案内', 'wp-neco' ),
	contact: __( 'ご予約・お問い合わせ', 'wp-neco' ),
};

function App() {
	const resume = load();
	const [ data, setData ] = useState< any >( null );
	const [ error, setError ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const [ step, setStep ] = useState< number >( resume?.step || 1 );
	const [ templateId, setTemplateId ] = useState< string >(
		resume?.template || 'small-shop'
	);
	const [ scope, setScope ] = useState< string >( resume?.scope || 'top' );
	const [ sections, setSections ] = useState< string[] | null >(
		resume?.sections || null
	);
	const [ materials, setMaterials ] = useState< Materials >(
		resume?.materials || {}
	);
	const [ request, setRequest ] = useState< string >(
		resume?.request || newRequest()
	);
	const [ plan, setPlan ] = useState< any >( null );
	const [ built, setBuilt ] = useState< PageResult[] | null >(
		resume?.built || null
	);
	const [ apply, setApply ] = useState( {
		publish: false,
		home: false,
		replaceHome: false,
		nav: false,
	} );
	const [ applied, setApplied ] = useState< any >( null );
	const [ cancelled, setCancelled ] = useState< any >( null );
	const fields = useRef< Record< string, HTMLElement | null > >( {} );

	useEffect( () => {
		apiFetch( { path: '/neco/v1/site-builder' } )
			.then( setData )
			.catch( ( e: any ) => setError( e?.message || String( e ) ) );
	}, [] );

	const template: Template | undefined = data?.templates?.find(
		( item: Template ) => item.id === templateId
	);
	const chosen =
		sections || ( template ? Object.keys( template.sections ) : [] );

	useEffect( () => {
		save(
			applied || cancelled
				? null
				: {
						step,
						template: templateId,
						scope,
						sections,
						materials,
						request,
						built,
				  }
		);
	}, [
		step,
		templateId,
		scope,
		sections,
		materials,
		request,
		built,
		applied,
		cancelled,
	] );

	// Reopened on the confirmation step (after a reload or a lost connection): the plan is
	// not stored, so it is asked again; the same request id is kept for the build.
	useEffect( () => {
		if ( ! data || step !== 3 || plan ) {
			return;
		}
		apiFetch< any >( {
			path: '/neco/v1/site-builder/plan',
			method: 'POST',
			data: { template: templateId, scope, sections: chosen, materials },
		} )
			.then( setPlan )
			.catch( ( e: any ) => {
				setError( e?.message || String( e ) );
				setStep( 2 );
			} );
		// eslint-disable-next-line react-hooks/exhaustive-deps -- only when the step is reopened.
	}, [ data, step, plan ] );

	if ( error && ! data ) {
		return (
			<Notice status="error" isDismissible={ false }>
				{ error }
			</Notice>
		);
	}
	if ( ! data || ! template ) {
		return <Spinner />;
	}

	const body = () => ( {
		template: templateId,
		scope,
		sections: chosen,
		materials,
	} );
	const call = async ( path: string, extra: any = {} ) => {
		setBusy( true );
		setError( '' );
		try {
			return await apiFetch< any >( {
				path: `/neco/v1/site-builder/${ path }`,
				method: 'POST',
				data: { ...body(), ...extra },
			} );
		} catch ( e: any ) {
			setError( e?.message || String( e ) );
			return null;
		} finally {
			setBusy( false );
		}
	};

	const toConfirm = async () => {
		const result = await call( 'plan' );
		if ( result ) {
			setPlan( result );
			setStep( 3 );
		}
	};
	const build = async () => {
		const result = await call( 'build', { request } );
		if ( result ) {
			setBuilt( result.pages );
			setStep( 4 );
		}
	};
	const cancel = async () => {
		const result = await call( 'cancel', { request } );
		if ( result ) {
			setCancelled( result );
			setBuilt( null );
		}
	};
	const doApply = async () => {
		const result = await call( 'apply', { request, ...apply } );
		if ( result ) {
			setApplied( result );
			setStep( 5 );
		}
	};
	const restart = () => {
		save( null );
		setRequest( newRequest() );
		setBuilt( null );
		setPlan( null );
		setApplied( null );
		setCancelled( null );
		setStep( 1 );
	};

	const STEPS = [
		__( 'ひな形を選ぶ', 'wp-neco' ),
		__( '素材を入れる', 'wp-neco' ),
		__( '確認', 'wp-neco' ),
		__( '下書きを作成', 'wp-neco' ),
		__( '適用', 'wp-neco' ),
	];

	return (
		<div className="neco-sb">
			<ol className="neco-sb__steps">
				{ STEPS.map( ( label, i ) => (
					<li
						key={ label }
						className={ [
							i + 1 === step && 'is-current',
							i + 1 < step && 'is-done',
						]
							.filter( Boolean )
							.join( ' ' ) }
						aria-current={ i + 1 === step ? 'step' : undefined }
					>
						{ i + 1 }. { label }
					</li>
				) ) }
			</ol>
			{ error && (
				<Notice status="error" onRemove={ () => setError( '' ) }>
					{ error }
				</Notice>
			) }
			<div className="neco-sb__grid">
				<div className="neco-sb__main">
					{ step === 1 && (
						<section>
							{ data.templates.map( ( item: Template ) => (
								<label
									key={ item.id }
									htmlFor={ `neco-template-${ item.id }` }
									aria-label={ item.title }
									className={ `neco-sb__template${
										item.id === templateId ? ' is-on' : ''
									}` }
								>
									<input
										type="radio"
										name="template"
										id={ `neco-template-${ item.id }` }
										checked={ item.id === templateId }
										onChange={ () =>
											setTemplateId( item.id )
										}
									/>
									<span>
										<strong>{ item.title }</strong>
										<span>{ item.description }</span>
									</span>
								</label>
							) ) }
							<fieldset className="neco-sb__scope">
								<legend>{ __( '作る範囲', 'wp-neco' ) }</legend>
								{ Object.entries( template.scopes ).map(
									( [ id, label ] ) => (
										<label
											key={ id }
											htmlFor={ `neco-scope-${ id }` }
										>
											<input
												type="radio"
												name="scope"
												id={ `neco-scope-${ id }` }
												checked={ scope === id }
												onChange={ () =>
													setScope( id )
												}
											/>
											{ label }
										</label>
									)
								) }
							</fieldset>
							<Button
								variant="primary"
								onClick={ () => setStep( 2 ) }
							>
								{ __( '素材を入れる', 'wp-neco' ) }
							</Button>
						</section>
					) }
					{ step === 2 && (
						<section>
							<p className="neco-sb__lead">
								{ __(
									'ここで入れた店名・紹介文・写真・問い合わせ先は、作るすべてのページに入ります。あとからページごとに直せます。★は必須です。',
									'wp-neco'
								) }
							</p>
							{ template.materials.map( ( field ) => (
								<div
									key={ field.key }
									className="neco-sb__field"
									ref={ ( node ) => {
										fields.current[ field.key ] = node;
									} }
								>
									{ field.type === 'image' && (
										<div>
											<span className="neco-sb__label">
												{ field.label }
											</span>
											{ materials.image?.url && (
												<img
													className="neco-sb__thumb"
													src={ materials.image.url }
													alt=""
												/>
											) }
											<Button
												variant="secondary"
												onClick={ () =>
													pickImage( ( image ) =>
														setMaterials( {
															...materials,
															image,
														} )
													)
												}
											>
												{ materials.image
													? __(
															'写真を変える',
															'wp-neco'
													  )
													: __(
															'写真を選ぶ',
															'wp-neco'
													  ) }
											</Button>
											{ materials.image && (
												<Button
													variant="tertiary"
													onClick={ () =>
														setMaterials( {
															...materials,
															image: null,
														} )
													}
												>
													{ __( '外す', 'wp-neco' ) }
												</Button>
											) }
											<p className="neco-sb__hint">
												{ __(
													'写真があると「左に文章・右に写真」のトップになります。',
													'wp-neco'
												) }
											</p>
										</div>
									) }
									{ field.type !== 'image' &&
										field.multiline && (
											<TextareaControl
												__nextHasNoMarginBottom
												label={ `${ field.label }${
													field.required ? ' ★' : ''
												}` }
												placeholder={ field.example }
												value={
													materials[ field.key ] || ''
												}
												onChange={ ( value: string ) =>
													setMaterials( {
														...materials,
														[ field.key ]: value,
													} )
												}
											/>
										) }
									{ field.type !== 'image' &&
										! field.multiline && (
											<TextControl
												__nextHasNoMarginBottom
												__next40pxDefaultSize
												type={
													[ 'url', 'email' ].includes(
														field.type || ''
													)
														? field.type
														: 'text'
												}
												label={ `${ field.label }${
													field.required ? ' ★' : ''
												}` }
												placeholder={ field.example }
												value={
													materials[ field.key ] || ''
												}
												onChange={ ( value: string ) =>
													setMaterials( {
														...materials,
														[ field.key ]: value,
													} )
												}
											/>
										) }
								</div>
							) ) }
							<fieldset className="neco-sb__sections">
								<legend>
									{ __(
										'トップに入れるまとまり',
										'wp-neco'
									) }
								</legend>
								{ Object.entries( template.sections ).map(
									( [ id, section ] ) => (
										<CheckboxControl
											key={ id }
											__nextHasNoMarginBottom
											label={ section.label }
											help={
												section.required
													? __(
															'必須（外せません）',
															'wp-neco'
													  )
													: undefined
											}
											disabled={ section.required }
											checked={ chosen.includes( id ) }
											onChange={ ( on: boolean ) =>
												setSections(
													on
														? [ ...chosen, id ]
														: chosen.filter(
																( item ) =>
																	item !== id
														  )
												)
											}
										/>
									)
								) }
							</fieldset>
							<div className="neco-sb__actions">
								<Button
									variant="tertiary"
									onClick={ () => setStep( 1 ) }
								>
									{ __( '戻る', 'wp-neco' ) }
								</Button>
								<Button
									variant="primary"
									isBusy={ busy }
									disabled={ busy }
									onClick={ toConfirm }
								>
									{ __( '確認する', 'wp-neco' ) }
								</Button>
							</div>
						</section>
					) }
					{ step === 3 && plan && (
						<section>
							{ plan.missing.length > 0 && (
								<Notice
									status="warning"
									isDismissible={ false }
								>
									<p>
										{ __(
											'必須の素材が足りません。',
											'wp-neco'
										) }
									</p>
									<ul>
										{ plan.missing.map( ( item: any ) => (
											<li key={ item.key }>
												<Button
													variant="link"
													onClick={ () => {
														setStep( 2 );
														window.setTimeout(
															() => {
																const node =
																	fields
																		.current[
																		item.key
																	];
																node?.scrollIntoView(
																	{
																		block: 'center',
																	}
																);
																node
																	?.querySelector< HTMLElement >(
																		'input,textarea'
																	)
																	?.focus();
															},
															50
														);
													} }
												>
													{ sprintf(
														/* translators: %s: field */
														__(
															'「%s」を入れる',
															'wp-neco'
														),
														item.label
													) }
												</Button>
											</li>
										) ) }
									</ul>
								</Notice>
							) }
							<h2>{ __( '作るもの', 'wp-neco' ) }</h2>
							<table className="widefat neco-sb__table">
								<thead>
									<tr>
										<th>{ __( 'ページ', 'wp-neco' ) }</th>
										<th>{ __( '状態', 'wp-neco' ) }</th>
									</tr>
								</thead>
								<tbody>
									{ plan.pages.map( ( page: any ) => (
										<tr key={ page.role }>
											<td>
												{ page.title }{ ' ' }
												<small>
													（
													{ ROLE_LABEL[ page.role ] }
													）
												</small>
											</td>
											<td>
												{ __(
													'下書き（公開はしません）',
													'wp-neco'
												) }
											</td>
										</tr>
									) ) }
								</tbody>
							</table>
							<ul className="neco-sb__facts">
								<li>
									{ sprintf(
										/* translators: %s: target */
										__(
											'予約ボタンの行き先：%s',
											'wp-neco'
										),
										plan.reserve
									) }
								</li>
								{ plan.nav.length > 0 && (
									<li>
										{ sprintf(
											/* translators: %s: items */
											__(
												'メニューの提案：トップ／%s（適用の画面で作るか選べます。今のメニューは変えません）',
												'wp-neco'
											),
											plan.nav.join( '／' )
										) }
									</li>
								) }
								<li>
									{ plan.home.current
										? sprintf(
												/* translators: %s: page */
												__(
													'今のトップページ：%s。',
													'wp-neco'
												),
												plan.home.current
										  )
										: '' }
									{ plan.home.note }
								</li>
							</ul>
							<div className="neco-sb__actions">
								<Button
									variant="tertiary"
									onClick={ () => setStep( 2 ) }
								>
									{ __( '素材を直す', 'wp-neco' ) }
								</Button>
								<Button
									variant="primary"
									isBusy={ busy }
									disabled={ busy || plan.missing.length > 0 }
									onClick={ build }
								>
									{ __( '下書きを作成する', 'wp-neco' ) }
								</Button>
							</div>
						</section>
					) }
					{ step >= 4 && (
						<section>
							{ cancelled ? (
								<Notice status="info" isDismissible={ false }>
									<p>
										{ sprintf(
											/* translators: %d: pages */
											__(
												'%d ページの下書きを削除しました。',
												'wp-neco'
											),
											cancelled.removed.length
										) }
									</p>
									{ cancelled.kept.length > 0 && (
										<p>
											{ sprintf(
												/* translators: %s: pages */
												__(
													'編集済み・公開済みのため残したページ：%s',
													'wp-neco'
												),
												cancelled.kept
													.map(
														( page: PageResult ) =>
															page.title
													)
													.join( '、' )
											) }
										</p>
									) }
								</Notice>
							) : (
								<>
									<h2>
										{ step === 5
											? __( '適用しました', 'wp-neco' )
											: __(
													'下書きを作りました',
													'wp-neco'
											  ) }
									</h2>
									<table className="widefat neco-sb__table">
										<tbody>
											{ (
												applied?.pages ||
												built ||
												[]
											).map( ( page: PageResult ) => (
												<tr key={ page.role }>
													<td>
														<strong>
															{ page.title }
														</strong>{ ' ' }
														<small>
															（
															{
																ROLE_LABEL[
																	page.role
																]
															}
															・
															{ page.status ===
															'publish'
																? __(
																		'公開',
																		'wp-neco'
																  )
																: __(
																		'下書き',
																		'wp-neco'
																  ) }
															{ page.resumed
																? __(
																		'・前回の続き',
																		'wp-neco'
																  )
																: '' }
															）
														</small>
													</td>
													<td>
														<a
															href={
																page.preview
															}
															target="_blank"
															rel="noreferrer"
														>
															{ __(
																'プレビュー',
																'wp-neco'
															) }
														</a>
														{ ' ｜ ' }
														<a href={ page.edit }>
															{ __(
																'編集する',
																'wp-neco'
															) }
														</a>
													</td>
												</tr>
											) ) }
										</tbody>
									</table>
									{ step === 4 && (
										<fieldset className="neco-sb__apply">
											<legend>
												{ __(
													'適用（それぞれ選んだものだけ行います）',
													'wp-neco'
												) }
											</legend>
											<CheckboxControl
												__nextHasNoMarginBottom
												label={ __(
													'ページを公開する',
													'wp-neco'
												) }
												disabled={ ! data.can.publish }
												checked={ apply.publish }
												onChange={ ( on: boolean ) =>
													setApply( {
														...apply,
														publish: on,
													} )
												}
											/>
											<CheckboxControl
												__nextHasNoMarginBottom
												label={ __(
													'作ったトップをサイトのトップページにする',
													'wp-neco'
												) }
												help={ __(
													'公開も選んでください。',
													'wp-neco'
												) }
												disabled={ ! data.can.site }
												checked={ apply.home }
												onChange={ ( on: boolean ) =>
													setApply( {
														...apply,
														home: on,
													} )
												}
											/>
											{ apply.home && data.home && (
												<CheckboxControl
													__nextHasNoMarginBottom
													label={ sprintf(
														/* translators: %s: page */
														__(
															'今のトップページ「%s」を置き換える',
															'wp-neco'
														),
														data.home.title
													) }
													checked={
														apply.replaceHome
													}
													onChange={ (
														on: boolean
													) =>
														setApply( {
															...apply,
															replaceHome: on,
														} )
													}
												/>
											) }
											<CheckboxControl
												__nextHasNoMarginBottom
												label={ __(
													'新しいメニューを作る（今のメニューは変えません）',
													'wp-neco'
												) }
												disabled={ ! data.can.nav }
												checked={ apply.nav }
												onChange={ ( on: boolean ) =>
													setApply( {
														...apply,
														nav: on,
													} )
												}
											/>
											<div className="neco-sb__actions">
												<Button
													variant="tertiary"
													isDestructive
													disabled={ busy }
													onClick={ cancel }
												>
													{ __(
														'取り消す（編集していない下書きを削除）',
														'wp-neco'
													) }
												</Button>
												<Button
													variant="primary"
													isBusy={ busy }
													disabled={
														busy ||
														! (
															apply.publish ||
															apply.home ||
															apply.nav
														)
													}
													onClick={ doApply }
												>
													{ __(
														'適用する',
														'wp-neco'
													) }
												</Button>
											</div>
										</fieldset>
									) }
									{ step === 5 && applied?.nav && (
										<p>
											<a href={ applied.nav.edit }>
												{ __(
													'作ったメニューを開く（ヘッダーのナビゲーションに選べます）',
													'wp-neco'
												) }
											</a>
										</p>
									) }
									{ step === 5 && applied?.home && (
										<p>
											<a
												href={ applied.home }
												target="_blank"
												rel="noreferrer"
											>
												{ __(
													'サイトで見る',
													'wp-neco'
												) }
											</a>
										</p>
									) }
								</>
							) }
							{ ( step === 5 || cancelled ) && (
								<Button variant="secondary" onClick={ restart }>
									{ __( '別のサイトを作る', 'wp-neco' ) }
								</Button>
							) }
						</section>
					) }
				</div>
				<aside className="neco-sb__preview">
					<p className="neco-sb__preview-title">
						{ step === 1
							? __( '完成見本', 'wp-neco' )
							: __( 'あなたの素材で見ると', 'wp-neco' ) }
					</p>
					<div className="neco-sb__devices">
						<Sample
							template={ template }
							materials={ step === 1 ? {} : materials }
							sections={ chosen }
							device="pc"
						/>
						<Sample
							template={ template }
							materials={ step === 1 ? {} : materials }
							sections={ chosen }
							device="phone"
						/>
					</div>
					<ul className="neco-sb__why">
						{ Object.entries( template.sections )
							.filter( ( [ id ] ) => chosen.includes( id ) )
							.map( ( [ id, section ] ) => (
								<li key={ id }>
									<b>{ section.label }</b>
									<span>{ section.why }</span>
								</li>
							) ) }
					</ul>
				</aside>
			</div>
		</div>
	);
}

domReady( () => {
	const root = document.getElementById( 'neco-site-builder' );
	if ( root ) {
		createRoot( root ).render( <App /> );
	}
} );
