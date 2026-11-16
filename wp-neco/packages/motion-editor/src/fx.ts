/**
 * necoFx attribute helpers shared by the Motion editor panel and the preview.
 * The output mirrors WPNeco\Modules\Motion\Renderer::output() so the editor shows what the
 * public page will render.
 */
import { sceneData } from './timeline-model';

export type Group =
	| 'reveal'
	| 'loop'
	| 'parallax'
	| 'bgParallax'
	| 'sticky'
	| 'hover'
	| 'blurReveal'
	| 'pin'
	| 'click'
	| 'count'
	| 'special';

/** One per block: SVG drawing, marquee, scroll-linked video, horizontal section (M3). */
/** Hover looks drawn by interact.css alone (mirrors Fx::CSS_HOVERS). */
export const CSS_HOVERS = [
	'glow',
	'gradient-border',
	'underline',
	'fill',
	'press',
	'icon-spin',
	'glass-frost',
	'shine-sweep',
];
/** CSS hover looks that take an accent colour. */
export const COLOR_HOVERS = [ 'glow', 'underline', 'fill' ];

export const SPECIAL = [
	'svg.line-draw',
	'text.marquee',
	'scroll.video',
	'scroll.horizontal',
];

export interface FxItem {
	id: string;
	trigger?: string;
	effect: string;
	params?: Record< string, any >;
	/** Timeline position (design §7.2.6); see timeline-model.ts. */
	timeline?: {
		scope: 'page' | 'hero' | 'scene';
		start: number;
		end: number;
		rel?: 'none' | 'with' | 'after';
		ref?: { block: string; fx: string };
		mode?: 'scrub' | 'time';
		out?: number | null;
	};
}

export interface FxStatic {
	blend?: string;
	filter?: string;
	glow?: { size?: number; color?: string };
	overlay?: { gradient?: string; opacity?: number };
	mask?: { shape?: string };
	textMask?: { gradient?: string };
	glass?: { blur?: number; alpha?: number; edge?: boolean };
	/** Free placement in a container: offset (px) and stacking order. */
	offset?: { x?: number; y?: number; z?: number };
	/** Focal point of an image (0–1), design bar "画像". */
	focal?: { x?: number; y?: number };
	/** Colours while hovered (design bar "ホバー"). */
	hover?: { text?: string; background?: string; border?: string };
	grain?: { opacity?: number };
	layered?: { offset?: number; color?: string; blend?: string };
	pattern?: { kind?: string; a?: string; b?: string; size?: number };
	divider?: {
		shape?: string;
		position?: string;
		color?: string;
		height?: number;
		flip?: boolean;
	};
}

export interface FxAttr {
	v?: number;
	anim?: FxItem[];
	interact?: FxItem[];
	static?: FxStatic;
	devices?: { mobile?: { off?: string[] } };
}

export interface EffectDef {
	id: string;
	label: string;
	category: string;
	targets: string[];
	flags: string[];
	/** Relative weight (1 light … 3 heavy). */
	cost?: number;
	reducedMotion: string;
	params: Record< string, any >;
}

export interface MotionData {
	canEdit: boolean;
	effects: EffectDef[];
	easings: Array< { id: string; label: string; css: string } >;
	filters: string[];
	masks: Record< string, string >;
	dividers?: Record< string, string >;
	blends: string[];
	splitBlocks: string[];
}

export const data: MotionData = ( window as any ).necoMotion || {
	canEdit: false,
	effects: [],
	easings: [],
	filters: [],
	masks: {},
	blends: [],
	splitBlocks: [],
};

export const GROUP_IDS: Record< Group, string > = {
	reveal: 'rv',
	loop: 'lp',
	parallax: 'px',
	bgParallax: 'bg',
	sticky: 'st',
	hover: 'hv',
	blurReveal: 'sr',
	pin: 'pn',
	click: 'ck',
	count: 'ct',
	special: 'sp',
};

/** Entrances whose CSS is in a block style (see Fx::BLOCK_REVEALS). */
export const BLOCK_REVEALS = [ 'heading', 'cover' ];

