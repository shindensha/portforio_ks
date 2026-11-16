/**
 * Design studio screen (design S2 / C1, C2, C4).
 *
 * Left: sections of settings (and a search over all of them). Right: the public site in an
 * iframe that shows the draft. Bottom: the draft (number of changes, save state, shared link,
 * discard, publish now or at a time).
 *
 * - Every change goes into the draft and is shown at once: fields with a CSS mapping are sent
 *   to the preview as CSS immediately; the draft is saved 0.8 s after the last change, and
 *   the preview reloads (keeping the scroll position) when a saved change needs the server.
 * - The preview switches page type, device width, style variation, logged-out view and
 *   language. "要素から選ぶ" lets the user click an element of the preview to open the
 *   section of settings for it.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	ExternalLink,
	Modal,
	Notice,
	SearchControl,
	SelectControl,
	Spinner,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { describeValue, FieldControl } from './controls';
import { BrandKit, ButtonTypes } from './brand';
import { hasInstantCss, instantCss } from './css';
import type { Field, PageType, StudioData } from './types';

const PAGE_LABELS: Record< PageType, string > = {
	front: 'トップ',
	post: '投稿',
	page: '固定ページ',
	archive: '一覧',
	search: '検索結果',
	notFound: '404',
};

const DEVICES: Array< [ string, string, number | null ] > = [
	[ 'pc', 'PC', null ],
	[ 'tablet', 'タブレット', 820 ],
	[ 'mobile', 'スマホ', 390 ],
];

const links: Array< { label: string; url: string; description: string } > =
	( window as any ).necoDesignStudio?.links || [];

function same( a: unknown, b: unknown ): boolean {
	return JSON.stringify( a ?? null ) === JSON.stringify( b ?? null );
}

function FieldRow( {
	field,
	value,
	changed,
	tokens,
	highlight,
	disabled,
	onChange,
	onRevert,
}: {
	field: Field;
	value: unknown;
	changed: boolean;
	tokens: StudioData[ 'tokens' ];
	highlight: boolean;
	disabled: boolean;
	onChange: ( value: unknown ) => void;
	onRevert: () => void;
} ) {
	const ref = useRef< HTMLDivElement >( null );
	useEffect( () => {
		if ( highlight ) {
			ref.current?.scrollIntoView( {
				block: 'center',
				behavior: 'smooth',
			} );
		}
	}, [ highlight ] );
	return (
		<div
			ref={ ref }
			className={
				'neco-studio-field' +
				( changed ? ' is-changed' : '' ) +
				( highlight ? ' is-highlight' : '' )
			}
			data-field={ field.id }
		>
			{ field.studio.control !== 'boolean' && (
				<div className="neco-studio-field__head">
					<span className="neco-studio-field__label">
						{ field.label }
					</span>
					{ changed && (
						<Button
							variant="link"
							size="small"
							onClick={ onRevert }
						>
							{ __( '元に戻す', 'wp-neco' ) }
						</Button>
					) }
				</div>
			) }
			<fieldset disabled={ disabled || ! field.editable }>
				<FieldControl
					field={ field }
					value={ value }
					tokens={ tokens }
					onChange={ onChange }
				/>
			</fieldset>
			{ field.description && (
				<p className="neco-studio-field__help">{ field.description }</p>
			) }
			{ ! field.editable && (
				<p className="neco-studio-field__help">
					{ __(
						'この項目を変更する権限がありません（サイトの設定の管理権限が必要です）。',
						'wp-neco'
					) }
				</p>
			) }
		</div>
	);
}

export function App() {
	const [ data, setData ] = useState< StudioData | null >( null );
	const [ error, setError ] = useState( '' );
	const [ changes, setChanges ] = useState< Record< string, unknown > >( {} );
	// Another screen can open a section directly (…&section=type).
	const [ section, setSection ] = useState(
		() =>
			new URLSearchParams( window.location.search ).get( 'section' ) ||
			'brand'
	);
	const [ query, setQuery ] = useState( '' );
	const [ highlight, setHighlight ] = useState( '' );
	const [ saveState, setSaveState ] = useState<
		'idle' | 'pending' | 'saving' | 'saved' | 'error'
	>( 'idle' );
	const [ lang, setLang ] = useState( '' );
	const [ page, setPage ] = useState< PageType >( 'front' );
	const [ device, setDevice ] = useState( 'pc' );
	const [ variant, setVariant ] = useState( '' );
	const [ guest, setGuest ] = useState( false );
	const [ picking, setPicking ] = useState( false );
	const [ hoverView, setHoverView ] = useState( false );
	const [ reloadKey, setReloadKey ] = useState( 0 );
	const [ showChanges, setShowChanges ] = useState( false );
	const [ dialog, setDialog ] = useState<
		'' | 'publish' | 'share' | 'discard'
	>( '' );
	const [ scheduleAt, setScheduleAt ] = useState( '' );
	const [ shareUrl, setShareUrl ] = useState( '' );
	const [ shareDays, setShareDays ] = useState( '3' );
	const [ busy, setBusy ] = useState( false );
	const [ notice, setNotice ] = useState( '' );
	const [ actionError, setActionError ] = useState( '' );
	const frame = useRef< HTMLIFrameElement >( null );
	const scrollY = useRef( 0 );
	const saveTimer = useRef( 0 );
	const savedChanges = useRef< Record< string, unknown > >( {} );
	const wantedChanges = useRef< Record< string, unknown > >( {} );
	const saveQueue = useRef< Promise< unknown > >( Promise.resolve() );
	const saveGeneration = useRef( 0 );

	const fields = useMemo( () => data?.fields || [], [ data ] );
	const byId = useMemo(
		() =>
			Object.fromEntries(
				fields.map( ( field ) => [ field.id, field ] )
			),
		[ fields ]
	);

	/* ---------- loading ---------- */
	const load = useCallback( async () => {
		try {
			let next = ( await apiFetch( {
				path: '/neco/v1/studio',
			} ) ) as StudioData;
			if ( ! next.draft ) {
				// An empty draft gives the preview its id, so instant changes reach it.
				const saved = ( await apiFetch( {
					path: '/neco/v1/studio/draft',
					method: 'POST',
					data: { changes: {} },
				} ) ) as { draft: StudioData[ 'draft' ] };
				next = { ...next, draft: saved.draft };
			}
			const initial = { ...( next.draft?.changes || {} ) };
			savedChanges.current = initial;
			wantedChanges.current = initial;
			setChanges( initial );
			setData( next );
		} catch ( e: any ) {
			setError( e?.message || __( '読み込めませんでした。', 'wp-neco' ) );
		}
	}, [] );

	useEffect( () => {
		load();
	}, [ load ] );

	// "#field=…" (from the settings search) opens that field's section and highlights it.
	useEffect( () => {
		if ( ! data ) {
			return;
		}
		const match = /field=([^&]+)/.exec( window.location.hash );
		const id = match ? decodeURIComponent( match[ 1 ] ) : '';
		if ( id && byId[ id ] ) {
			setSection( byId[ id ].studio.section );
			setHighlight( id );
		}
	}, [ data, byId ] );

	/* ---------- preview ---------- */
	const previewUrl = useMemo( () => {
		if ( ! data?.draft ) {
			return '';
		}
		const base =
			data.pages[ lang ]?.[ page ] ||
			data.pages[ '' ]?.[ page ] ||
			data.pages[ '' ]?.front ||
			'';
		if ( ! base ) {
			return '';
		}
		const url = new URL( base, window.location.href );
		url.searchParams.set( 'neco_studio', String( data.draft.id ) );
		url.searchParams.set( 'neco_instant', '1' );
		if ( variant ) {
			url.searchParams.set( 'neco_variant', variant );
		}
		if ( guest ) {
			url.searchParams.set( 'neco_guest', '1' );
		}
		url.searchParams.set( 'neco_t', String( reloadKey ) );
		return url.toString();
	}, [ data, lang, page, variant, guest, reloadKey ] );

	const previewOrigin = useMemo( () => {
		try {
			return new URL( previewUrl ).origin;
		} catch {
			return '';
		}
	}, [ previewUrl ] );

	const send = useCallback(
		( message: Record< string, unknown > ) => {
			if ( previewOrigin ) {
				frame.current?.contentWindow?.postMessage(
					message,
					previewOrigin
				);
			}
		},
		[ previewOrigin ]
	);

	useEffect( () => {
		const onMessage = ( event: MessageEvent ) => {
			if (
				event.origin !== previewOrigin ||
				event.source !== frame.current?.contentWindow ||
				! event.data
			) {
				return;
			}
			const message = event.data;
			if ( message.type === 'neco-studio-ready' ) {
				send( {
					type: 'neco-studio-css',
					css: instantCss( fields, changes ),
				} );
				send( { type: 'neco-studio-scroll', y: scrollY.current } );
				send( { type: 'neco-studio-pick', on: picking } );
				send( { type: 'neco-studio-hover', on: hoverView } );
			} else if ( message.type === 'neco-studio-scrolled' ) {
				scrollY.current = Number( message.y ) || 0;
			} else if ( message.type === 'neco-studio-picked' ) {
				setQuery( '' );
				setSection( String( message.section || 'color' ) );
				setPicking( false );
			}
		};
		window.addEventListener( 'message', onMessage );
		return () => window.removeEventListener( 'message', onMessage );
	}, [ previewOrigin, send, fields, changes, picking, hoverView ] );

	useEffect( () => {
		send( { type: 'neco-studio-pick', on: picking } );
	}, [ picking, send ] );

	/* ---------- changes and saving ---------- */
	const save = useCallback(
		( next: Record< string, unknown > ): Promise< boolean > => {
			const generation = saveGeneration.current;
			const operation = saveQueue.current.then( async () => {
				if ( generation !== saveGeneration.current ) {
					return false;
				}
				setSaveState( 'saving' );
				try {
					const result = ( await apiFetch( {
						path: '/neco/v1/studio/draft',
						method: 'POST',
						data: { changes: next },
					} ) ) as { draft: StudioData[ 'draft' ] };
					if ( generation !== saveGeneration.current ) {
						return false;
					}
					const before = savedChanges.current;
					savedChanges.current = next;
					setData( ( current ) =>
						current ? { ...current, draft: result.draft } : current
					);
					setSaveState(
						same( next, wantedChanges.current )
							? 'saved'
							: 'pending'
					);
					const needsReload = Object.keys( {
						...before,
						...next,
					} ).some(
						( id ) =>
							! same( before[ id ], next[ id ] ) &&
							byId[ id ] &&
							! hasInstantCss( byId[ id ] )
					);
					if ( needsReload ) {
						setReloadKey( ( key ) => key + 1 );
					}
					return true;
				} catch {
					if ( generation === saveGeneration.current ) {
						setSaveState( 'error' );
					}
					return false;
				}
			} );
			saveQueue.current = operation;
			return operation;
		},
		[ byId ]
	);

	useEffect(
		() => () => {
			window.clearTimeout( saveTimer.current );
			saveGeneration.current++;
		},
		[]
	);

	const update = ( next: Record< string, unknown > ) => {
		wantedChanges.current = next;
		setChanges( next );
		send( { type: 'neco-studio-css', css: instantCss( fields, next ) } );
		setSaveState( 'pending' );
		window.clearTimeout( saveTimer.current );
		saveTimer.current = window.setTimeout( () => save( next ), 800 );
	};

	const setValue = ( field: Field, value: unknown ) => {
		const next = { ...changes };
		if ( same( value, field.value ) ) {
			delete next[ field.id ];
		} else {
			next[ field.id ] = value;
		}
		update( next );
	};

	/**
	 * Several values at once (brand kit, part types); unchanged values are dropped.
	 * @param values
	 */
	const applyMany = ( values: Record< string, unknown > ) => {
		const next = { ...changes };
		for ( const [ id, value ] of Object.entries( values ) ) {
			const field = byId[ id ];
			if ( ! field || ! field.editable ) {
				continue;
			}
			if ( same( value, field.value ) ) {
				delete next[ id ];
			} else {
				next[ id ] = value;
			}
		}
		update( next );
	};

	const valueOf = ( id: string ) =>
		id in changes ? changes[ id ] : byId[ id ]?.value;

	const revert = ( id: string ) => {
		const next = { ...changes };
		delete next[ id ];
		update( next );
	};

	/* ---------- draft actions ---------- */
	const publish = async () => {
		setActionError( '' );
		setBusy( true );
		window.clearTimeout( saveTimer.current );
		try {
			if ( ! ( await save( changes ) ) ) {
				throw new Error(
					__(
						'下書きを保存できませんでした。もう一度お試しください。',
						'wp-neco'
					)
				);
			}
			const at = scheduleAt
				? Math.floor( new Date( scheduleAt ).getTime() / 1000 )
				: 0;
			const result = ( await apiFetch( {
				path: '/neco/v1/studio/publish',
				method: 'POST',
				data: at ? { at } : {},
			} ) ) as any;
			setDialog( '' );
			if ( result.scheduled ) {
				setData( ( current ) =>
					current ? { ...current, draft: result.draft } : current
				);
				setNotice(
					sprintf(
						/* translators: %s: date and time */
						__( '%s に公開するよう予約しました。', 'wp-neco' ),
						new Date( result.scheduled * 1000 ).toLocaleString()
					)
				);
			} else {
				setNotice( __( '公開しました。', 'wp-neco' ) );
				await load();
				setReloadKey( ( key ) => key + 1 );
			}
		} catch ( e: any ) {
			setActionError(
				e?.message || __( '公開できませんでした。', 'wp-neco' )
			);
		} finally {
			setBusy( false );
		}
	};

	const discard = async () => {
		setActionError( '' );
		setBusy( true );
		window.clearTimeout( saveTimer.current );
		saveGeneration.current++;
		try {
			await saveQueue.current;
			await apiFetch( {
				path: '/neco/v1/studio/draft',
				method: 'DELETE',
			} );
			setDialog( '' );
			await load();
			setReloadKey( ( key ) => key + 1 );
			setNotice( __( '下書きを破棄しました。', 'wp-neco' ) );
		} catch ( e: any ) {
			setActionError(
				e?.message ||
					__(
						'操作を完了できませんでした。もう一度お試しください。',
						'wp-neco'
					)
			);
		} finally {
			setBusy( false );
		}
	};

	const share = async () => {
		setActionError( '' );
		setBusy( true );
		window.clearTimeout( saveTimer.current );
		try {
			if ( ! ( await save( changes ) ) ) {
				throw new Error(
					__(
						'下書きを保存できませんでした。もう一度お試しください。',
						'wp-neco'
					)
				);
			}
			const result = ( await apiFetch( {
				path: '/neco/v1/studio/share',
				method: 'POST',
				data: { days: Number( shareDays ) },
			} ) ) as { url: string; expires: number };
			setShareUrl( result.url );
			setData( ( current ) =>
				current && current.draft
					? {
							...current,
							draft: {
								...current.draft,
								shareExpires: result.expires,
							},
					  }
					: current
			);
		} catch ( e: any ) {
			setActionError(
				e?.message ||
					__(
						'操作を完了できませんでした。もう一度お試しください。',
						'wp-neco'
					)
			);
		} finally {
			setBusy( false );
		}
	};

	const unshare = async () => {
		setActionError( '' );
		setBusy( true );
		try {
			await apiFetch( {
				path: '/neco/v1/studio/share',
				method: 'DELETE',
			} );
			setShareUrl( '' );
			setData( ( current ) =>
				current && current.draft
					? {
							...current,
							draft: { ...current.draft, shareExpires: 0 },
					  }
					: current
			);
		} catch ( e: any ) {
			setActionError(
				e?.message || __( 'リンクを停止できませんでした。', 'wp-neco' )
			);
		} finally {
			setBusy( false );
		}
	};

	/* ---------- render ---------- */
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

	const q = query.trim().toLowerCase();
	const visible = fields
		.filter( ( field ) =>
			q
				? `${ field.label } ${
						field.description
				  } ${ field.synonyms.join( ' ' ) }`
						.toLowerCase()
						.includes( q )
				: field.studio.section === section
		)
		// Settings of the theme's header are left out while the header studio replaces it.
		.filter(
			( field ) =>
				! (
					field.id.startsWith( 'studio.header.' ) &&
					data.elsewhere?.headerStudio?.header
				)
		)
		.sort( ( a, b ) => a.studio.order - b.studio.order );
	const changedIds = Object.keys( changes ).filter( ( id ) => byId[ id ] );
	const width = DEVICES.find( ( [ id ] ) => id === device )?.[ 2 ] ?? null;
	const pageTypes = ( Object.keys( PAGE_LABELS ) as PageType[] ).filter(
		( type ) => data.pages[ lang ]?.[ type ] || data.pages[ '' ]?.[ type ]
	);
	const scheduled = data.draft?.scheduled || 0;

	return (
		<div className="neco-studio">
			<aside className="neco-studio__side">
				<div className="neco-studio__title">
					<strong>{ __( 'デザインスタジオ', 'wp-neco' ) }</strong>
					<span>
						{ __(
							'見ながら、サイト全体のデザインを整えます。',
							'wp-neco'
						) }
					</span>
				</div>
				<SearchControl
					__nextHasNoMarginBottom
					label={ __( '設定を探す', 'wp-neco' ) }
					placeholder={ __(
						'例：ボタンの色、行間、角丸',
						'wp-neco'
					) }
					value={ query }
					onChange={ setQuery }
				/>
				{ ! q && (
					<nav
						className="neco-studio__sections"
						aria-label={ __( 'セクション', 'wp-neco' ) }
					>
						{ data.sections.map( ( item ) => {
							const count = changedIds.filter(
								( id ) => byId[ id ].studio.section === item.id
							).length;
							return (
								<button
									key={ item.id }
									type="button"
									className={
										section === item.id ? 'is-selected' : ''
									}
									aria-current={ section === item.id }
									onClick={ () => setSection( item.id ) }
								>
									{ item.label }
									{ count > 0 && (
										<span className="neco-studio__count">
											{ count }
										</span>
									) }
								</button>
							);
						} ) }
					</nav>
				) }
				<div className="neco-studio__fields">
					{ ! q && section === 'brand' && (
						<BrandKit
							data={ data }
							valueOf={ valueOf }
							applyMany={ applyMany }
						/>
					) }
					{ ! q && section === 'button' && (
						<ButtonTypes applyMany={ applyMany } />
					) }
					{ ! q && section === 'type' && data.elsewhere?.fonts && (
						<p className="neco-studio-field__help neco-studio__elsewhere">
							{ __(
								'書体の選択肢には、使える状態のフォントが並びます。フォントの追加や、インストールしただけのフォントを使うときは「フォント」画面へ（そこで本文・見出しの書体も選べます）。',
								'wp-neco'
							) }{ ' ' }
							<ExternalLink href={ data.elsewhere.fonts }>
								{ __( 'フォント画面を開く', 'wp-neco' ) }
							</ExternalLink>
						</p>
					) }
					{ ! q &&
						section === 'header' &&
						data.elsewhere?.headerStudio &&
						( data.elsewhere.headerStudio.header ||
							data.elsewhere.headerStudio.footer ) && (
							<div className="neco-studio__elsewhere is-notice">
								<p>
									{ __(
										'ヘッダー・フッタースタジオを使っています。ヘッダーとフッターの色・高さ・メニュー・動きは、すべてヘッダー・フッタースタジオで設定します（ここの「ヘッダーの高さ」はテーマのヘッダー用のため表示していません）。',
										'wp-neco'
									) }
								</p>
								<ExternalLink
									href={ data.elsewhere.headerStudio.url }
								>
									{ __(
										'ヘッダー・フッタースタジオを開く',
										'wp-neco'
									) }
								</ExternalLink>
							</div>
						) }
					{ visible.map( ( field ) => (
						<FieldRow
							key={ field.id }
							field={ field }
							value={
								field.id in changes
									? changes[ field.id ]
									: field.value
							}
							changed={ field.id in changes }
							tokens={ data.tokens }
							highlight={ highlight === field.id }
							disabled={ busy }
							onChange={ ( value ) => setValue( field, value ) }
							onRevert={ () => revert( field.id ) }
						/>
					) ) }
					{ ! q &&
						section === 'header' &&
						links.some( ( link ) =>
							link.url.includes( 'parts' )
						) && (
							<p className="neco-studio-field__help">
								<ExternalLink
									href={
										links.find( ( link ) =>
											link.url.includes( 'parts' )
										)?.url || '#'
									}
								>
									{ __(
										'ヘッダー・フッターの中身の配置を編集',
										'wp-neco'
									) }
								</ExternalLink>
							</p>
						) }
					{ ! q && section === 'advanced' && (
						<ul className="neco-studio__links">
							{ links.map( ( link ) => (
								<li key={ link.url }>
									<ExternalLink href={ link.url }>
										{ link.label }
									</ExternalLink>
									<p className="neco-studio-field__help">
										{ link.description }
									</p>
								</li>
							) ) }
						</ul>
					) }
					{ q && ! visible.length && (
						<p className="neco-studio-field__help">
							{ __( '見つかりませんでした。', 'wp-neco' ) }
						</p>
					) }
				</div>
			</aside>

			<main className="neco-studio__main">
				<div
					className="neco-studio__toolbar"
					role="toolbar"
					aria-label={ __( 'プレビューの切り替え', 'wp-neco' ) }
				>
					<SelectControl
						__nextHasNoMarginBottom
						size="compact"
						label={ __( 'ページ', 'wp-neco' ) }
						value={ page }
						options={ pageTypes.map( ( type ) => ( {
							value: type,
							label: PAGE_LABELS[ type ],
						} ) ) }
						onChange={ ( value: string ) =>
							setPage( value as PageType )
						}
					/>
					<div className="neco-studio__devices" role="group">
						{ DEVICES.map( ( [ id, label ] ) => (
							<Button
								key={ id }
								size="compact"
								variant={
									device === id ? 'primary' : 'secondary'
								}
								aria-pressed={ device === id }
								onClick={ () => setDevice( id ) }
							>
								{ label }
							</Button>
						) ) }
					</div>
					{ data.variants.length > 0 && (
						<SelectControl
							__nextHasNoMarginBottom
							size="compact"
							label={ __( 'スタイルの見本', 'wp-neco' ) }
							value={ variant }
							options={ [
								{
									value: '',
									label: __( '今のスタイル', 'wp-neco' ),
								},
								...data.variants.map( ( item ) => ( {
									value: item.slug,
									label: item.title,
								} ) ),
							] }
							onChange={ setVariant }
						/>
					) }
					{ data.languages.length > 0 && (
						<SelectControl
							__nextHasNoMarginBottom
							size="compact"
							label={ __( '言語', 'wp-neco' ) }
							value={ lang }
							options={ [
								{ value: '', label: __( '既定', 'wp-neco' ) },
								...data.languages.map( ( item ) => ( {
									value: item.slug,
									label: item.slug,
								} ) ),
							] }
							onChange={ setLang }
						/>
					) }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'ログアウト時の表示', 'wp-neco' ) }
						checked={ guest }
						onChange={ setGuest }
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'ボタン・リンクをホバー状態で表示',
							'wp-neco'
						) }
						checked={ hoverView }
						onChange={ ( on: boolean ) => {
							setHoverView( on );
							send( { type: 'neco-studio-hover', on } );
						} }
					/>
					<Button
						size="compact"
						variant={ picking ? 'primary' : 'secondary' }
						icon="search"
						label={
							picking
								? __( 'プレビューの要素をクリック', 'wp-neco' )
								: __( '要素から選ぶ', 'wp-neco' )
						}
						aria-pressed={ picking }
						onClick={ () => setPicking( ! picking ) }
					>
						{ picking
							? __( 'プレビューの要素をクリック', 'wp-neco' )
							: __( '要素から選ぶ', 'wp-neco' ) }
					</Button>
				</div>
				<div className="neco-studio__stage">
					{ previewUrl && (
						<iframe
							ref={ frame }
							key={ previewUrl }
							title={ __( 'サイトのプレビュー', 'wp-neco' ) }
							src={ previewUrl }
							className="neco-studio__frame"
							style={ width ? { width } : undefined }
						/>
					) }
				</div>
			</main>

			<footer className="neco-studio__bar">
				<Button
					variant="tertiary"
					onClick={ () => setShowChanges( ! showChanges ) }
					aria-expanded={ showChanges }
					disabled={ ! changedIds.length }
				>
					{ sprintf(
						/* translators: %d: number of changes */
						_n(
							'変更 %d件',
							'変更 %d件',
							changedIds.length,
							'wp-neco'
						),
						changedIds.length
					) }
				</Button>
				<span className="neco-studio__state" aria-live="polite">
					{ saveState === 'pending' &&
						__( '未保存の変更', 'wp-neco' ) }
					{ saveState === 'saving' &&
						__( '下書きを保存中…', 'wp-neco' ) }
					{ saveState === 'saved' &&
						__( '下書きに保存しました', 'wp-neco' ) }
					{ saveState === 'error' &&
						__( '下書きを保存できませんでした', 'wp-neco' ) }
					{ scheduled > 0 &&
						' ' +
							sprintf(
								/* translators: %s: date and time */
								__( '（%s に公開予定）', 'wp-neco' ),
								new Date( scheduled * 1000 ).toLocaleString()
							) }
				</span>
				<div className="neco-studio__actions">
					<Button
						variant="tertiary"
						isDestructive
						disabled={ ! changedIds.length || busy }
						onClick={ () => setDialog( 'discard' ) }
					>
						{ __( '下書きを破棄', 'wp-neco' ) }
					</Button>
					<Button
						variant="secondary"
						disabled={ busy }
						onClick={ () => setDialog( 'share' ) }
					>
						{ data.draft?.shareExpires
							? __( '共有リンク（発行中）', 'wp-neco' )
							: __( '共有リンク', 'wp-neco' ) }
					</Button>
					<Button
						variant="primary"
						disabled={
							! changedIds.length || busy || ! data.canPublish
						}
						onClick={ () => setDialog( 'publish' ) }
					>
						{ __( '公開…', 'wp-neco' ) }
					</Button>
				</div>
				{ showChanges && changedIds.length > 0 && (
					<ul className="neco-studio__changes">
						{ changedIds.map( ( id ) => (
							<li key={ id }>
								<button
									type="button"
									className="neco-studio__change-label"
									onClick={ () => {
										setQuery( '' );
										setSection( byId[ id ].studio.section );
										setHighlight( id );
									} }
								>
									{ byId[ id ].label }
								</button>
								<span>
									{ describeValue(
										byId[ id ],
										byId[ id ].value,
										data.tokens
									) }
									{ ' → ' }
									{ describeValue(
										byId[ id ],
										changes[ id ],
										data.tokens
									) }
								</span>
								<Button
									variant="link"
									size="small"
									onClick={ () => revert( id ) }
								>
									{ __( '元に戻す', 'wp-neco' ) }
								</Button>
							</li>
						) ) }
					</ul>
				) }
			</footer>

			{ notice && (
				<div className="neco-studio__notice">
					<Notice status="info" onRemove={ () => setNotice( '' ) }>
						{ notice }
					</Notice>
				</div>
			) }

			{ dialog === 'publish' && (
				<Modal
					title={ __( '変更を公開', 'wp-neco' ) }
					onRequestClose={ () => setDialog( '' ) }
				>
					{ actionError && (
						<Notice status="error" isDismissible={ false }>
							{ actionError }
						</Notice>
					) }
					<p>
						{ sprintf(
							/* translators: %d: number of changes */
							_n(
								'%d件の変更をサイトに反映します。サイトのスタイルの履歴（リビジョン）にも残ります。',
								'%d件の変更をサイトに反映します。サイトのスタイルの履歴（リビジョン）にも残ります。',
								changedIds.length,
								'wp-neco'
							),
							changedIds.length
						) }
					</p>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						type="datetime-local"
						label={ __(
							'公開する日時（空なら今すぐ）',
							'wp-neco'
						) }
						value={ scheduleAt }
						disabled={ busy }
						onChange={ setScheduleAt }
					/>
					<div className="neco-studio__dialog-actions">
						<Button
							variant="tertiary"
							onClick={ () => setDialog( '' ) }
						>
							{ __( 'やめる', 'wp-neco' ) }
						</Button>
						<Button
							variant="primary"
							isBusy={ busy }
							disabled={ busy }
							onClick={ publish }
						>
							{ scheduleAt
								? __( '予約する', 'wp-neco' )
								: __( '今すぐ公開', 'wp-neco' ) }
						</Button>
					</div>
				</Modal>
			) }

			{ dialog === 'share' && (
				<Modal
					title={ __( '共有リンク', 'wp-neco' ) }
					onRequestClose={ () => setDialog( '' ) }
				>
					{ actionError && (
						<Notice status="error" isDismissible={ false }>
							{ actionError }
						</Notice>
					) }
					<p>
						{ __(
							'ログインしていない人にも、この下書きを公開前に見てもらえます。リンクを知っている人は誰でも見られるので、期限を短めにしてください。見るだけで、編集はできません。',
							'wp-neco'
						) }
					</p>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '有効期限', 'wp-neco' ) }
						value={ shareDays }
						disabled={ busy }
						options={ [ '1', '3', '7', '14' ].map( ( days ) => ( {
							value: days,
							label: sprintf(
								/* translators: %s: number of days */
								__( '%s日間', 'wp-neco' ),
								days
							),
						} ) ) }
						onChange={ setShareDays }
					/>
					{ shareUrl && (
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __(
								'リンク（コピーして送ってください）',
								'wp-neco'
							) }
							value={ shareUrl }
							readOnly
							onChange={ () => undefined }
							onFocus={ ( event: any ) => event.target.select() }
						/>
					) }
					{ data.draft?.shareExpires ? (
						<p className="neco-studio-field__help">
							{ sprintf(
								/* translators: %s: date and time */
								__( '発行中のリンクの期限：%s', 'wp-neco' ),
								new Date(
									data.draft.shareExpires * 1000
								).toLocaleString()
							) }
						</p>
					) : null }
					<div className="neco-studio__dialog-actions">
						{ data.draft?.shareExpires ? (
							<Button
								variant="tertiary"
								isDestructive
								onClick={ unshare }
							>
								{ __( 'リンクを止める', 'wp-neco' ) }
							</Button>
						) : null }
						<Button
							variant="primary"
							isBusy={ busy }
							disabled={ busy }
							onClick={ share }
						>
							{ data.draft?.shareExpires
								? __( '新しいリンクを発行', 'wp-neco' )
								: __( 'リンクを発行', 'wp-neco' ) }
						</Button>
					</div>
				</Modal>
			) }

			{ dialog === 'discard' && (
				<Modal
					title={ __( '下書きを破棄', 'wp-neco' ) }
					onRequestClose={ () => setDialog( '' ) }
				>
					{ actionError && (
						<Notice status="error" isDismissible={ false }>
							{ actionError }
						</Notice>
					) }
					<p>
						{ __(
							'公開していない変更をすべて捨てます。元に戻せません。',
							'wp-neco'
						) }
					</p>
					<div className="neco-studio__dialog-actions">
						<Button
							variant="tertiary"
							onClick={ () => setDialog( '' ) }
						>
							{ __( 'やめる', 'wp-neco' ) }
						</Button>
						<Button
							variant="primary"
							isDestructive
							isBusy={ busy }
							disabled={ busy }
							onClick={ discard }
						>
							{ __( '破棄する', 'wp-neco' ) }
						</Button>
					</div>
				</Modal>
			) }
		</div>
	);
}
