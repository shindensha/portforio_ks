/**
 * Effect gallery (design S1 / E2): choose an effect by seeing it.
 *
 * - Every tile holds a small sample that moves with the real effect CSS (reveal.css,
 *   loop.css, interact.css are loaded in the editor screen too).
 * - Pointing at a tile (or focusing it) also tries the effect on the selected block for a
 *   moment; the block is put back when the pointer leaves. A click keeps the effect.
 * - Tabs per kind, search, and filters: おすすめ for the block, 最近使った, お気に入り, and the
 *   dictionary categories. Favourites and recent choices are remembered per browser.
 * - Loop samples run only while their tile is in view, and none run when the visitor's
 *   system asks for reduced motion.
 */
import { __, sprintf } from '@wordpress/i18n';
import { Button, Dropdown, SearchControl } from '@wordpress/components';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import {
	computeOutput,
	effectsFor,
	getItem,
	setItem,
	type EffectDef,
	type FxAttr,
} from './fx';
import { previewCandidate, stopCandidate } from './preview';
import { ScrollSection } from './sections/scroll';
import { SpecialSection } from './sections/special';
import { TextSection } from './sections/text';
import {
	ensureHoverMirror,
	forceHover,
} from '../../editor-core/src/hover-mirror';

export type GalleryKind = 'reveal' | 'loop' | 'hover';
/** Tabs: the three effect kinds plus "スクロール" and "文字" (design S1 / E2). */
export type GalleryTab = GalleryKind | 'scroll' | 'text';

const KINDS: Array< { kind: GalleryTab; label: string } > = [
	{ kind: 'reveal', label: '登場' },
	{ kind: 'loop', label: '表示中' },
	{ kind: 'hover', label: 'ホバー' },
	{ kind: 'scroll', label: 'スクロール' },
	{ kind: 'text', label: '文字' },
];

const PREFIXES: Record< GalleryKind, string[] > = {
	reveal: [ 'heading.', 'cover.', 'reveal.' ],
	loop: [ 'loop.' ],
	hover: [ 'hover.' ],
};

const TRIGGER: Record< GalleryKind, string > = {
	reveal: 'inview',
	loop: 'visible',
	hover: 'hover',
};

/** Effects that need more input (an image, a text) before they show anything. */
const NEEDS_SETUP = [ 'hover.swap', 'hover.tooltip' ];

/** Suggestions per kind of block; only effects that exist and fit the block are shown. */
const RECOMMENDED: Record<
	string,
	Partial< Record< GalleryKind, string[] > >
> = {
	'core/heading': {
		reveal: [
			'heading.fade',
			'heading.slide',
			'heading.draw',
			'reveal.fade-up',
			'reveal.tracking-in',
			'reveal.blur-in',
			'reveal.clip-up',
			'reveal.mask-up',
		],
		loop: [ 'loop.shine', 'loop.glow', 'loop.hue' ],
		hover: [ 'hover.underline', 'hover.glow' ],
	},
	'neco/heading': {
		reveal: [
			'heading.fade',
			'heading.slide',
			'heading.draw',
			'heading.curtain',
			'heading.chars',
		],
	},
	'core/paragraph': {
		reveal: [ 'reveal.fade-up', 'reveal.blur-up', 'reveal.fade' ],
		hover: [ 'hover.underline', 'hover.fill' ],
	},
	'core/image': {
		reveal: [
			'reveal.zoom-out',
			'reveal.clip-up',
			'reveal.clip-circle',
			'reveal.blur-in',
			'reveal.mask',
			'reveal.unfold',
		],
		loop: [ 'loop.ken-burns', 'loop.float', 'loop.zoom-breath' ],
		hover: [
			'hover.zoom',
			'hover.tilt',
			'hover.lens',
			'hover.shine-sweep',
			'hover.swap',
		],
	},
	'core/cover': {
		reveal: [ 'cover.side-in', 'reveal.fade', 'reveal.zoom-out' ],
		loop: [ 'loop.ken-burns', 'loop.zoom-breath' ],
		hover: [ 'hover.zoom', 'hover.blur-reveal' ],
	},
	'core/button': {
		reveal: [ 'reveal.pop-up', 'reveal.spring-in', 'reveal.fade-up' ],
		loop: [
			'loop.pulse',
			'loop.nudge',
			'loop.shine',
			'loop.heartbeat',
			'loop.gradient-spin',
		],
		hover: [
			'hover.press',
			'hover.lift',
			'hover.glow',
			'hover.shine-sweep',
			'hover.magnetic',
			'hover.gradient-border',
		],
	},
	'core/group': {
		reveal: [
			'reveal.fade-up',
			'reveal.glass-in',
			'reveal.stagger',
			'reveal.slide-up',
		],
		loop: [ 'loop.float', 'loop.gradient-spin' ],
		hover: [
			'hover.lift',
			'hover.glass-frost',
			'hover.gradient-border',
			'hover.tilt',
		],
	},
	'core/columns': {
		reveal: [ 'reveal.stagger', 'reveal.fade-up' ],
	},
	'core/social-links': {
		hover: [ 'hover.icon-spin', 'hover.lift' ],
	},
};

