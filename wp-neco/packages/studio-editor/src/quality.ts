/**
 * Quality checks before publishing (design §7.1.10): text contrast (WCAG 2.2 AA), missing
 * alternative text, skipped heading levels, phone-width overflow candidates, heavy effects and
 * fonts that are installed but not used. Pure helpers here; the panel collects the data.
 */

export interface Issue {
	kind: 'contrast' | 'alt' | 'heading' | 'overflow' | 'effects' | 'fonts';
	level: 'error' | 'warning' | 'info';
	message: string;
	clientId?: string;
}

/**
 * Parse a CSS colour (rgb/rgba as returned by getComputedStyle).
 *
 * @param value CSS colour.
 */
export function parseColor(
	value: string
): [ number, number, number, number ] | null {
	const m = value.match(
		/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/
	);
	if ( ! m ) {
		return null;
	}
	let alpha = m[ 4 ] === undefined ? 1 : parseFloat( m[ 4 ] );
	if ( m[ 4 ]?.endsWith( '%' ) ) {
		alpha /= 100;
	}
	return [ Number( m[ 1 ] ), Number( m[ 2 ] ), Number( m[ 3 ] ), alpha ];
}

function luminance( [ r, g, b ]: number[] ): number {
	const c = [ r, g, b ].map( ( v ) => {
		const s = v / 255;
		return s <= 0.03928
			? s / 12.92
			: Math.pow( ( s + 0.055 ) / 1.055, 2.4 );
	} );
	return 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];
}

/**
 * Contrast ratio of two opaque colours.
 *
 * @param a Colour A.
 * @param b Colour B.
 */
export function contrast( a: number[], b: number[] ): number {
	const la = luminance( a );
	const lb = luminance( b );
	return ( Math.max( la, lb ) + 0.05 ) / ( Math.min( la, lb ) + 0.05 );
}

/**
 * Blend a translucent colour over an opaque one.
 *
 * @param top    RGBA.
 * @param bottom RGB.
 */
export function blend( top: number[], bottom: number[] ): number[] {
	const a = top[ 3 ] ?? 1;
	return [ 0, 1, 2 ].map( ( i ) => top[ i ] * a + bottom[ i ] * ( 1 - a ) );
}

/**
 * Background behind an element: walks up until an opaque colour; null when an image or
 * gradient is in the way (cannot be judged reliably).
 *
 * @param el Element.
 */
export function backgroundOf( el: Element ): number[] | null {
	const layers: number[][] = [];
	let node: Element | null = el;
	while ( node ) {
		const style = node.ownerDocument.defaultView!.getComputedStyle( node );
		if ( style.backgroundImage && style.backgroundImage !== 'none' ) {
			return null;
		}
		const color = parseColor( style.backgroundColor );
		if ( color && color[ 3 ] > 0 ) {
			layers.push( color );
			if ( color[ 3 ] >= 1 ) {
				break;
			}
		}
		node = node.parentElement;
	}
	let result = [ 255, 255, 255 ];
	for ( let i = layers.length - 1; i >= 0; i-- ) {
		result = blend( layers[ i ], result );
	}
	return result;
}

/**
 * Required ratio: 3:1 for large text (24px, or 18.66px bold), 4.5:1 otherwise.
 *
 * @param style Computed style.
 */
export function required( style: CSSStyleDeclaration ): number {
	const size = parseFloat( style.fontSize );
	const bold = Number( style.fontWeight ) >= 700;
	return size >= 24 || ( bold && size >= 18.66 ) ? 3 : 4.5;
}

/**
 * Skipped heading levels in reading order (h2 → h4 etc.).
 *
 * @param headings Headings with level and client id.
 */
export function headingSkips(
	headings: Array< { level: number; clientId: string; text: string } >
): Issue[] {
	const issues: Issue[] = [];
	let previous = 1;
	for ( const h of headings ) {
		if ( h.level > previous + 1 ) {
			issues.push( {
				kind: 'heading',
				level: 'warning',
				clientId: h.clientId,
				message: `見出しのレベルが飛んでいます（H${ previous } の次に H${
					h.level
				}）：「${ h.text.slice( 0, 30 ) }」`,
			} );
		}
		previous = h.level;
	}
	return issues;
}
