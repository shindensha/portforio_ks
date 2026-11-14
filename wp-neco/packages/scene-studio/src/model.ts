/**
 * シーンスタジオ — the scene data and how a layer looks at a scroll position.
 *
 * Shared by the studio (preview), the block editor preview and the public page runtime, so
 * all three show the same thing. Pure functions only (no WordPress imports).
 *
 * Coordinates are percent of the stage (x, y = top-left corner, w = width). Text sizes are
 * pixels at a reference stage width (PC 1440px, phone 390px) and scale with the stage.
 */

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

export interface Scene {
	v: 1;
	length: number;
	lengthMobile: number;
	stageHeight: string;
	backgrounds: SceneBackground[];
	bgTransition: string;
	bgDuration: number;
	layers: Layer[];
}

export const REFERENCE: Record< Device, number > = { pc: 1440, sp: 390 };
/** Phone text size when none is set: this share of the PC size, at the phone width. */
export const PHONE_TEXT_SCALE = 0.6;

export const EFFECTS: Array< [ string, string ] > = [
	[ 'none', 'なし（すぐ表示）' ],
	[ 'fade', 'フェード' ],
	[ 'fade-up', '下から' ],
	[ 'fade-down', '上から' ],
	[ 'slide-left', '右から' ],
	[ 'slide-right', '左から' ],
	[ 'zoom-in', '拡大しながら' ],
	[ 'zoom-out', '縮小しながら' ],
	[ 'blur', 'ぼかしから' ],
	[ 'rotate', '回転しながら' ],
	[ 'flip', '裏返して' ],
	[ 'spacing', '字間を詰めながら' ],
	[ 'wipe-up', '下から現れる（切り抜き）' ],
	[ 'wipe-right', '左から現れる（切り抜き）' ],
];

export const LOOPS: Array< [ string, string ] > = [
	[ 'none', 'なし' ],
	[ 'float', 'ふわふわ' ],
	[ 'pulse', '鼓動' ],
	[ 'sway', 'ゆらゆら' ],
];

const clamp = ( v: number, min: number, max: number ) =>
	Math.min( max, Math.max( min, v ) );

const ease = ( t: number ) => 1 - Math.pow( 1 - t, 3 );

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
	/** Fully hidden (before it comes in / after it left). */
	gone: boolean;
}

/**
 * Look of an entrance at t (0 = not shown yet, 1 = shown).
 *
 * @param effect Effect name.
 * @param t      Progress of the entrance (0…1).
 */
export function effectAt(
	effect: string,
	t: number
): Omit< LayerState, 'gone' > {
	const k = ease( clamp( t, 0, 1 ) );
	const r = 1 - k;
	const out = {
		opacity: 1,
		transform: '',
		filter: '',
		clipPath: '',
		letterSpacing: '',
	};
	switch ( effect ) {
		case 'none':
			out.opacity = t > 0 ? 1 : 0;
			break;
		case 'fade':
			out.opacity = k;
			break;
		case 'fade-up':
			out.opacity = k;
			out.transform = `translateY(${ r * 40 }px)`;
			break;
		case 'fade-down':
			out.opacity = k;
			out.transform = `translateY(${ -r * 40 }px)`;
			break;
		case 'slide-left':
			out.opacity = k;
			out.transform = `translateX(${ r * 80 }px)`;
			break;
		case 'slide-right':
			out.opacity = k;
			out.transform = `translateX(${ -r * 80 }px)`;
			break;
		case 'zoom-in':
			out.opacity = k;
			out.transform = `scale(${ 0.6 + 0.4 * k })`;
			break;
		case 'zoom-out':
			out.opacity = k;
			out.transform = `scale(${ 1.4 - 0.4 * k })`;
			break;
		case 'blur':
			out.opacity = k;
			out.filter = `blur(${ r * 16 }px)`;
			break;
		case 'rotate':
			out.opacity = k;
			out.transform = `rotate(${ -r * 20 }deg) scale(${ 0.8 + 0.2 * k })`;
			break;
		case 'flip':
			out.opacity = k;
			out.transform = `perspective(800px) rotateX(${ r * 90 }deg)`;
			break;
		case 'spacing':
			out.opacity = k;
			out.letterSpacing = `${ r * 0.6 }em`;
			break;
		case 'wipe-up':
			out.clipPath = `inset(${ r * 100 }% 0 0 0)`;
			break;
		case 'wipe-right':
			out.clipPath = `inset(0 ${ r * 100 }% 0 0)`;
			break;
		default:
			out.opacity = k;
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
	return {
		v: 1,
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
