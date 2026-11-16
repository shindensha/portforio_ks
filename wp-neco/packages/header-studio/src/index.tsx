/**
 * ヘッダー・フッタースタジオ (WP-NECO → ヘッダー・フッター): settings on the left, the
 * real site on the right, updated as you change things.
 */
import {
	createRoot,
	useState,
	useEffect,
	useRef,
	useCallback,
} from '@wordpress/element';
import domReady from '@wordpress/dom-ready';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	PanelBody,
	SelectControl,
	ToggleControl,
	Notice,
} from '@wordpress/components';
import {
	applyPreset,
	DEVICES,
	fit,
	previewUrl,
	same,
	setAt,
	type EdgeShape,
	type Tree,
} from './model';
import { HEADER, FOOTER, COMMON, SCROLLED_PATHS, type Section } from './schema';
import { FieldControl } from './fields';
import './studio.css';

type Config = {
	settings: Tree;
	defaults: Tree;
	presets: Array< { name: string; label: string; settings: Tree } >;
	pages: Array< { label: string; url: string } >;
	preview: string;
	languages?: Array< { slug: string; name: string } >;
	palette?: Array< { color: string; name: string } >;
	shapes?: EdgeShape[];
};

type Tab = 'header' | 'footer' | 'common';
type Device = keyof typeof DEVICES;

const TABS: Array< [ Tab, string, Section[] ] > = [
	[ 'header', 'ヘッダー', HEADER ],
	[ 'footer', 'フッター', FOOTER ],
	[ 'common', '共通（SNS）', COMMON ],
];