const DEFAULT_RECOMMENDED: Record< GalleryKind, string[] > = {
	reveal: [
		'reveal.fade-up',
		'reveal.fade',
		'reveal.zoom-in',
		'reveal.blur-in',
		'reveal.slide-up',
		'reveal.spring-in',
	],
	loop: [ 'loop.float', 'loop.pulse', 'loop.shine' ],
	hover: [ 'hover.lift', 'hover.zoom', 'hover.glow', 'hover.press' ],
};

/**
 * Entrances that work on the letters of a text ("文字" tab).
 * @param effect
 */
function isTextEffect( effect: EffectDef ): boolean {
	return (
		effect.category === 'ぼかし・文字' ||
		effect.flags.some( ( flag ) => flag.startsWith( 'split:chars' ) ) ||
		/typewriter|tracking|glitch|flash-in|heading\.chars/.test( effect.id )
	);
}

const TEXT_RECOMMENDED = [
	'reveal.typewriter',
	'reveal.tracking-in',
	'reveal.blur-in',
	'reveal.glitch-in',
	'heading.chars',
	'reveal.focus-in',
];

const SCROLL_GROUPS = [
	'parallax',
	'bgParallax',
	'sticky',
	'pin',
	'blurReveal',
] as const;

/**
 * A tab already holds an effect of the block (dot in the tab).
 * @param fx
 * @param tab
 */
function tabInUse( fx: FxAttr | undefined, tab: GalleryTab ): boolean {
	const special = getItem( fx, 'special' )?.effect ?? '';
	if ( tab === 'scroll' ) {
		return (
			SCROLL_GROUPS.some( ( group ) =>
				Boolean( getItem( fx, group ) )
			) || special.startsWith( 'scroll.' )
		);
	}
	if ( tab === 'text' ) {
		const split = getItem( fx, 'reveal' )?.params?.split;
		return (
			Boolean( getItem( fx, 'count' ) ) ||
			special.startsWith( 'text.' ) ||
			( Boolean( split ) && split !== 'none' )
		);
	}
	return Boolean( getItem( fx, tab ) );
}

const STORAGE_KEY = 'neco-fx-gallery';

interface Memory {
	recent: string[];
	favorites: string[];
}

function readMemory(): Memory {
	try {
		const raw = JSON.parse(
			window.localStorage.getItem( STORAGE_KEY ) || '{}'
		);
		return {
			recent: Array.isArray( raw.recent )
				? raw.recent.slice( 0, 24 )
				: [],
			favorites: Array.isArray( raw.favorites ) ? raw.favorites : [],
		};
	} catch {
		return { recent: [], favorites: [] };
	}
}

function writeMemory( memory: Memory ): void {
	try {
		window.localStorage.setItem( STORAGE_KEY, JSON.stringify( memory ) );
	} catch {
		// Private mode: keep it for this session only.
	}
}

