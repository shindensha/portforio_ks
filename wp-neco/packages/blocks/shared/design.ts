/**
 * Shared design values for the cover-type blocks (shaped cover, split, image + text box,
 * pinned): edge shapes, background fills and colours. Pure functions used by save() and the
 * editor, so the saved markup and the canvas are identical. No runtime script is needed.
 */

import { EDGE_SHAPES } from './edge-shapes.ts';

export type ShapeType =
	| 'none'
	| 'wave'
	| 'waves'
	| 'mountain'
	| 'diagonal'
	| 'curve'
	| 'curve-asymmetric'
	| 'triangle-asymmetric'
	| 'arrow'
	| 'split'
	| 'book'
	| 'swoosh'
	| 'swoosh-layers'
	| 'shooting-star'
	| 'paws'
	| 'puzzle';

export const SHAPES: Array< { value: ShapeType; label: string } > = [
	{ value: 'none', label: 'なし（四角）' },
	{ value: 'wave', label: '波型' },
	{ value: 'waves', label: '連続波' },
	{ value: 'mountain', label: '山型・三角' },
	{ value: 'diagonal', label: '斜め直線' },
	{ value: 'curve', label: '曲線' },
	{ value: 'curve-asymmetric', label: '非対称の曲線' },
	{ value: 'triangle-asymmetric', label: '非対称の三角' },
	{ value: 'arrow', label: '矢印' },
	{ value: 'split', label: 'スプリット' },
	{ value: 'book', label: 'ブック' },
	// Shapes drawn for WP-NECO (design/shapes, tools/gen-shapes.mjs).
	...EDGE_SHAPES.map( ( e ) => ( {
		value: e.name as ShapeType,
		label: e.label,
	} ) ),
];

export interface Shape {
	type: ShapeType;
	/** Height at the 1440px reference width. */
	height: number;
	/** Phone height; 0 = 70% of height. */
	mobileHeight: number;
	/** Horizontal stretch, 100–300%. */
	width: number;
	flip: boolean;
	invert: boolean;
}

export const NO_SHAPE: Shape = {
	type: 'none',
	height: 72,
	mobileHeight: 0,
	width: 100,
	flip: false,
	invert: false,
};

export function num(
	value: unknown,
	fallback: number,
	min: number,
	max: number
): number {
	const n =
		typeof value === 'number' && Number.isFinite( value )
			? value
			: fallback;
	return Math.max( min, Math.min( max, n ) );
}

export function shape( raw: unknown ): Shape {
	const x = ( raw && typeof raw === 'object' ? raw : {} ) as Record<
		string,
		unknown
	>;
	const type = SHAPES.some( ( s ) => s.value === x.type )
		? ( x.type as ShapeType )
		: 'none';
	return {
		type,
		height: num( x.height, 72, 0, 500 ),
		mobileHeight: num( x.mobileHeight, 0, 0, 500 ),
		width: num( x.width, 100, 100, 300 ),
		flip: x.flip === true,
		invert: x.invert === true,
	};
}

/**
 * Edge profile, 0 (edge) … 1 (inside), for t in 0…1 across the width.
 * @param type
 * @param t
 */
export function boundary( type: ShapeType, t: number ): number {
	switch ( type ) {
		case 'wave':
			return 0.5 + 0.46 * Math.sin( 2 * Math.PI * t );
		case 'waves':
			return 0.5 + 0.46 * Math.sin( 6 * Math.PI * t );
		case 'mountain':
			return 0.08 + 0.84 * Math.abs( 2 * t - 1 );
		case 'diagonal':
			return 0.08 + 0.84 * t;
		case 'curve':
			return 0.08 + 0.84 * ( 2 * t - 1 ) ** 2;
		case 'curve-asymmetric':
			return 0.08 + 0.84 * t * t;
		case 'triangle-asymmetric':
			return 0.08 + 0.84 * ( t < 0.3 ? 1 - t / 0.3 : ( t - 0.3 ) / 0.7 );
		case 'arrow':
			return 0.08 + 0.84 * ( t < 0.5 ? t * 2 : ( 1 - t ) * 2 );
		case 'split':
			return t < 0.5 ? 0.15 + 1.4 * t : 0.15 + 1.4 * ( t - 0.5 );
		case 'book':
			return 0.12 + 0.8 * Math.sqrt( Math.abs( 2 * t - 1 ) );
		default:
			return 0;
	}
}

/**
 * CSS mask image (SVG data URI) that keeps the inside of the block for one edge.
 * @param s
 * @param position
 */
