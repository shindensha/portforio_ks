/**
 * Instant preview CSS (design S2 / C2): the values of the draft written as CSS, sent to the
 * previewed page before the draft is saved. Fields without a CSS mapping are shown after the
 * draft is saved and the page reloads.
 */
import type { Field } from './types';

/**
 * `var:preset|color|accent-1` → `var(--wp--preset--color--accent-1)`.
 *
 * @param value Stored value.
 */
export function cssValue( value: unknown ): string {
	const text = String( value ?? '' );
	const match = /^var:(preset|custom)\|(.+)$/.exec( text );
	if ( ! match ) {
		return text;
	}
	const parts = match[ 2 ]
		.split( '|' )
		.map( ( part ) => part.replace( /([0-9])([a-z])/g, '$1-$2' ) );
	return `var(--wp--${ match[ 1 ] }--${ parts.join( '--' ) })`;
}

export function hasInstantCss( field: Field ): boolean {
	return Boolean( field.studio.css );
}

/**
 * CSS for the changed fields.
 *
 * @param fields  All fields.
 * @param changes Draft values by field id.
 */
export function instantCss(
	fields: Field[],
	changes: Record< string, unknown >
): string {
	const vars: string[] = [];
	const rules: string[] = [];
	for ( const field of fields ) {
		if ( ! ( field.id in changes ) || ! field.studio.css ) {
			continue;
		}
		const value = cssValue( changes[ field.id ] );
		if ( ! value || /[{}<;]/.test( value ) ) {
			continue;
		}
		const css = field.studio.css;
		if ( css.var ) {
			vars.push( `${ css.var }: ${ value };` );
		}
		if ( css.selector && css.property ) {
			rules.push(
				`${ css.selector } { ${ css.property }: ${ value } !important; }`
			);
		}
	}
	return [
		vars.length ? `:root:root { ${ vars.join( ' ' ) } }` : '',
		...rules,
	]
		.filter( Boolean )
		.join( '\n' );
}