export function groupOf( effect: string ): Group | null {
	if ( SPECIAL.includes( effect ) ) {
		return 'special';
	}
	if ( effect === 'text.count-up' ) {
		return 'count';
	}
	if ( effect.startsWith( 'click.' ) ) {
		return 'click';
	}
	if ( effect === 'scroll.zoom' ) {
		return 'parallax';
	}
	if (
		effect.startsWith( 'reveal.' ) ||
		effect.startsWith( 'text.' ) ||
		BLOCK_REVEALS.some( ( p ) => effect.startsWith( `${ p }.` ) )
	) {
		return 'reveal';
	}
	if ( effect === 'scroll.blur-reveal' ) {
		return 'blurReveal';
	}
	if ( effect === 'scroll.pin' ) {
		return 'pin';
	}
	if ( effect.startsWith( 'loop.' ) ) {
		return 'loop';
	}
	if ( effect === 'scroll.parallax' ) {
		return 'parallax';
	}
	if ( effect === 'scroll.bg-parallax' ) {
		return 'bgParallax';
	}
	if ( effect === 'scroll.sticky' ) {
		return 'sticky';
	}
	if ( effect.startsWith( 'hover.' ) ) {
		return 'hover';
	}
	return null;
}

export function getItem(
	fx: FxAttr | undefined,
	group: Group
): FxItem | undefined {
	const list = group === 'hover' ? fx?.interact : fx?.anim;
	return ( list || [] ).find( ( item ) => groupOf( item.effect ) === group );
}

/**
 * Returns a new attribute with the group's item replaced (or removed when item is null).
 * @param fx
 * @param group
 * @param item
 */
export function setItem(
	fx: FxAttr | undefined,
	group: Group,
	item: Omit< FxItem, 'id' > | null
): FxAttr | undefined {
	const key = group === 'hover' ? 'interact' : 'anim';
	const list = ( fx?.[ key ] || [] ).filter(
		( entry ) => groupOf( entry.effect ) !== group
	);
	if ( item ) {
		list.push( { id: GROUP_IDS[ group ], ...item } );
	}
	return clean( { ...( fx || {} ), v: 1, [ key ]: list } );
}

export function setStatic(
	fx: FxAttr | undefined,
	patch: Partial< FxStatic >
): FxAttr | undefined {
	const next: FxStatic = { ...( fx?.static || {} ), ...patch };
	( Object.keys( next ) as Array< keyof FxStatic > ).forEach( ( key ) => {
		if ( next[ key ] === undefined || next[ key ] === '' ) {
			delete next[ key ];
		}
	} );
	return clean( { ...( fx || {} ), v: 1, static: next } );
}

export function isMobileOff( fx: FxAttr | undefined, group: Group ): boolean {
	return ( fx?.devices?.mobile?.off || [] ).includes( GROUP_IDS[ group ] );
}

export function setMobileOff(
	fx: FxAttr | undefined,
	group: Group,
	off: boolean
): FxAttr | undefined {
	const id = GROUP_IDS[ group ];
	const current = new Set( fx?.devices?.mobile?.off || [] );
	if ( off ) {
		current.add( id );
	} else {
		current.delete( id );
	}
	return clean( {
		...( fx || {} ),
		v: 1,
		devices: { mobile: { off: Array.from( current ) } },
	} );
}

/**
 * Drops empty parts so blocks without effects keep a clean attribute (undefined).
 * @param fx
 */
export function clean( fx: FxAttr ): FxAttr | undefined {
	const out: FxAttr = { v: 1 };
	if ( fx.anim?.length ) {
		out.anim = fx.anim;
	}
	if ( fx.interact?.length ) {
		out.interact = fx.interact;
	}
	if ( fx.static && Object.keys( fx.static ).length ) {
		out.static = fx.static;
	}
	if ( fx.devices?.mobile?.off?.length ) {
		out.devices = fx.devices;
	}
	return Object.keys( out ).length > 1 ? out : undefined;
}

export function effectById( id: string ): EffectDef | undefined {
	return data.effects.find( ( effect ) => effect.id === id );
}

export function effectsFor( prefix: string, blockName: string ): EffectDef[] {
	return data.effects.filter(
		( effect ) =>
			effect.id.startsWith( prefix ) &&
			( effect.targets.includes( '*' ) ||
				effect.targets.includes( blockName ) )
	);
}

