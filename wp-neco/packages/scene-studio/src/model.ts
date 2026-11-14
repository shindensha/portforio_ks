/**
 * シーンスタジオ — the scene data and how a layer looks at a scroll position.
 *
 * Shared by the studio (preview), the block editor preview and the public page runtime, so
 * all three show the same thing. Pure functions only (no WordPress imports).
 *
 * Coordinates are percent of the stage (x, y = top-left corner, w = width). Text sizes are
 * pixels at a reference stage width (PC 1440px, phone 390px) and scale with the stage.
 */

import { ENTRANCES, type EntranceSpec } from './effects-table.ts';

export type LayerType = 'heading' | 'text' | 'image' | 'button' | 'video';
export type Device = 'pc' | 'sp';

export interface Box {
	x: number;
	y: number;
	w: number;
	/** Text size in px at the reference width. */
	size: number;
	hidden?: boolean;
}

export interface Motion {
	effect: string;
	/** Start, percent of the scene. */
	at: number;
	/** Length, percent of the scene. */
	dur: number;
}

export interface Layer {
	id: string;
	type: LayerType;
	name?: string;
	text?: string;
	level?: number;
	url?: string;
	alt?: string;
	href?: string;
	pc: Box;
	/** Phone values; missing ones follow the PC value (text size: scaled). */
	sp?: Partial< Box >;
	color?: string;
	bg?: string;
	weight?: number;
	align?: 'left' | 'center' | 'right';
	vertical?: boolean;
	radius?: number;
	shadow?: boolean;
	in: Motion | null;
	out: Motion | null;
	loop?: 'none' | 'float' | 'pulse' | 'sway';
	/** Moves up (px at the reference width) while the scene passes; negative moves down. */
	parallax?: number;
}

export interface SceneBackground {
	start: number;
	kind: 'color' | 'gradient' | 'image' | 'video';
	color?: string;
	gradient?: string;
	url?: string;
	id?: number;
	mobileUrl?: string;
	mobileId?: number;
	focal?: string;
	overlay?: string;
	motion?: 'none' | 'zoom' | 'kenburns' | 'parallax';
	transition?: string;
	duration?: number;
}

export interface Slide {
	id: string;
	/** Background of the slide (one per slide). */
	bg?: SceneBackground;
	layers: Layer[];
}

export interface SliderSettings {
	transition: string;
	/** Transition length (ms). */
	speed: number;
	/** How long each slide shows (ms); its layers' entrances use this as 0–100 %. */
	interval: number;
	autoplay: boolean;
	loop: boolean;
	arrows: boolean;
	dots: boolean;
	/** CSS height of the slider on PC and on phones ("" = same as PC). */
	height: string;
	heightMobile: string;
}

export interface Scene {
	v: 1;
	/** "scroll": a scroll scene (default); "slider": slides that change over time. */
	kind?: 'scroll' | 'slider';
	slides?: Slide[];
	slider?: SliderSettings;
	length: number;
	lengthMobile: number;
	stageHeight: string;
	backgrounds: SceneBackground[];
	bgTransition: string;
	bgDuration: number;
	layers: Layer[];
}

export const REFERENCE: Record< Device, number > = { pc: 1440, sp: 390 };

/** Slide transitions (the CSS keyframes are in blocks/scene/style.css: neco-sl-in-*). */
export const SLIDE_TRANSITIONS: Array< [ string, string ] > = [
	[ 'fade', 'フェード' ],
	[ 'slide', 'スライド（横に送る）' ],
	[ 'slide-up', 'スライド（縦に送る）' ],
	[ 'cover', '上に重ねる' ],
	[ 'zoom-in', 'ズームイン' ],
	[ 'zoom-out', 'ズームアウト' ],
	[ 'blur', 'ぼかし' ],
	[ 'wipe', 'ワイプ' ],
	[ 'circle', '円形に広がる' ],
	[ 'flip', '裏返す' ],
	[ 'none', '切り替えなし（即時）' ],
];

export const SLIDER_DEFAULTS: SliderSettings = {
	transition: 'fade',
	speed: 800,
	interval: 6000,
	autoplay: true,
	loop: true,
	arrows: true,
	dots: true,
	height: '70vh',
	heightMobile: '',
};

/**
 * Scene to draw for one slide (the slide's background and layers).
 *
 * @param scene Slider.
 * @param index Slide number (0-based).
 */