function Preview( {
	settings,
	page,
	device,
	tab,
	onPage,
	state,
	onState,
}: {
	settings: Tree;
	page: string;
	device: Device;
	tab: Tab;
	onPage: ( url: string ) => void;
	state: BarState;
	onState: ( state: BarState ) => void;
} ) {
	const frame = useRef< HTMLIFrameElement >( null );
	const box = useRef< HTMLDivElement >( null );
	const [ size, setSize ] = useState( { w: 0, h: 0 } );
	const [ busy, setBusy ] = useState( true );
	const latest = useRef( settings );
	latest.current = settings;
	const config = ( window as any ).necoHeaderStudio as Config;

	const stateRef = useRef( state );
	stateRef.current = state;
	const send = useCallback( () => {
		frame.current?.contentWindow?.postMessage(
			{ type: 'neco-hs-update', settings: latest.current },
			window.location.origin
		);
		frame.current?.contentWindow?.postMessage(
			{ type: 'neco-hs-state', state: stateRef.current },
			window.location.origin
		);
	}, [] );

	useEffect( () => {
		frame.current?.contentWindow?.postMessage(
			{ type: 'neco-hs-state', state, scroll: tab !== 'footer' },
			window.location.origin
		);
		// Only when the state changes; the tab's own scroll is handled below.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ state ] );

	useEffect( () => {
		const el = box.current;
		if ( ! el || typeof ResizeObserver === 'undefined' ) {
			return;
		}
		const ro = new ResizeObserver( () =>
			setSize( { w: el.clientWidth, h: el.clientHeight } )
		);
		ro.observe( el );
		return () => ro.disconnect();
	}, [] );

	useEffect( () => {
		const listen = ( event: MessageEvent ) => {
			if (
				event.origin !== window.location.origin ||
				event.source !== frame.current?.contentWindow ||
				event.data?.source !== 'neco-hs-preview'
			) {
				return;
			}
			if ( event.data.type === 'ready' ) {
				send();
				if ( event.data.url ) {
					onPage( String( event.data.url ) );
				}
			} else if (
				event.data.type === 'rendered' ||
				event.data.type === 'error'
			) {
				setBusy( false );
			}
		};
		window.addEventListener( 'message', listen );
		return () => window.removeEventListener( 'message', listen );
	}, [ send, onPage ] );

	useEffect( () => {
		setBusy( true );
		const t = window.setTimeout( send, 150 );
		return () => window.clearTimeout( t );
	}, [ settings, send ] );

	useEffect( () => {
		const replay = () => {
			setBusy( true );
			frame.current?.contentWindow?.postMessage(
				{ type: 'neco-hs-replay' },
				window.location.origin
			);
		};
		window.addEventListener( 'neco-hs-replay', replay );
		return () => window.removeEventListener( 'neco-hs-replay', replay );
	}, [] );

	useEffect( () => {
		frame.current?.contentWindow?.postMessage(
			{ type: 'neco-hs-scroll', to: tab === 'footer' ? 'footer' : 'top' },
			window.location.origin
		);
	}, [ tab ] );

	const width = DEVICES[ device ].width;
	const scale = fit( size.w - 24, width );
	return (
		<div className={ `neco-hstudio-preview is-${ device }` } ref={ box }>
			<div
				className="neco-hstudio-preview__frame"
				style={ {
					width,
					height: scale ? ( size.h - 24 ) / scale : 800,
					transform: `scale(${ scale })`,
				} }
			>
				<iframe
					ref={ frame }
					title="プレビュー"
					src={ previewUrl( page, config.preview ) }
					onLoad={ () => setBusy( false ) }
				/>
			</div>
			{ busy && (
				<span className="neco-hstudio-preview__busy">更新中…</span>
			) }
			{ state === 'scrolled' && (
				<div className="neco-hstudio-preview__state" role="status">
					<span>スクロールした後のヘッダーバーを表示中</span>
					<Button
						size="small"
						variant="secondary"
						onClick={ () => onState( 'top' ) }
					>
						ページの一番上の見た目に戻す
					</Button>
				</div>
			) }
		</div>
	);
}

type BarState = 'top' | 'scrolled';

/**
 * Which state of the bar the preview should show after a change of this setting.
 * @param path
 */
function barState( path: string ): BarState | null {
	if ( SCROLLED_PATHS.includes( path ) ) {
		return 'scrolled';
	}
	return path.startsWith( 'header.' ) && path !== 'header.scroll.solidAfter'
		? 'top'
		: null;
}

function hint( header: boolean, footer: boolean ): string {
	if ( ! header && ! footer ) {
		return 'いまはテーマのヘッダー・フッターが表示されています。上の「このヘッダーを使う」「このフッターを使う」をオンにして保存すると、ここで作ったものに置き換わります。';
	}
	if ( ! header ) {
		return 'ヘッダーはテーマのものが表示されています（「このヘッダーを使う」をオンにすると置き換わります）。';
	}
	return 'フッターはテーマのものが表示されています（「このフッターを使う」をオンにすると置き換わります）。';
}

function Studio( { config }: { config: Config } ) {
	const [ settings, setSettings ] = useState< Tree >( config.settings );
	const [ saved, setSaved ] = useState< Tree >( config.settings );
	const [ tab, setTab ] = useState< Tab >( 'header' );
	const [ device, setDevice ] = useState< Device >( 'pc' );
	const [ page, setPage ] = useState( config.pages[ 0 ]?.url || '/' );
	const [ shownUrl, setShownUrl ] = useState( '' );
	const [ status, setStatus ] = useState< {
		kind: 'success' | 'error';
		text: string;
	} | null >( null );
	const [ saving, setSaving ] = useState( false );
	const dirty = ! same( settings, saved );

	useEffect( () => {
		const warn = ( e: BeforeUnloadEvent ) => {
			if ( dirty ) {
				e.preventDefault();
				e.returnValue = '';
			}
		};
		window.addEventListener( 'beforeunload', warn );
		return () => window.removeEventListener( 'beforeunload', warn );
	}, [ dirty ] );

	const [ barView, setBarView ] = useState< BarState >( 'top' );
	useEffect( () => setBarView( 'top' ), [ tab ] );
	const change = useCallback( ( path: string, value: unknown ) => {
		setSettings( ( s ) => setAt( s, path, value ) );
		const next = barState( path );
		if ( next ) {
			setBarView( next );
		}
	}, [] );

	const save = async () => {
		setSaving( true );
		setStatus( null );
		try {
			const clean = await apiFetch< Tree >( {
				path: '/wp-neco/v1/header-studio',
				method: 'POST',
				data: { settings },
			} );
			setSettings( clean );
			setSaved( clean );
			setStatus( {
				kind: 'success',
				text: '保存しました。サイトに反映されています。',
			} );
		} catch ( error ) {
			setStatus( {
				kind: 'error',
				text: `保存できませんでした：${
					( error as Error )?.message || ''
				}`,
			} );
		} finally {
			setSaving( false );
		}
	};

	const preset = ( name: string ) => {
		const found = config.presets.find( ( p ) => p.name === name );
		if ( ! found ) {
			return;
		}
		if (
			// eslint-disable-next-line no-alert
			window.confirm(
				`「${ found.label }」の見た目にします。メニューや文・リンクはそのまま残ります。`
			)
		) {
			setSettings( ( s ) =>
				applyPreset( s, config.defaults, found.settings )
			);
		}
	};

	const onPage = useCallback( ( url: string ) => setShownUrl( url ), [] );
	const sections = TABS.find( ( [ id ] ) => id === tab )?.[ 2 ] || [];

	return (
		<div className="neco-hstudio">
			<header className="neco-hstudio__top">
				<h1>ヘッダー・フッター</h1>
				<div className="neco-hstudio__switches">
					<ToggleControl
						__nextHasNoMarginBottom
						label="このヘッダーを使う"
						checked={ !! settings.header?.enabled }
						onChange={ ( v ) => change( 'header.enabled', v ) }
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label="このフッターを使う"
						checked={ !! settings.footer?.enabled }
						onChange={ ( v ) => change( 'footer.enabled', v ) }
					/>
				</div>
				<SelectControl
					__nextHasNoMarginBottom
					className="neco-hstudio__preset"
					label="ひな形"
					hideLabelFromVision
					value=""
					options={ [
						{ value: '', label: 'ひな形から選ぶ…' },
						...config.presets.map( ( p ) => ( {
							value: p.name,
							label: p.label,
						} ) ),
					] }
					onChange={ preset }
				/>
				<div className="neco-hstudio__actions">
					<Button
						variant="tertiary"
						disabled={ ! dirty || saving }
						onClick={ () => setSettings( saved ) }
					>
						変更を取り消す
					</Button>
					<Button
						variant="primary"
						isBusy={ saving }
						disabled={ saving || ! dirty }
						onClick={ save }
					>
						{ dirty ? '保存する' : '保存済み' }
					</Button>
				</div>
			</header>
			{ status && (
				<Notice
					status={ status.kind }
					onRemove={ () => setStatus( null ) }
					className="neco-hstudio__notice"
				>
					{ status.text }
				</Notice>
			) }
			{ ( ! settings.header?.enabled || ! settings.footer?.enabled ) && (
				<p className="neco-hstudio__hint">
					{ hint(
						!! settings.header?.enabled,
						!! settings.footer?.enabled
					) }
				</p>
			) }
			<div className="neco-hstudio__body">
				<aside className="neco-hstudio__side">
					<div className="neco-hstudio__tabs" role="tablist">
						{ TABS.map( ( [ id, label ] ) => (
							<button
								key={ id }
								type="button"
								role="tab"
								aria-selected={ tab === id }
								className={ tab === id ? 'is-active' : '' }
								onClick={ () => setTab( id ) }
							>
								{ label }
							</button>
						) ) }
					</div>
					<div className="neco-hstudio__panels" role="tabpanel">
						{ sections.map( ( section ) => (
							<PanelBody
								key={ section.id }
								title={ section.title }
								initialOpen={ !! section.open }
							>
								{ section.fields
									.filter(
										( field ) =>
											! field.when ||
											field.when( settings )
									)
									.map( ( field ) => (
										<FieldControl
											key={ field.path || field.label }
											field={ field }
											settings={ settings }
											onChange={ change }
											config={ config }
										/>
									) ) }
							</PanelBody>
						) ) }
						<div className="neco-hstudio__reset">
							<Button
								variant="link"
								isDestructive
								onClick={ () => {
									if (
										// eslint-disable-next-line no-alert
										window.confirm(
											'すべての設定を最初の状態に戻します（保存するまでサイトは変わりません）。'
										)
									) {
										setSettings( {
											...config.defaults,
											header: {
												...config.defaults.header,
												enabled:
													settings.header?.enabled,
											},
											footer: {
												...config.defaults.footer,
												enabled:
													settings.footer?.enabled,
											},
										} );
									}
								} }
							>
								すべて最初の状態に戻す
							</Button>
						</div>
					</div>
				</aside>
				<section
					className="neco-hstudio__stage"
					aria-label="プレビュー"
				>
					<div className="neco-hstudio__stagebar">
						<div
							className="neco-hstudio-buttons"
							role="radiogroup"
							aria-label="画面の大きさ"
						>
							{ ( Object.keys( DEVICES ) as Device[] ).map(
								( id ) => (
									<button
										key={ id }
										type="button"
										role="radio"
										aria-checked={ device === id }
										className={
											device === id ? 'is-active' : ''
										}
										onClick={ () => setDevice( id ) }
									>
										{ DEVICES[ id ].label }
									</button>
								)
							) }
						</div>
						<SelectControl
							__nextHasNoMarginBottom
							label="表示するページ"
							hideLabelFromVision
							value={ page }
							options={ config.pages.map( ( p ) => ( {
								value: p.url,
								label: p.label,
							} ) ) }
							onChange={ ( url ) => setPage( url ) }
						/>
						<span
							className="neco-hstudio__shown"
							title={ shownUrl }
						>
							プレビュー内のリンクもたどれます（保存前の内容で表示）
						</span>
					</div>
					<Preview
						settings={ settings }
						page={ page }
						device={ device }
						tab={ tab }
						onPage={ onPage }
						state={ barView }
						onState={ setBarView }
					/>
				</section>
			</div>
		</div>
	);
}

domReady( () => {
	const root = document.getElementById( 'neco-header-studio' );
	const config = ( window as any ).necoHeaderStudio as Config | undefined;
	if ( ! root || ! config ) {
		return;
	}
	createRoot( root ).render( <Studio config={ config } /> );
} );