const FILTER_CSS: Record< string, string > = {
	grayscale: 'grayscale(1)',
	sepia: 'sepia(0.75)',
	vintage: 'sepia(0.35) contrast(1.08) saturate(0.85) brightness(1.04)',
	soft: 'blur(2px)',
	blur: 'blur(6px)',
	bright: 'brightness(1.18)',
	dark: 'brightness(0.62)',
	contrast: 'contrast(1.3)',
	vivid: 'saturate(1.6)',
	muted: 'saturate(0.55)',
	cool: 'hue-rotate(-12deg) saturate(1.1)',
	warm: 'sepia(0.2) saturate(1.2) hue-rotate(-6deg)',
	invert: 'invert(1)',
};

function presetToCss( value: string ): string {
	const match = /^var:(preset|custom)\|(.+)$/.exec( value );
	if ( ! match ) {
		return value;
	}
	return `var(--wp--${ match[ 1 ] }--${ match[ 2 ]
		.split( '|' )
		.join( '--' ) })`;
}

/**
 * The data-neco-rv value of an entrance effect (same as Fx::item() on the server).
 * @param id
 */
export function revealKey( id: string ): string {
	const [ prefix, ...rest ] = id.split( '.' );
	return BLOCK_REVEALS.includes( prefix )
		? `${ prefix }-${ rest.join( '.' ) }`
		: id.slice( 7 );
}

export interface Output {
	classes: string[];
	data: Record< string, string >;
	style: Record< string, string >;
}

/**
 * Classes, data attributes and variables for the editor preview.
 * @param fx
 * @param blockName
 */
