/**
 * Pure helpers of the 「SEO」 panel (shared with the tests).
 */
export interface PageSeo {
	title?: string;
	description?: string;
	noindex?: boolean;
	ogImage?: number;
}

/**
 * The page's SEO choices with empty values removed (same as PageMeta::sanitize_seo()).
 * @param raw
 */
export function cleanSeo( raw: unknown ): PageSeo {
	const r = ( raw && typeof raw === 'object' ? raw : {} ) as PageSeo;
	const out: PageSeo = {};
	const title = typeof r.title === 'string' ? r.title.trim() : '';
	if ( title ) {
		out.title = title.slice( 0, 200 );
	}
	const description =
		typeof r.description === 'string'
			? r.description.replace( /\s+/gu, ' ' ).trim()
			: '';
	if ( description ) {
		out.description = description.slice( 0, 400 );
	}
	if ( r.noindex ) {
		out.noindex = true;
	}
	const image = Number( r.ogImage ) || 0;
	if ( image > 0 ) {
		out.ogImage = Math.floor( image );
	}
	return out;
}

/**
 * How the description length reads: short / good / long (search results show about 120
 * full-width characters on PC and fewer on phones).
 * @param text
 * @param target
 */
export function lengthState(
	text: string,
	target = 120
): 'empty' | 'short' | 'good' | 'long' {
	const n = [ ...text ].length;
	if ( ! n ) {
		return 'empty';
	}
	if ( n < Math.round( target * 0.5 ) ) {
		return 'short';
	}
	return n > target ? 'long' : 'good';
}

/**
 * Text cut to about `limit` characters for the search preview.
 * @param text
 * @param limit
 */
export function snippet( text: string, limit: number ): string {
	const chars = [ ...text.replace( /\s+/gu, ' ' ).trim() ];
	return chars.length > limit
		? chars.slice( 0, limit ).join( '' ).trimEnd() + '…'
		: chars.join( '' );
}