function reducedMotion(): boolean {
	return Boolean(
		window.matchMedia?.( '(prefers-reduced-motion: reduce)' ).matches
	);
}

function effectsOf( kind: GalleryKind, blockName: string ): EffectDef[] {
	const seen = new Set< string >();
	const out: EffectDef[] = [];
	for ( const prefix of PREFIXES[ kind ] ) {
		for ( const effect of effectsFor( prefix, blockName ) ) {
			if ( ! seen.has( effect.id ) ) {
				seen.add( effect.id );
				out.push( effect );
			}
		}
	}
	return out;
}

function recommendedFor( kind: GalleryKind, blockName: string ): string[] {
	return RECOMMENDED[ blockName ]?.[ kind ] ?? DEFAULT_RECOMMENDED[ kind ];
}

interface SampleProps {
	effect: EffectDef;
	kind: GalleryKind;
	blockName: string;
	active: boolean;
	inView: boolean;
}

/**
 * One live sample. `active` replays an entrance and shows the hover look.
 * @param root0
 * @param root0.effect
 * @param root0.kind
 * @param root0.blockName
 * @param root0.active
 * @param root0.inView
 */
function Sample( { effect, kind, blockName, active, inView }: SampleProps ) {
	const ref = useRef< HTMLSpanElement >( null );
	const output = useMemo(
		() =>
			computeOutput(
				setItem( undefined, kind, {
					effect: effect.id,
					trigger: TRIGGER[ kind ],
					params: {},
				} ),
				blockName
			),
		[ effect.id, kind, blockName ]
	);
	const still = reducedMotion();

	useEffect( () => {
		const el = ref.current;
		if ( ! el || still ) {
			return;
		}
		if ( kind === 'reveal' && active ) {
			el.classList.remove( 'is-neco-in', 'is-neco-done' );
			el.classList.add( 'is-neco-armed' );
			void el.offsetWidth;
			const timer = window.setTimeout(
				() => el.classList.add( 'is-neco-in' ),
				40
			);
			return () => window.clearTimeout( timer );
		}
		if ( kind === 'hover' ) {
			if ( active ) {
				ensureHoverMirror( el.ownerDocument );
			}
			forceHover( el, active );
		}
	}, [ active, kind, still ] );

	const data: Record< string, string > = {};
	for ( const [ name, value ] of Object.entries( output.data ) ) {
		if ( name !== 'data-neco-split' && name !== 'data-neco-tl' ) {
			data[ name ] = String( value );
		}
	}
	const classes = [
		'neco-gallery__sample',
		...output.classes,
		kind === 'loop' && inView && ! still ? 'is-neco-visible' : '',
	]
		.filter( Boolean )
		.join( ' ' );
	return (
		<span className="neco-gallery__stage" aria-hidden="true">
			<span
				ref={ ref }
				className={ classes }
				style={ output.style as any }
				{ ...data }
			>
				<span className="neco-gallery__sample-text">Aa</span>
			</span>
		</span>
	);
}

interface GalleryProps {
	clientId: string;
	blockName: string;
	fx: FxAttr | undefined;
	onChange: ( fx: FxAttr | undefined ) => void;
	/** Tab shown first. */
	initialKind?: GalleryTab;
	/** Tabs offered (default: all five). */
	kinds?: GalleryTab[];
	/** Called after an effect was chosen (e.g. to close a popover). */
	onPicked?: ( kind: GalleryKind, effectId: string | null ) => void;
}