export function computeOutput(
	fx: FxAttr | undefined,
	blockName: string
): Output {
	const out: Output = { classes: [], data: {}, style: {} };
	if ( ! fx ) {
		return out;
	}
	let motion = false;
	const flags: string[] = [];

	const reveal = getItem( fx, 'reveal' );
	if ( reveal ) {
		const aliases: Record< string, string > = {
			'text.typing': 'reveal.typewriter',
			'text.split-reveal': 'reveal.fade-up',
		};
		const id = aliases[ reveal.effect ] ?? reveal.effect;
		const def = effectById( id );
		if ( def ) {
			motion = true;
			flags.push( ...def.flags );
			out.classes.push( 'neco-rv' );
			out.data[ 'data-neco-rv' ] = revealKey( id );
			const p = { ...( reveal.params || {} ) };
			const tl = reveal.timeline;
			if ( tl && tl.scope !== 'scene' ) {
				p.delay = tl.start;
				p.duration = Math.max( 50, tl.end - tl.start );
			}
			if ( tl ) {
				out.data[ 'data-neco-trigger' ] = {
					page: 'load',
					hero: 'slide',
					scene: 'scene',
				}[ tl.scope ];
				if ( tl.scope === 'scene' ) {
					out.data[ 'data-neco-tl' ] = sceneData( tl );
				}
			}
			if ( typeof p.duration === 'number' ) {
				out.style[ '--neco-rv-dur-user' ] = `${ p.duration }ms`;
			}
			if ( typeof p.delay === 'number' ) {
				out.style[ '--neco-rv-delay-user' ] = `${ p.delay }ms`;
			}
			if ( p.distance ) {
				out.style[ '--neco-rv-dist-user' ] = String( p.distance );
			}
			if ( p.easing ) {
				out.style[ '--neco-rv-ease-user' ] = String( p.easing );
			}
		}
	}

	const loop = getItem( fx, 'loop' );
	if ( loop ) {
		const def = effectById( loop.effect );
		if ( def ) {
			motion = true;
			flags.push( ...def.flags );
			out.classes.push( 'neco-lp' );
			out.data[ 'data-neco-lp' ] = loop.effect.slice( 5 );
			const p = loop.params || {};
			out.style[ '--neco-lp-dur-user' ] = `${
				typeof p.duration === 'number'
					? p.duration
					: def.params?.duration?.default ?? 3000
			}ms`;
			if ( typeof p.strength === 'number' ) {
				out.style[ '--neco-lp-k-user' ] = String( p.strength );
			}
		}
	}

	if ( getItem( fx, 'parallax' ) ) {
		motion = true;
	}
	if ( getItem( fx, 'bgParallax' ) ) {
		out.classes.push( 'neco-sc-bgpx' );
	}
	// Sticky works in the canvas too (same class and offset as Renderer::output()).
	const sticky = getItem( fx, 'sticky' );
	if ( sticky ) {
		out.classes.push( 'neco-sc-sticky' );
		const offset = sticky.params?.offset;
		if (
			typeof offset === 'string' &&
			/^\d+(\.\d+)?(px|rem|vh)$/.test( offset )
		) {
			out.style[ '--neco-sticky-offset' ] = offset;
		}
	}

	const hover = getItem( fx, 'hover' );
	if ( hover ) {
		motion = true;
		const key = hover.effect.slice( 6 );
		out.classes.push( `neco-hv-${ key }` );
		const p = hover.params || {};
		if ( key === 'zoom' ) {
			out.style[ '--neco-hv-scale' ] = String( p.scale ?? 1.08 );
		}
		if ( key === 'lift' ) {
			out.style[ '--neco-hv-lift' ] = `${ p.lift ?? -6 }px`;
		}
		if ( key === 'blur-reveal' ) {
			out.style[ '--neco-hv-blur' ] = `${ p.blur ?? 10 }px`;
		}
		if ( key === 'lens' ) {
			out.data[ 'data-neco-lens' ] = String( p.zoom ?? 2 );
			out.style[ '--neco-lens-size' ] = `${ p.size ?? 160 }px`;
		}
		if ( key === 'magnetic' ) {
			out.data[ 'data-neco-magnetic' ] = String( p.strength ?? 0.35 );
		}
		if ( key === 'flip' ) {
			out.classes.push( `is-flip-${ p.axis === 'x' ? 'x' : 'y' }` );
		}
		if ( CSS_HOVERS.includes( key ) && p.color ) {
			out.style[ '--neco-hv-color' ] = presetToCss( String( p.color ) );
		}
		if ( key === 'tooltip' && p.text ) {
			out.data[ 'data-neco-tooltip' ] = String( p.text );
			out.data[ 'data-neco-tooltip-pos' ] =
				p.position === 'bottom' ? 'bottom' : 'top';
		}
	}

	const special = getItem( fx, 'special' );
	if ( special ) {
		motion = true;
		const key = special.effect.split( '.' )[ 1 ];
		const p = special.params || {};
		out.classes.push( `neco-sp-${ key }` );
		if ( key === 'line-draw' ) {
			out.data[ 'data-neco-draw' ] =
				p.mode === 'scroll' ? 'scroll' : 'inview';
			out.style[ '--neco-draw-dur' ] = `${ p.duration ?? 1800 }ms`;
		} else if ( key === 'marquee' ) {
			out.data[ 'data-neco-marquee' ] = String( p.speed ?? 80 );
			out.style[ '--neco-mq-gap' ] = `${ p.gap ?? 48 }px`;
			if ( p.direction === 'right' ) {
				out.classes.push( 'is-mq-right' );
			}
			if ( p.pauseOnHover ) {
				out.classes.push( 'is-mq-pause' );
			}
		} else if ( key === 'video' ) {
			out.data[ 'data-neco-scroll-video' ] = String( p.length ?? 200 );
		} else {
			out.data[ 'data-neco-horizontal' ] = p.mobile ? 'all' : 'desktop';
			if ( Number( p.width ) > 0 ) {
				out.style[ '--neco-hz-w' ] = `${ Number( p.width ) }px`;
			}
			out.style[ '--neco-hz-w-sp' ] = `${ Number(
				p.widthMobile ?? 80
			) }vw`;
		}
	}

	const click = getItem( fx, 'click' );
	if ( click ) {
		out.classes.push( `neco-ck-${ click.effect.slice( 6 ) }` );
	}
	if ( getItem( fx, 'count' ) ) {
		out.classes.push( 'neco-ct' );
	}

	const st = fx.static || {};
	if ( st.textMask?.gradient ) {
		out.classes.push( 'neco-st-textmask' );
		out.style[ '--neco-textmask' ] = st.textMask.gradient;
	}
	if ( st.glass ) {
		out.classes.push( 'neco-st-glass' );
		out.style[ '--neco-glass-blur' ] = `${ st.glass.blur ?? 12 }px`;
		out.style[ '--neco-glass-alpha' ] = String( st.glass.alpha ?? 0.35 );
		if ( st.glass.edge ) {
			out.classes.push( 'is-glass-edge' );
		}
	}
	if ( st.grain ) {
		out.classes.push( 'neco-st-grain' );
		out.style[ '--neco-grain-o' ] = String( st.grain.opacity ?? 0.18 );
	}
	if ( st.layered ) {
		out.classes.push( 'neco-st-layered' );
		out.style[ '--neco-layer-offset' ] = `${ st.layered.offset ?? 16 }px`;
		out.style[ '--neco-layer-color' ] = st.layered.color
			? presetToCss( st.layered.color )
			: 'currentColor';
	}
	if ( st.pattern?.kind ) {
		out.classes.push(
			'neco-st-pattern',
			`is-pattern-${ st.pattern.kind }`
		);
		out.style[ '--neco-pat-a' ] = presetToCss(
			st.pattern.a || 'rgba(0,0,0,0.08)'
		);
		out.style[ '--neco-pat-b' ] = presetToCss(
			st.pattern.b || 'transparent'
		);
		out.style[ '--neco-pat-size' ] = `${ st.pattern.size ?? 24 }px`;
	}
	if ( st.divider?.shape && data.dividers?.[ st.divider.shape ] ) {
		const svg = encodeURIComponent(
			`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 100" preserveAspectRatio="none"><path d="${
				data.dividers[ st.divider.shape ]
			}"/></svg>`
		);
		out.classes.push(
			'neco-st-divider',
			`is-divider-${ st.divider.position || 'bottom' }`
		);
		if ( st.divider.flip ) {
			out.classes.push( 'is-divider-flip' );
		}
		out.style[ '--neco-div-mask' ] = `url("data:image/svg+xml,${ svg }")`;
		out.style[ '--neco-div-color' ] = presetToCss(
			st.divider.color || 'var(--wp--preset--color--base, #fff)'
		);
		out.style[ '--neco-div-h' ] = `${ st.divider.height ?? 60 }px`;
	}
	if ( st.blend && st.blend !== 'normal' ) {
		out.classes.push( 'neco-st-blend' );
		out.style[ '--neco-blend' ] = st.blend;
	}
	if ( st.filter && FILTER_CSS[ st.filter ] ) {
		out.classes.push( 'neco-st-filter' );
		out.style[ '--neco-st-filter' ] = FILTER_CSS[ st.filter ];
	}
	if ( st.offset && ( st.offset.x || st.offset.y || st.offset.z ) ) {
		out.classes.push( 'neco-st-offset' );
		for ( const axis of [ 'x', 'y', 'z' ] as const ) {
			const value = st.offset[ axis ];
			if ( value ) {
				out.style[ `--neco-o${ axis }` ] =
					axis === 'z' ? String( value ) : `${ value }px`;
			}
		}
	}
	if (
		st.focal &&
		typeof st.focal.x === 'number' &&
		typeof st.focal.y === 'number'
	) {
		out.classes.push( 'neco-st-focal' );
		out.style[ '--neco-focal' ] = `${
			Math.round( st.focal.x * 1000 ) / 10
		}% ${ Math.round( st.focal.y * 1000 ) / 10 }%`;
	}
	if ( st.hover ) {
		for ( const part of [ 'text', 'background', 'border' ] as const ) {
			const color = st.hover[ part ];
			if ( color ) {
				out.classes.push( `neco-hl-${ part }` );
				out.style[ `--neco-hl-${ part }` ] = presetToCss( color );
			}
		}
	}
	if ( st.glow?.size ) {
		out.classes.push( 'neco-st-glow' );
		out.style[ '--neco-glow-size' ] = `${ st.glow.size }px`;
		out.style[ '--neco-glow-color' ] = st.glow.color
			? presetToCss( st.glow.color )
			: 'currentColor';
	}
	if ( st.overlay?.gradient ) {
		out.classes.push( 'neco-st-overlay' );
		out.style[ '--neco-overlay' ] = presetToCss( st.overlay.gradient );
		out.style[ '--neco-overlay-o' ] = String( st.overlay.opacity ?? 0.5 );
	}
	if ( st.mask?.shape && data.masks[ st.mask.shape ] ) {
		out.classes.push( 'neco-st-mask' );
		out.style[ '--neco-mask' ] = data.masks[ st.mask.shape ];
	}

	if ( out.classes.length || motion ) {
		out.classes.unshift( 'neco-fx' );
	}
	if ( motion ) {
		out.classes.push( 'neco-fx-m' );
	}
	if ( flags.includes( 'transform' ) ) {
		out.classes.push( 'neco-fx-t' );
	}
	if ( flags.includes( 'filter' ) ) {
		out.classes.push( 'neco-fx-f' );
	}
	void blockName;
	return out;
}
