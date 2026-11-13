/**
 * Shows a block's hover look in the editor canvas without the mouse (design S1 / E4,
 * "通常｜ホバー").
 *
 * CSS cannot force `:hover`, so the canvas gets a mirrored copy of every rule that uses
 * `:hover`, with `:hover` replaced by the class `.is-neco-hover`. Adding that class to a block
 * (and its links / buttons) then shows exactly the hover styles visitors will see, including
 * theme styles and WP-NECO hover effects.
 *
 * The mirror is rebuilt when the canvas stylesheets change; cross-origin sheets that cannot
 * be read are skipped.
 */

export const HOVER_CLASS = 'is-neco-hover';
const MIRROR_ID = 'neco-hover-mirror';

function mirrorRules( rules: CSSRuleList, out: string[] ): void {
	for ( const rule of Array.from( rules ) ) {
		// CSS rules belong to the canvas realm; parent-window instanceof checks fail.
		const styleRule = rule as CSSStyleRule;
		if ( typeof styleRule.selectorText === 'string' ) {
			if ( styleRule.selectorText.includes( ':hover' ) ) {
				out.push(
					styleRule.cssText.replace(
						styleRule.selectorText,
						styleRule.selectorText.replace(
							/:hover\b/g,
							`.${ HOVER_CLASS }`
						)
					)
				);
			}
			continue;
		}
		const group = rule as CSSGroupingRule;
		if ( group.cssRules ) {
			const inner: string[] = [];
			mirrorRules( group.cssRules, inner );
			if ( inner.length ) {
				// Retain media/supports/layer/scope conditions and cascade layers.
				const header = rule.cssText.slice(
					0,
					rule.cssText.indexOf( '{' )
				);
				out.push( `${ header }{ ${ inner.join( '\n' ) } }` );
			}
		}
	}
}

/**
 * Build (or rebuild) the mirrored hover rules in a document.
 *
 * @param doc Canvas document.
 */
export function ensureHoverMirror( doc: Document ): void {
	const existing = doc.getElementById( MIRROR_ID ) as HTMLStyleElement | null;
	const out: string[] = [];
	for ( const sheet of [
		...Array.from( doc.styleSheets ),
		...doc.adoptedStyleSheets,
	] ) {
		if ( sheet.ownerNode === existing || sheet.disabled ) {
			continue;
		}
		try {
			const inner: string[] = [];
			mirrorRules( sheet.cssRules, inner );
			const media = sheet.media.mediaText;
			out.push(
				media
					? `@media ${ media } { ${ inner.join( '\n' ) } }`
					: inner.join( '\n' )
			);
		} catch {
			// Cross-origin stylesheets cannot be inspected.
		}
	}
	const style = existing || doc.createElement( 'style' );
	style.id = MIRROR_ID;
	const text = out.join( '\n' );
	// Inspect current rules rather than sheet count: CSSOM and text updates keep that count.
	if ( style.textContent !== text ) {
		style.textContent = text;
	}
	if ( ! existing ) {
		( doc.head || doc.documentElement ).appendChild( style );
	}
}

/**
 * Turn the forced hover look on or off for an element and its links and buttons.
 *
 * @param element Block element in the canvas.
 * @param on      Show the hover look.
 */
export function forceHover( element: HTMLElement | null, on: boolean ): void {
	if ( ! element ) {
		return;
	}
	if ( on ) {
		ensureHoverMirror( element.ownerDocument );
	}
	const targets = [
		element,
		...Array.from(
			element.querySelectorAll< HTMLElement >(
				'a, button, .wp-element-button, .wp-block-button__link, img, svg'
			)
		),
	];
	for ( const target of targets ) {
		target.classList.toggle( HOVER_CLASS, on );
	}
}

/**
 * Remove the forced hover look from everything in a document.
 *
 * @param doc Canvas document.
 */
export function clearForcedHover( doc: Document ): void {
	doc.querySelectorAll( `.${ HOVER_CLASS }` ).forEach( ( node ) =>
		node.classList.remove( HOVER_CLASS )
	);
}
