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
		if ( rule instanceof CSSStyleRule ) {
			if ( rule.selectorText.includes( ':hover' ) ) {
				const selector = rule.selectorText.replace(
					/:hover\b/g,
					`.${ HOVER_CLASS }`
				);
				out.push( `${ selector } { ${ rule.style.cssText } }` );
			}
		} else if ( rule instanceof CSSMediaRule ) {
			const inner: string[] = [];
			mirrorRules( rule.cssRules, inner );
			if ( inner.length ) {
				out.push(
					`@media ${ rule.conditionText } { ${ inner.join( '\n' ) } }`
				);
			}
		} else if (
			typeof CSSSupportsRule !== 'undefined' &&
			rule instanceof CSSSupportsRule
		) {
			const inner: string[] = [];
			mirrorRules( rule.cssRules, inner );
			if ( inner.length ) {
				out.push(
					`@supports ${ rule.conditionText } { ${ inner.join(
						'\n'
					) } }`
				);
			}
		} else if ( ( rule as any ).cssRules ) {
			// @layer and other grouping rules: mirror their content without the wrapper.
			mirrorRules( ( rule as any ).cssRules, out );
		}
	}
}

/**
 * Build (or rebuild) the mirrored hover rules in a document.
 *
 * @param doc Canvas document.
 */
export function ensureHoverMirror( doc: Document ): void {
	const sheets = Array.from( doc.styleSheets );
	const key = String( sheets.length );
	const existing = doc.getElementById( MIRROR_ID ) as HTMLStyleElement | null;
	if ( existing && existing.dataset.key === key ) {
		return;
	}
	const out: string[] = [];
	for ( const sheet of sheets ) {
		if ( sheet.ownerNode === existing ) {
			continue;
		}
		let rules: CSSRuleList | null = null;
		try {
			rules = sheet.cssRules;
		} catch {
			continue; // Cross-origin stylesheet.
		}
		if ( rules ) {
			mirrorRules( rules, out );
		}
	}
	const style = existing || doc.createElement( 'style' );
	style.id = MIRROR_ID;
	style.dataset.key = key;
	style.textContent = out.join( '\n' );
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