export function maskImage( s: Shape, position: 'top' | 'bottom' ): string {
	if ( s.type === 'none' || s.height === 0 ) {
		return 'linear-gradient(#000,#000)';
	}
	const drawn = EDGE_SHAPES.find( ( e ) => e.name === s.type );
	if ( drawn ) {
		// A drawn shape is made for a bottom edge (filled = stays): turned upside down for a top
		// edge, mirrored with "flip", stretched from the middle with "width". "invert" does not apply.
		const k = s.width / 100;
		const t = [
			position === 'top' ? 'translate(0 100) scale(1 -1)' : '',
			s.flip ? 'translate(1440 0) scale(-1 1)' : '',
			k !== 1 ? `translate(${ 720 * ( 1 - k ) } 0) scale(${ k } 1)` : '',
		]
			.filter( Boolean )
			.join( ' ' );
		const body = drawn.paths
			.map(
				( p ) =>
					`<path d="${ p.d }"${
						p.opacity !== undefined
							? ` fill-opacity="${ p.opacity }"`
							: ''
					}${ p.rule === 'evenodd' ? ' fill-rule="evenodd"' : '' }/>`
			)
			.join( '' );
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 100" preserveAspectRatio="none">${
			t ? `<g transform="${ t }">${ body }</g>` : body
		}</svg>`;
		return `url("data:image/svg+xml,${ encodeURIComponent( svg ) }")`;
	}
	const scale = s.width / 100;
	const points: string[] = [];
	for ( let i = 0; i <= 80; i++ ) {
		let t = ( i / 80 - 0.5 ) / scale + 0.5;
		if ( s.flip ) {
			t = 1 - t;
		}
		let y = Math.max( 0, Math.min( 1, boundary( s.type, t ) ) );
		if ( s.invert ) {
			y = 1 - y;
		}
		// Same curve for both edges: a bottom edge keeps the part above it, a top edge the part
		// below, so two equal shapes interlock exactly.
		const yy = y;
		points.push(
			`${ i === 0 ? 'M' : 'L' }${ ( i * 12.5 ).toFixed( 1 ) },${ (
				yy * 100
			).toFixed( 2 ) }`
		);
	}
	const close = position === 'top' ? 'L1000,100 L0,100Z' : 'L1000,0 L0,0Z';
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 100" preserveAspectRatio="none"><path d="${ points.join(
		' '
	) } ${ close }"/></svg>`;
	return `url("data:image/svg+xml,${ encodeURIComponent( svg ) }")`;
}

/**
 * CSS variables for both edges. Heights scale with the viewport (reference width 1440px).
 * @param top
 * @param bottom
 */
export function shapeVars(
	top: Shape,
	bottom: Shape
): Record< string, string > {
	const out: Record< string, string > = {};
	for ( const [ position, s ] of [
		[ 'top', top ],
		[ 'bottom', bottom ],
	] as const ) {
		if ( s.type === 'none' || s.height === 0 ) {
			continue;
		}
		const max = Math.max( s.height, Math.min( s.height * 2.5, 500 ) );
		out[ `--neco-${ position }-h` ] = `clamp(${ ( s.height * 0.7 ).toFixed(
			1
		) }px, ${ ( ( s.height / 1440 ) * 100 ).toFixed( 4 ) }vw, ${ max }px)`;
		out[ `--neco-${ position }-hm` ] = `${
			s.mobileHeight || Math.round( s.height * 0.7 )
		}px`;
		out[ `--neco-${ position }-mask` ] = maskImage( s, position );
	}
	return out;
}

export function shapeClasses( top: Shape, bottom: Shape ): string[] {
	return [
		top.type !== 'none' && top.height > 0
			? `has-top-shape is-top-${ top.type }`
			: '',
		bottom.type !== 'none' && bottom.height > 0
			? `has-bottom-shape is-bottom-${ bottom.type }`
			: '',
	].filter( Boolean );
}

/* ------------------------------------------------------------------ Colours and fills */

/**
 * Accepts a theme palette reference or a CSS colour without functions that load anything.
 * @param value
 */