export function EffectGallery( {
	clientId,
	blockName,
	fx,
	onChange,
	initialKind = 'reveal',
	kinds = [ 'reveal', 'loop', 'hover', 'scroll', 'text' ],
	onPicked,
}: GalleryProps ) {
	const [ tab, setTab ] = useState< GalleryTab >( initialKind );
	// "文字" lists text entrances; "スクロール" has its own controls instead of tiles.
	const kind: GalleryKind =
		tab === 'text' || tab === 'scroll' ? 'reveal' : tab;
	const [ query, setQuery ] = useState( '' );
	const [ filter, setFilter ] = useState( 'recommended' );
	const [ active, setActive ] = useState< string | null >( null );
	const [ memory, setMemory ] = useState< Memory >( readMemory );
	const [ visible, setVisible ] = useState< Set< string > >( new Set() );
	const grid = useRef< HTMLDivElement >( null );
	const hoverTimer = useRef( 0 );

	const all = useMemo( () => {
		const list = effectsOf( kind, blockName );
		return tab === 'text' ? list.filter( isTextEffect ) : list;
	}, [ kind, tab, blockName ] );
	const current = getItem( fx, kind )?.effect ?? null;
	const recommended =
		tab === 'text' ? TEXT_RECOMMENDED : recommendedFor( kind, blockName );
	const categories = useMemo(
		() =>
			Array.from(
				new Set(
					all.map( ( effect ) => effect.category ).filter( Boolean )
				)
			),
		[ all ]
	);

	const shown = useMemo( () => {
		const q = query.trim().toLowerCase();
		let list = all;
		if ( q ) {
			list = list.filter( ( effect ) =>
				`${ effect.label } ${ effect.category } ${ effect.id }`
					.toLowerCase()
					.includes( q )
			);
		} else if ( filter === 'recommended' ) {
			const picked = list.filter( ( effect ) =>
				recommended.includes( effect.id )
			);
			list = picked.length ? picked : list;
		} else if ( filter === 'recent' ) {
			list = memory.recent
				.map( ( id ) => list.find( ( effect ) => effect.id === id ) )
				.filter( Boolean ) as EffectDef[];
		} else if ( filter === 'favorites' ) {
			list = list.filter( ( effect ) =>
				memory.favorites.includes( effect.id )
			);
		} else if ( filter !== 'all' ) {
			list = list.filter( ( effect ) => effect.category === filter );
		}
		return list;
	}, [ all, query, filter, memory, recommended ] );

	// Loop samples run only while their tile is in view.
	useEffect( () => {
		const root = grid.current;
		if ( ! root || typeof IntersectionObserver === 'undefined' ) {
			return;
		}
		const observer = new IntersectionObserver(
			( entries ) => {
				setVisible( ( prev ) => {
					const next = new Set( prev );
					for ( const entry of entries ) {
						const id = ( entry.target as HTMLElement ).dataset
							.effect;
						if ( ! id ) {
							continue;
						}
						if ( entry.isIntersecting ) {
							next.add( id );
						} else {
							next.delete( id );
						}
					}
					return next;
				} );
			},
			{ root, threshold: 0.1 }
		);
		root.querySelectorAll( '[data-effect]' ).forEach( ( node ) =>
			observer.observe( node )
		);
		return () => observer.disconnect();
	}, [ shown ] );

	// Put the block back when the gallery closes.
	useEffect(
		() => () => {
			window.clearTimeout( hoverTimer.current );
			stopCandidate();
		},
		[ clientId, kind ]
	);

	const tryOn = ( effect: EffectDef | null ) => {
		window.clearTimeout( hoverTimer.current );
		setActive( effect?.id ?? null );
		if ( ! effect ) {
			stopCandidate();
			return;
		}
		hoverTimer.current = window.setTimeout( () => {
			const candidate = setItem( fx, kind, {
				effect: effect.id,
				trigger: TRIGGER[ kind ],
				params: {},
			} );
			previewCandidate(
				clientId,
				computeOutput( candidate, blockName ),
				kind
			);
		}, 120 );
	};

	const pick = ( effect: EffectDef | null ) => {
		window.clearTimeout( hoverTimer.current );
		stopCandidate();
		const item = getItem( fx, kind );
		onChange(
			setItem(
				fx,
				kind,
				effect
					? {
							effect: effect.id,
							trigger: item?.trigger ?? TRIGGER[ kind ],
							params: item?.params ?? {},
					  }
					: null
			)
		);
		if ( effect ) {
			const next = {
				...memory,
				recent: [
					effect.id,
					...memory.recent.filter( ( id ) => id !== effect.id ),
				].slice( 0, 24 ),
			};
			setMemory( next );
			writeMemory( next );
		}
		onPicked?.( kind, effect?.id ?? null );
	};

	const toggleFavorite = ( id: string ) => {
		const favorites = memory.favorites.includes( id )
			? memory.favorites.filter( ( item ) => item !== id )
			: [ ...memory.favorites, id ];
		const next = { ...memory, favorites };
		setMemory( next );
		writeMemory( next );
	};

	const filters: Array< [ string, string ] > = [
		[ 'recommended', __( 'おすすめ', 'wp-neco' ) ],
		[ 'all', __( 'すべて', 'wp-neco' ) ],
		[ 'recent', __( '最近使った', 'wp-neco' ) ],
		[ 'favorites', __( 'お気に入り', 'wp-neco' ) ],
		...categories.map( ( name ) => [ name, name ] as [ string, string ] ),
	];

	return (
		<div className="neco-gallery">
			{ kinds.length > 1 && (
				<div
					className="neco-gallery__tabs"
					role="tablist"
					aria-label={ __( '動きの種類', 'wp-neco' ) }
				>
					{ KINDS.filter( ( item ) =>
						kinds.includes( item.kind )
					).map( ( item ) => (
						<Button
							key={ item.kind }
							role="tab"
							aria-selected={ tab === item.kind }
							variant={
								tab === item.kind ? 'primary' : 'tertiary'
							}
							size="compact"
							onClick={ () => {
								window.clearTimeout( hoverTimer.current );
								stopCandidate();
								setTab( item.kind );
								setFilter( 'recommended' );
							} }
						>
							{ item.label }
							{ tabInUse( fx, item.kind ) ? ' ●' : '' }
						</Button>
					) ) }
				</div>
			) }
			{ tab === 'scroll' && (
				<div className="neco-gallery__panel">
					<ScrollSection
						clientId={ clientId }
						blockName={ blockName }
						fx={ fx }
						onChange={ onChange }
					/>
					<SpecialSection
						clientId={ clientId }
						blockName={ blockName }
						fx={ fx }
						onChange={ onChange }
						only="scroll"
					/>
				</div>
			) }
			{ tab !== 'scroll' && (
				<>
					<SearchControl
						__nextHasNoMarginBottom
						label={ __( '動きを探す', 'wp-neco' ) }
						placeholder={ __(
							'例：ふわっと、回転、光る',
							'wp-neco'
						) }
						value={ query }
						onChange={ setQuery }
						size="compact"
					/>
					{ ! query && (
						<div className="neco-gallery__filters">
							{ filters.map( ( [ value, label ] ) => (
								<button
									key={ value }
									type="button"
									className={
										'neco-gallery__chip' +
										( filter === value
											? ' is-selected'
											: '' )
									}
									aria-pressed={ filter === value }
									onClick={ () => setFilter( value ) }
								>
									{ label }
								</button>
							) ) }
						</div>
					) }
					<div
						className="neco-gallery__grid"
						ref={ grid }
						onMouseLeave={ () => tryOn( null ) }
					>
						<button
							type="button"
							className={
								'neco-gallery__tile is-none' +
								( current === null ? ' is-current' : '' )
							}
							onClick={ () => pick( null ) }
						>
							<span
								className="neco-gallery__stage"
								aria-hidden="true"
							>
								<span className="neco-gallery__sample">
									<span className="neco-gallery__sample-text">
										Aa
									</span>
								</span>
							</span>
							<span className="neco-gallery__label">
								{ __( 'なし', 'wp-neco' ) }
							</span>
						</button>
						{ shown.map( ( effect ) => {
							const favorite = memory.favorites.includes(
								effect.id
							);
							const heavy = ( effect.cost ?? 1 ) >= 3;
							return (
								<div
									key={ effect.id }
									className={
										'neco-gallery__cell' +
										( current === effect.id
											? ' is-current'
											: '' )
									}
									data-effect={ effect.id }
								>
									<button
										type="button"
										className="neco-gallery__tile"
										aria-pressed={ current === effect.id }
										onMouseEnter={ () => tryOn( effect ) }
										onFocus={ () => tryOn( effect ) }
										onBlur={ () => tryOn( null ) }
										onClick={ () => pick( effect ) }
										title={
											effect.reducedMotion === 'static'
												? __(
														'動きを減らす設定の閲覧者には、動かさずに表示します。',
														'wp-neco'
												  )
												: undefined
										}
									>
										<Sample
											effect={ effect }
											kind={ kind }
											blockName={ blockName }
											active={ active === effect.id }
											inView={ visible.has( effect.id ) }
										/>
										<span className="neco-gallery__label">
											{ effect.label }
										</span>
										{ ( heavy ||
											NEEDS_SETUP.includes(
												effect.id
											) ) && (
											<span className="neco-gallery__badge">
												{ NEEDS_SETUP.includes(
													effect.id
												)
													? __( '要設定', 'wp-neco' )
													: __( '重め', 'wp-neco' ) }
											</span>
										) }
									</button>
									<button
										type="button"
										className={
											'neco-gallery__fav' +
											( favorite ? ' is-on' : '' )
										}
										aria-pressed={ favorite }
										aria-label={
											favorite
												? sprintf(
														/* translators: %s: effect name */
														__(
															'%s をお気に入りから外す',
															'wp-neco'
														),
														effect.label
												  )
												: sprintf(
														/* translators: %s: effect name */
														__(
															'%s をお気に入りに追加',
															'wp-neco'
														),
														effect.label
												  )
										}
										onClick={ () =>
											toggleFavorite( effect.id )
										}
									>
										{ favorite ? '★' : '☆' }
									</button>
								</div>
							);
						} ) }
						{ ! shown.length && (
							<p className="neco-gallery__empty">
								{ filter === 'favorites'
									? __(
											'☆を押すと、ここに集められます。',
											'wp-neco'
									  )
									: __(
											'該当する動きがありません。',
											'wp-neco'
									  ) }
							</p>
						) }
					</div>
					{ tab === 'text' && (
						<div className="neco-gallery__panel">
							<TextSection
								clientId={ clientId }
								blockName={ blockName }
								fx={ fx }
								onChange={ onChange }
							/>
						</div>
					) }
					<p className="neco-gallery__hint">
						{ reducedMotion()
							? __(
									'この端末は「動きを減らす」設定のため、見本は止まっています。ブロック上での確認はできます。',
									'wp-neco'
							  )
							: __(
									'タイルにマウスを載せると、選んでいるブロックで試せます。クリックで決定します。',
									'wp-neco'
							  ) }
					</p>
				</>
			) }
		</div>
	);
}

/**
 * "見ながら選ぶ" button for the sidebar sections: opens the gallery on one kind.
 *
 * @param props
 * @param props.kind
 * @param props.clientId
 * @param props.blockName
 * @param props.fx
 * @param props.onChange
 */
export function GalleryButton( {
	kind,
	...props
}: Omit< GalleryProps, 'initialKind' | 'kinds' | 'onPicked' > & {
	kind: GalleryTab;
} ) {
	return (
		<Dropdown
			className="neco-gallery-button"
			contentClassName="neco-gallery-popover"
			popoverProps={ { placement: 'left-start', offset: 12 } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					variant="secondary"
					size="compact"
					icon="screenoptions"
					aria-expanded={ isOpen }
					onClick={ onToggle }
				>
					{ __( '見ながら選ぶ', 'wp-neco' ) }
				</Button>
			) }
			renderContent={ ( { onClose } ) => (
				<EffectGallery
					{ ...props }
					initialKind={ kind }
					kinds={ [ kind ] }
					onPicked={ () => onClose() }
				/>
			) }
		/>
	);
}