export function slideView( scene: Scene, index: number ): Scene {
	const slide = scene.slides?.[ index ];
	return {
		...scene,
		backgrounds: slide?.bg ? [ { ...slide.bg, start: 0 } ] : [],
		layers: slide?.layers || [],
	};
}

export function newSlide( n = 1 ): Slide {
	return {
		id: newId(),
		bg: {
			start: 0,
			kind: 'gradient',
			gradient: [
				'linear-gradient(135deg, #1d2b64, #6a3093)',
				'linear-gradient(135deg, #0f2027, #2c5364)',
				'linear-gradient(135deg, #614385, #516395)',
			][ ( n - 1 ) % 3 ],
			motion: 'none',
		},
		layers: [
			{
				...newLayer( 'heading', {
					text: `スライド ${ n } の見出し`,
					x: 8,
					y: 34,
				} ),
				in: { effect: 'fade-up', at: 0, dur: 12 },
			},
			{
				...newLayer( 'text', {
					text: '説明の文章',
					x: 8,
					y: 56,
				} ),
				in: { effect: 'fade-up', at: 8, dur: 12 },
			},
		],
	};
}

export function newSlider(): Scene {
	return {
		...newScene(),
		kind: 'slider',
		backgrounds: [],
		layers: [],
		slides: [ newSlide( 1 ), newSlide( 2 ), newSlide( 3 ) ],
		slider: { ...SLIDER_DEFAULTS },
	};
}

/**
 * Aspect of the preview stage for a CSS height, on a 1440×900 (PC) / 390×844 (phone) screen.
 *
 * @param height CSS height (vh, svh, dvh, px).
 * @param device Device.
 */
export function previewAspect( height: string, device: Device ): string {
	const screen = device === 'pc' ? [ 1440, 900 ] : [ 390, 844 ];
	const m = /^(\d+(?:\.\d+)?)(px|vh|svh|dvh|lvh)$/.exec( height || '' );
	if ( ! m ) {
		return device === 'pc' ? '16 / 9' : '9 / 19.5';
	}
	const px =
		m[ 2 ] === 'px'
			? Number( m[ 1 ] )
			: ( Number( m[ 1 ] ) / 100 ) * screen[ 1 ];
	return `${ screen[ 0 ] } / ${ Math.max( 120, Math.round( px ) ) }`;
}
/** Phone text size when none is set: this share of the PC size, at the phone width. */
export const PHONE_TEXT_SCALE = 0.6;

/** Entrances: the standard editor's entrances plus the studio's first ones (generated). */
export const EFFECTS: Array< [ string, string ] > = Object.entries(
	ENTRANCES
).map( ( [ key, spec ] ) => [ key, spec.label ] );

export const LOOPS: Array< [ string, string ] > = [
	[ 'none', 'なし' ],
	[ 'float', 'ふわふわ' ],
	[ 'pulse', '鼓動' ],
	[ 'sway', 'ゆらゆら' ],
];

const clamp = ( v: number, min: number, max: number ) =>
	Math.min( max, Math.max( min, v ) );

let counter = 0;
export function newId(): string {
	counter = ( counter + 1 ) % 1000;
	return (
		'l' +
		Date.now().toString( 36 ).slice( -5 ) +
		Math.random().toString( 36 ).slice( 2, 5 ) +
		counter
	);
}

export function newScene(): Scene {
	return {
		v: 1,
		length: 300,
		lengthMobile: 0,
		stageHeight: '100svh',
		backgrounds: [
			{
				start: 0,
				kind: 'gradient',
				gradient: 'linear-gradient(160deg, #0f2027, #2c5364)',
				motion: 'none',
			},
		],
		bgTransition: 'fade',
		bgDuration: 800,
		layers: [
			newLayer( 'heading', { text: 'シーンのタイトル', x: 10, y: 35 } ),
			newLayer( 'text', {
				text: 'スクロールに合わせて表示する文章',
				x: 10,
				y: 55,
				at: 20,
			} ),
		],
	};
}