export function color( value: unknown ): string {
	if ( typeof value !== 'string' ) {
		return '';
	}
	if ( /^var:preset\|color\|[a-z0-9-]{1,64}$/.test( value ) ) {
		return value;
	}
	return /^(#[\da-f]{3,8}|(?:rgb|hsl)a?\([\d\s.,%+/-]+\))$/i.test( value )
		? value
		: '';
}

export function colorCss( value: unknown, fallback = '' ): string {
	const c = color( value );
	if ( ! c ) {
		return fallback;
	}
	const preset = /^var:preset\|color\|(.+)$/.exec( c );
	return preset ? `var(--wp--preset--color--${ preset[ 1 ] })` : c;
}

export type FillMode = 'solid' | 'gradient' | 'pattern';

export interface Fill {
	mode: FillMode;
	color: string;
	color2: string;
	gradient: 'linear' | 'radial';
	angle: number;
	/** Two-tone split position (pattern "split"). */
	split: number;
	pattern: 'split' | 'stripes' | 'checker';
	size: number;
}

export function fill( raw: unknown, defaults: Partial< Fill > = {} ): Fill {
	const x = ( raw && typeof raw === 'object' ? raw : {} ) as Record<
		string,
		unknown
	>;
	const pick = < T >( value: unknown, list: readonly T[], fallback: T ): T =>
		list.includes( value as T ) ? ( value as T ) : fallback;
	return {
		mode: pick(
			x.mode,
			[ 'solid', 'gradient', 'pattern' ] as const,
			defaults.mode ?? 'solid'
		),
		color: color( x.color ) || defaults.color || '',
		color2: color( x.color2 ) || defaults.color2 || '',
		gradient: pick( x.gradient, [ 'linear', 'radial' ] as const, 'linear' ),
		angle: num( x.angle, 135, 0, 360 ),
		split: num( x.split, 50, 0, 100 ),
		pattern: pick(
			x.pattern,
			[ 'split', 'stripes', 'checker' ] as const,
			'split'
		),
		size: num( x.size, 32, 8, 200 ),
	};
}

/**
 * CSS background value, or '' when no colour is set.
 * @param f
 */
export function fillCss( f: Fill ): string {
	const a = colorCss( f.color );
	if ( ! a ) {
		return '';
	}
	const b = colorCss( f.color2, a );
	if ( f.mode === 'gradient' ) {
		return f.gradient === 'radial'
			? `radial-gradient(ellipse at center, ${ a }, ${ b })`
			: `linear-gradient(${ f.angle }deg, ${ a }, ${ b })`;
	}
	if ( f.mode === 'pattern' ) {
		if ( f.pattern === 'stripes' ) {
			return `repeating-linear-gradient(${ f.angle }deg, ${ a } 0 ${
				f.size
			}px, ${ b } ${ f.size }px ${ f.size * 2 }px)`;
		}
		if ( f.pattern === 'checker' ) {
			return `conic-gradient(from 90deg, ${ a } 25%, ${ b } 0 50%, ${ a } 0 75%, ${ b } 0) 0 0 / ${ f.size }px ${ f.size }px`;
		}
		return `linear-gradient(${ f.angle }deg, ${ a } ${ f.split }%, ${ b } ${ f.split }%)`;
	}
	return a;
}

/** Media from the library: only http(s) and site-relative URLs are kept. */
export interface Media {
	id: number;
	url: string;
	alt: string;
}

export function media( raw: unknown ): Media {
	const x = ( raw && typeof raw === 'object' ? raw : {} ) as Record<
		string,
		unknown
	>;
	const url =
		typeof x.url === 'string' &&
		/^(https?:\/\/|\/)[^\s"'<>]*$/i.test( x.url )
			? x.url
			: '';
	return {
		id: typeof x.id === 'number' && x.id > 0 ? Math.floor( x.id ) : 0,
		url,
		alt: typeof x.alt === 'string' ? x.alt.slice( 0, 500 ) : '',
	};
}

/**
 * Spacing to the previous block, per device (null = theme default / automatic joining).
 * @param raw
 */
export function spacingVars( raw: unknown ): Record< string, string > {
	const x = ( raw && typeof raw === 'object' ? raw : {} ) as Record<
		string,
		unknown
	>;
	const out: Record< string, string > = {};
	if ( typeof x.desktop === 'number' && Number.isFinite( x.desktop ) ) {
		out[ '--neco-space-d' ] = `${ num( x.desktop, 0, -500, 500 ) }px`;
	}
	if ( typeof x.mobile === 'number' && Number.isFinite( x.mobile ) ) {
		out[ '--neco-space-m' ] = `${ num( x.mobile, 0, -500, 500 ) }px`;
	}
	return out;
}

/**
 * CSS position for a focal point {x, y} (0–1).
 * @param raw
 */
export function focal( raw: unknown ): string {
	const x = ( raw && typeof raw === 'object' ? raw : {} ) as Record<
		string,
		unknown
	>;
	const fx = num( x.x, 0.5, 0, 1 );
	const fy = num( x.y, 0.5, 0, 1 );
	return `${ Math.round( fx * 100 ) }% ${ Math.round( fy * 100 ) }%`;
}
