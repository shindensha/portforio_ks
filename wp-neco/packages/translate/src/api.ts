/** REST helpers of the Translate module. */
import apiFetch from '@wordpress/api-fetch';

export interface Language {
	slug: string;
	name: string;
	locale: string;
}

export interface Prepared {
	post: {
		id: number;
		title: string;
		excerpt: string;
		content: string;
		lang: string;
		preview?: string;
		type?: string;
	};
	languages: Language[];
	translations: Record<
		string,
		{
			id: number;
			title: string;
			status: string;
			editUrl: string;
			preview?: string;
			content: string;
			updates: { changed: number[]; human: number[]; stale: boolean };
		}
	>;
	glossary: Array< {
		source: string;
		target: string;
		lang?: string;
		noTranslate?: boolean;
	} >;
}

export function prepare( postId: number ): Promise< Prepared > {
	return apiFetch( {
		path: `/neco/v1/translate/prepare/${ postId }`,
	} ) as Promise< Prepared >;
}

export function lookup(
	texts: string[],
	source: string,
	target: string
): Promise< Record< string, { text: string } > > {
	return (
		apiFetch( {
			path: '/neco/v1/translate/memory',
			method: 'POST',
			data: { texts, source, target },
		} ) as Promise< any >
	 ).then( ( response ) => response?.hits || {} );
}

export function saveDraft(
	postId: number,
	data: Record< string, unknown >
): Promise< any > {
	return apiFetch( {
		path: `/neco/v1/translate/drafts/${ postId }`,
		method: 'POST',
		data,
	} );
}

/**
 * Message of a REST error.
 * @param error
 */
export function message( error: any ): string {
	if ( error?.name === 'AbortError' ) {
		return '中止しました。';
	}
	return error?.message || String( error );
}