export function newLayer(
	type: LayerType,
	options: { text?: string; x?: number; y?: number; at?: number } = {}
): Layer {
	const at = options.at ?? 0;
	const base: Layer = {
		id: newId(),
		type,
		pc: {
			x: options.x ?? 10,
			y: options.y ?? 40,
			w: 40,
			size: 20,
		},
		color: '#ffffff',
		align: 'left',
		in: { effect: 'fade-up', at, dur: 15 },
		out: null,
		loop: 'none',
		parallax: 0,
	};
	if ( type === 'heading' ) {
		return {
			...base,
			text: options.text ?? '見出し',
			level: 2,
			weight: 700,
			pc: { ...base.pc, w: 60, size: 56 },
		};
	}
	if ( type === 'text' ) {
		return { ...base, text: options.text ?? '文章', weight: 400 };
	}
	if ( type === 'button' ) {
		return {
			...base,
			text: options.text ?? 'くわしく見る',
			href: '',
			bg: '#ffffff',
			color: '#111111',
			radius: 999,
			weight: 700,
			pc: { ...base.pc, w: 16, size: 18 },
		};
	}
	// image / video
	return {
		...base,
		url: '',
		alt: '',
		radius: 0,
		pc: { ...base.pc, w: 30, size: 16 },
	};
}

/**
 * Position / size of a layer on a device (phone values fall back to PC).
 *
 * @param layer  Layer.
 * @param device Device.
 */
export function boxOf( layer: Layer, device: Device ): Box {
	if ( device === 'pc' ) {
		return layer.pc;
	}
	const sp = layer.sp || {};
	return {
		x: sp.x ?? layer.pc.x,
		y: sp.y ?? layer.pc.y,
		w: sp.w ?? layer.pc.w,
		size:
			sp.size ?? Math.round( layer.pc.size * PHONE_TEXT_SCALE * 10 ) / 10,
		hidden: sp.hidden ?? false,
	};
}

export interface LayerState {
	opacity: number;
	transform: string;
	filter: string;
	clipPath: string;
	letterSpacing: string;
	transformOrigin: string;
	/** Fully hidden (before it comes in / after it left). */
	gone: boolean;
}

/**
 * Easing of an entrance: its own cubic-bezier / steps, else a soft ease-out.
 *
 * @param ease CSS timing function.
 */
export function easing( ease: string | undefined ): ( t: number ) => number {
	const bezier =
		/^cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)$/.exec(
			ease || ''
		);
	if ( bezier ) {
		const [ x1, y1, x2, y2 ] = bezier.slice( 1 ).map( Number );
		const at = ( a: number, b: number, u: number ) =>
			3 * a * u * ( 1 - u ) * ( 1 - u ) +
			3 * b * u * u * ( 1 - u ) +
			u * u * u;
		return ( t: number ) => {
			// Find u for x = t (bisection), then return y(u).
			let lo = 0;
			let hi = 1;
			for ( let i = 0; i < 24; i++ ) {
				const mid = ( lo + hi ) / 2;
				if ( at( x1, x2, mid ) < t ) {
					lo = mid;
				} else {
					hi = mid;
				}
			}
			return at( y1, y2, ( lo + hi ) / 2 );
		};
	}
	if ( /^steps\(/.test( ease || '' ) ) {
		return ( t: number ) => ( t >= 1 ? 1 : 0 );
	}
	return ( t: number ) => 1 - Math.pow( 1 - t, 3 );
}

/**
 * A length scaled by f ("40px" × 0.5 → "20px").
 * @param value
 * @param f
 */
function part( value: string | undefined, f: number ): string {
	const m = /^(-?[\d.]+)([a-z%]*)$/.exec( value || '' );
	if ( ! m ) {
		return '0';
	}
	return `${ Math.round( Number( m[ 1 ] ) * f * 100 ) / 100 }${ m[ 2 ] }`;
}

/**
 * Numbers of `from` moved toward `to` by k (both written the same way).
 * @param from
 * @param to
 * @param k
 */
function between( from: string, to: string, k: number ): string {
	const a = from.match( /-?[\d.]+/g ) || [];
	const b = to.match( /-?[\d.]+/g ) || [];
	if ( a.length !== b.length ) {
		return k < 1 ? from : to;
	}
	let i = 0;
	return from.replace( /-?[\d.]+/g, () => {
		const v =
			Number( a[ i ] ) + ( Number( b[ i ] ) - Number( a[ i ] ) ) * k;
		i++;
		return String( Math.round( v * 100 ) / 100 );
	} );
}

/**
 * Look of an entrance at t (0 = not shown yet, 1 = shown): the entrance's starting state
 * moved toward the normal state.
 *
 * @param effect Entrance name.
 * @param t      Progress of the entrance (0…1).
 */
