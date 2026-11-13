/**
 * Colour helpers for the brand kit (design S4 / C3): OKLCH ↔ sRGB, WCAG contrast, a palette
 * built from one main colour, and the main colour of a logo.
 */

export type Rgb = [ number, number, number ];
export type Oklch = [ number, number, number ];

export function hexToRgb( hex: string ): Rgb | null {
	const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec( hex.trim() );
	if ( ! match ) {
		return null;
	}
	let value = match[ 1 ];
	if ( value.length === 3 ) {
		value = value
			.split( '' )
			.map( ( c ) => c + c )
			.join( '' );
	}
	return [
		parseInt( value.slice( 0, 2 ), 16 ),
		parseInt( value.slice( 2, 4 ), 16 ),
		parseInt( value.slice( 4, 6 ), 16 ),
	];
}

export function rgbToHex( [ r, g, b ]: Rgb ): string {
	const part = ( v: number ) =>
		Math.round( Math.min( 255, Math.max( 0, v ) ) )
			.toString( 16 )
			.padStart( 2, '0' );
	return `#${ part( r ) }${ part( g ) }${ part( b ) }`;
}

const toLinear = ( c: number ) => {
	const v = c / 255;
	return v <= 0.04045 ? v / 12.92 : Math.pow( ( v + 0.055 ) / 1.055, 2.4 );
};
const fromLinear = ( v: number ) =>
	255 *
	( v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow( v, 1 / 2.4 ) - 0.055 );

export function rgbToOklch( [ r, g, b ]: Rgb ): Oklch {
	const lr = toLinear( r );
	const lg = toLinear( g );
	const lb = toLinear( b );
	const l = Math.cbrt(
		0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb
	);
	const m = Math.cbrt(
		0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb
	);
	const s = Math.cbrt(
		0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb
	);
	const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
	const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
	const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
	const C = Math.sqrt( A * A + B * B );
	const H = ( ( Math.atan2( B, A ) * 180 ) / Math.PI + 360 ) % 360;
	return [ L, C, H ];
}

export function oklchToRgb( [ L, C, H ]: Oklch ): Rgb {
	const h = ( H * Math.PI ) / 180;
	const A = C * Math.cos( h );
	const B = C * Math.sin( h );
	const l = Math.pow( L + 0.3963377774 * A + 0.2158037573 * B, 3 );
	const m = Math.pow( L - 0.1055613458 * A - 0.0638541728 * B, 3 );
	const s = Math.pow( L - 0.0894841775 * A - 1.291485548 * B, 3 );
	return [
		fromLinear( 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s ),
		fromLinear( -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s ),
		fromLinear( -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s ),
	];
}

/**
 * An OKLCH colour as hex, reducing the chroma until it fits in sRGB.
 *
 * @param lch     Colour.
 * @param lch."0"
 * @param lch."1"
 * @param lch."2"
 */
export function oklchHex( [ L, C, H ]: Oklch ): string {
	let chroma = C;
	for ( let i = 0; i < 30; i++ ) {
		const rgb = oklchToRgb( [ L, chroma, H ] );
		if ( rgb.every( ( v ) => v >= -0.5 && v <= 255.5 ) ) {
			return rgbToHex( rgb );
		}
		chroma *= 0.9;
	}
	return rgbToHex( oklchToRgb( [ L, 0, H ] ) );
}