export function effectAt(
	effect: string,
	t: number
): Omit< LayerState, 'gone' > {
	const out = {
		opacity: 1,
		transform: '',
		filter: '',
		clipPath: '',
		letterSpacing: '',
		transformOrigin: '',
	};
	if ( effect === 'none' ) {
		out.opacity = t > 0 ? 1 : 0;
		return out;
	}
	const spec: EntranceSpec = ENTRANCES[ effect ] || ENTRANCES.fade;
	const c = clamp( t, 0, 1 );
	let k = c;
	if ( c > 0 && c < 1 ) {
		k = easing( spec.ease )( c );
	}
	const r = 1 - k;
	if ( spec.o !== undefined ) {
		out.opacity = clamp( spec.o + ( 1 - spec.o ) * k, 0, 1 );
	}
	if ( r !== 0 ) {
		const parts: string[] = [];
		if ( spec.rx || spec.ry ) {
			parts.push( 'perspective(800px)' );
		}
		if ( spec.x || spec.y ) {
			parts.push(
				`translate(${ part( spec.x, r ) }, ${ part( spec.y, r ) })`
			);
		}
		if ( spec.r ) {
			parts.push( `rotate(${ part( spec.r, r ) })` );
		}
		if ( spec.rx ) {
			parts.push( `rotateX(${ part( spec.rx, r ) })` );
		}
		if ( spec.ry ) {
			parts.push( `rotateY(${ part( spec.ry, r ) })` );
		}
		if ( spec.skew ) {
			parts.push( `skewX(${ part( spec.skew, r ) })` );
		}
		const sx = spec.sx ?? spec.s;
		const sy = spec.sy ?? spec.s;
		if ( sx !== undefined || sy !== undefined ) {
			const fx = ( sx ?? 1 ) + ( 1 - ( sx ?? 1 ) ) * k;
			const fy = ( sy ?? 1 ) + ( 1 - ( sy ?? 1 ) ) * k;
			parts.push(
				`scale(${ Math.round( fx * 1000 ) / 1000 }, ${
					Math.round( fy * 1000 ) / 1000
				})`
			);
		}
		out.transform = parts.join( ' ' );
		if ( spec.blur ) {
			out.filter = `blur(${ part( spec.blur, r ) })`;
		}
		if ( spec.ls ) {
			out.letterSpacing = part( spec.ls, r );
		}
		if ( spec.clip && spec.clipTo ) {
			out.clipPath = between( spec.clip, spec.clipTo, k );
		}
	}
	if ( spec.origin && r !== 0 ) {
		out.transformOrigin = spec.origin;
	}
	return out;
}

/**
 * How a layer looks at scene position p (0…100).
 *
 * @param layer Layer.
 * @param p     Scene position (percent).
 */
export function layerState( layer: Layer, p: number ): LayerState {
	let t = 1;
	if ( layer.in && layer.in.dur > 0 ) {
		t = ( p - layer.in.at ) / layer.in.dur;
	} else if ( layer.in ) {
		t = p >= layer.in.at ? 1 : 0;
	}
	let effect = layer.in?.effect || 'none';
	if ( layer.out && p >= layer.out.at ) {
		const tOut =
			layer.out.dur > 0 ? ( p - layer.out.at ) / layer.out.dur : 1;
		t = Math.min( clamp( t, 0, 1 ), 1 - clamp( tOut, 0, 1 ) );
		effect = layer.out.effect || 'fade';
	}
	t = clamp( t, 0, 1 );
	const state = effectAt( effect, t );
	const lift = layer.parallax ? -layer.parallax * ( p / 100 - 0.5 ) : 0;
	if ( lift ) {
		state.transform = `translateY(${ Math.round( lift * 10 ) / 10 }px) ${
			state.transform
		}`.trim();
	}
	return {
		...state,
		opacity: Math.round( state.opacity * 1000 ) / 1000,
		gone: t <= 0,
	};
}

/**
 * Index of the background shown at scene position p.
 *
 * @param backgrounds Backgrounds (sorted by start).
 * @param p           Scene position (percent).
 */
export function backgroundAt(
	backgrounds: SceneBackground[],
	p: number
): number {
	let index = 0;
	backgrounds.forEach( ( bg, i ) => {
		if ( bg.start <= p + 1e-6 ) {
			index = i;
		}
	} );
	return index;
}

/**
 * Repairs any stored value into a valid scene (the server does the same on save).
 *
 * @param raw Stored value.
 */
export function normalize( raw: any ): Scene {
	const base = newScene();
	if ( ! raw || typeof raw !== 'object' ) {
		return base;
	}
	const num = ( v: any, d: number, min: number, max: number ) =>
		Number.isFinite( Number( v ) ) ? clamp( Number( v ), min, max ) : d;
	const motion = ( m: any ): Motion | null =>
		m && typeof m === 'object'
			? {
					effect: EFFECTS.some( ( [ e ] ) => e === m.effect )
						? m.effect
						: 'fade',
					at: num( m.at, 0, 0, 100 ),
					dur: num( m.dur, 15, 0, 100 ),
			  }
			: null;
	const box = ( b: any, d: Box ): Box => ( {
		x: num( b?.x, d.x, -50, 150 ),
		y: num( b?.y, d.y, -50, 150 ),
		w: num( b?.w, d.w, 1, 200 ),
		size: num( b?.size, d.size, 6, 400 ),
		...( b?.hidden ? { hidden: true } : {} ),
	} );
	const layers: Layer[] = Array.isArray( raw.layers )
		? raw.layers
				.filter( ( l: any ) => l && typeof l === 'object' )
				.slice( 0, 60 )
				.map( ( l: any ) => {
					const type: LayerType = [
						'heading',
						'text',
						'image',
						'button',
						'video',
					].includes( l.type )
						? l.type
						: 'text';
					const d = newLayer( type );
					const sp: Partial< Box > = {};
					if ( l.sp && typeof l.sp === 'object' ) {
						for ( const key of [
							'x',
							'y',
							'w',
							'size',
						] as const ) {
							if ( Number.isFinite( Number( l.sp[ key ] ) ) ) {
								sp[ key ] = Number( l.sp[ key ] );
							}
						}
						if ( l.sp.hidden ) {
							sp.hidden = true;
						}
					}
					return {
						...d,
						...l,
						id: typeof l.id === 'string' && l.id ? l.id : newId(),
						type,
						pc: box( l.pc, d.pc ),
						sp: Object.keys( sp ).length ? sp : undefined,
						in: l.in === null ? null : motion( l.in ) ?? d.in,
						out: motion( l.out ),
					};
				} )
		: base.layers;
	const isSlider = raw.kind === 'slider';
	const slides: Slide[] | undefined = isSlider
		? ( Array.isArray( raw.slides ) ? raw.slides : [] )
				.filter( ( sl: any ) => sl && typeof sl === 'object' )
				.slice( 0, 30 )
				.map( ( sl: any ) => ( {
					id: typeof sl.id === 'string' && sl.id ? sl.id : newId(),
					bg:
						sl.bg && typeof sl.bg === 'object'
							? { ...sl.bg, start: 0 }
							: undefined,
					layers: normalize( { layers: sl.layers || [] } ).layers,
				} ) )
		: undefined;
	const slider: SliderSettings | undefined = isSlider
		? {
				...SLIDER_DEFAULTS,
				...( raw.slider && typeof raw.slider === 'object'
					? raw.slider
					: {} ),
				speed: num( raw.slider?.speed, 800, 0, 3000 ),
				interval: num( raw.slider?.interval, 6000, 1500, 30000 ),
		  }
		: undefined;
	return {
		v: 1,
		...( isSlider
			? {
					kind: 'slider' as const,
					slides: slides?.length ? slides : [ newSlide( 1 ) ],
					slider,
			  }
			: {} ),
		length: num( raw.length, 300, 100, 2000 ),
		lengthMobile: num( raw.lengthMobile, 0, 0, 2000 ),
		stageHeight:
			typeof raw.stageHeight === 'string' &&
			/^\d+(\.\d+)?(px|vh|svh|dvh|lvh|rem|%)$/.test( raw.stageHeight )
				? raw.stageHeight
				: '100svh',
		backgrounds: Array.isArray( raw.backgrounds )
			? raw.backgrounds
					.filter( ( b: any ) => b && typeof b === 'object' )
					.slice( 0, 12 )
					.map( ( b: any ) => ( {
						...b,
						start: num( b.start, 0, 0, 100 ),
					} ) )
					.sort(
						( a: SceneBackground, b: SceneBackground ) =>
							a.start - b.start
					)
			: base.backgrounds,
		bgTransition:
			typeof raw.bgTransition === 'string' ? raw.bgTransition : 'fade',
		bgDuration: num( raw.bgDuration, 800, 0, 3000 ),
		layers,
	};
}