export function luminance( hex: string ): number {
	const rgb = hexToRgb( hex ) || [ 0, 0, 0 ];
	const [ r, g, b ] = rgb.map( toLinear );
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast( a: string, b: string ): number {
	const la = luminance( a );
	const lb = luminance( b );
	return ( Math.max( la, lb ) + 0.05 ) / ( Math.min( la, lb ) + 0.05 );
}

/**
 * Darken (or lighten) `fg` until it reaches `ratio` against `bg`.
 *
 * @param fg    Colour to adjust.
 * @param bg    Background.
 * @param ratio Wanted contrast.
 */
export function ensureContrast( fg: string, bg: string, ratio = 4.5 ): string {
	const rgb = hexToRgb( fg );
	if ( ! rgb || contrast( fg, bg ) >= ratio ) {
		return fg;
	}
	const [ L, C, H ] = rgbToOklch( rgb );
	const darker = contrast( '#000000', bg ) >= contrast( '#ffffff', bg );
	for ( let i = 1; i <= 40; i++ ) {
		const next = oklchHex( [
			Math.min( 1, Math.max( 0, L + ( darker ? -0.02 : 0.02 ) * i ) ),
			C,
			H,
		] );
		if ( contrast( next, bg ) >= ratio ) {
			return next;
		}
	}
	return darker ? '#000000' : '#ffffff';
}

/**
 * Theme palette (WP-NECO slugs) built from one main colour.
 *
 * @param main Main colour (hex).
 */
export function paletteFrom( main: string ): Record< string, string > {
	const rgb = hexToRgb( main ) || [ 15, 107, 92 ];
	const [ , C, H ] = rgbToOklch( rgb );
	const tint = Math.min( C, 0.03 );
	const base = oklchHex( [ 0.99, tint * 0.25, H ] );
	const accent1 = ensureContrast( rgbToHex( rgb ), base, 4.5 );
	const accent2 = ensureContrast(
		oklchHex( [ 0.6, Math.max( 0.1, C ), ( H + 150 ) % 360 ] ),
		base,
		3
	);
	const [ L1 ] = rgbToOklch( hexToRgb( accent1 ) || rgb );
	return {
		base,
		'base-2': oklchHex( [ 0.965, tint * 0.6, H ] ),
		'base-3': oklchHex( [ 0.92, tint * 0.8, H ] ),
		contrast: oklchHex( [ 0.23, tint * 0.6, H ] ),
		'contrast-2': oklchHex( [ 0.43, tint * 0.6, H ] ),
		'contrast-3': ensureContrast(
			oklchHex( [ 0.6, tint * 0.6, H ] ),
			base,
			3
		),
		'accent-1': accent1,
		'accent-2': accent2,
		'accent-3': oklchHex( [ Math.max( 0.2, L1 - 0.18 ), C, H ] ),
		border: oklchHex( [ 0.87, tint * 0.6, H ] ),
	};
}

/**
 * The most colourful frequent colour of an image (for "ロゴから色を取る").
 *
 * @param url Image URL (same site).
 */
export function mainColorOf( url: string ): Promise< string | null > {
	return new Promise( ( resolve ) => {
		const image = new window.Image();
		image.crossOrigin = 'anonymous';
		image.onload = () => {
			try {
				const size = 48;
				const canvas = document.createElement( 'canvas' );
				canvas.width = size;
				canvas.height = size;
				const ctx = canvas.getContext( '2d' );
				if ( ! ctx ) {
					resolve( null );
					return;
				}
				ctx.drawImage( image, 0, 0, size, size );
				const data = ctx.getImageData( 0, 0, size, size ).data;
				const buckets = new Map<
					string,
					{ n: number; rgb: Rgb; c: number }
				>();
				for ( let i = 0; i < data.length; i += 4 ) {
					if ( data[ i + 3 ] < 200 ) {
						continue;
					}
					const rgb: Rgb = [
						data[ i ],
						data[ i + 1 ],
						data[ i + 2 ],
					];
					const [ L, C ] = rgbToOklch( rgb );
					if ( C < 0.04 || L > 0.95 || L < 0.15 ) {
						continue; // Greys, near white and near black say little about the brand.
					}
					const key = rgb
						.map( ( v ) => Math.floor( v / 16 ) )
						.join( ',' );
					const bucket = buckets.get( key ) || { n: 0, rgb, c: C };
					bucket.n++;
					buckets.set( key, bucket );
				}
				let best: { n: number; rgb: Rgb; c: number } | null = null;
				for ( const bucket of buckets.values() ) {
					if (
						! best ||
						bucket.n * ( 1 + bucket.c ) > best.n * ( 1 + best.c )
					) {
						best = bucket;
					}
				}
				resolve( best ? rgbToHex( best.rgb ) : null );
			} catch {
				resolve( null );
			}
		};
		image.onerror = () => resolve( null );
		image.src = url;
	} );
}
