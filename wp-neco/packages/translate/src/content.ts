/**
 * Translates post content block by block (design §7.5.4–7.5.6).
 *
 * The content is parsed with the blocks' own definitions (wp.blocks), translatable values are
 * replaced, and the post content is regenerated with wp.blocks.serialize, so static blocks keep
 * attributes and saved HTML in step. Core blocks: attributes sourced from the saved HTML (rich
 * text / text), alt text and captions. WP-NECO and other blocks: the declared attributes.
 * Undeclared non-core blocks are skipped and counted.
 */
import { hasText, restore, toSegment } from './segment';
import type { Term, TranslationEngine } from './engine';

interface Field {
	get: () => string;
	set: ( value: string ) => void;
	rich: boolean;
}

const SKIP_KEYS =
	/^(url|href|src|id|ids|mediaId|mediaUrl|link|linkTarget|rel|className|anchor|necoId|necoFx|necoCss|necoSize|style|lock|metadata)$/i;
const CORE_EXTRA_TEXT = [
	'alt',
	'caption',
	'title',
	'label',
	'placeholder',
	'citation',
];

const declarations = () => ( window as any ).necoTranslate?.translatable || {};

function blocksApi(): any {
	return ( window as any ).wp?.blocks;
}

/**
 * Walk an attribute path with [*] wildcards and collect setters.
 * @param root
 * @param path
 * @param rich
 */
function pathFields( root: any, path: string, rich: boolean ): Field[] {
	const steps = path
		.replace( /\[\*\]/g, '.*' )
		.split( '.' )
		.filter( Boolean );
	const out: Field[] = [];
	const walk = ( holder: any, index: number ) => {
		if ( holder === null || typeof holder !== 'object' ) {
			return;
		}
		const key = steps[ index ];
		const last = index === steps.length - 1;
		const keys = key === '*' ? Object.keys( holder ) : [ key ];
		for ( const k of keys ) {
			if ( last ) {
				const value = holder[ k ];
				// Plain strings, or rich text values (RichTextData) of newer WordPress versions.
				if (
					typeof value !== 'string' &&
					typeof value?.toHTMLString !== 'function'
				) {
					continue;
				}
				out.push( {
					get: () =>
						String(
							holder[ k ]?.toHTMLString?.() ?? holder[ k ] ?? ''
						),
					set: ( v ) => {
						holder[ k ] = v;
					},
					rich,
				} );
			} else {
				walk( holder[ k ], index + 1 );
			}
		}
	};
	walk( root, 0 );
	return out;
}

/**
 * Fields of query-sourced attributes (core/table body, core/gallery images…), following their schema.
 * @param value
 * @param schema
 */
function queryFields( value: any, schema: any ): Field[] {
	const out: Field[] = [];
	if ( ! Array.isArray( value ) || ! schema ) {
		return out;
	}
	for ( const item of value ) {
		for ( const [ key, def ] of Object.entries< any >( schema ) ) {
			if ( def.source === 'query' ) {
				out.push( ...queryFields( item?.[ key ], def.query ) );
			} else if (
				[ 'html', 'rich-text', 'text' ].includes( def.source ) ||
				CORE_EXTRA_TEXT.includes( key )
			) {
				out.push( ...pathFields( item, key, def.source !== 'text' ) );
			}
		}
	}
	return out;
}

/**
 * Translatable fields of one block (not including inner blocks). Null when the block is skipped.
 * @param block
 */
export function fieldsOf( block: any ): Field[] | null {
	const declared = declarations()[ block.name ];
	if ( declared ) {
		const out: Field[] = [];
		for ( const [ path, type ] of Object.entries< string >(
			declared.attributes || {}
		) ) {
			out.push(
				...pathFields( block.attributes, path, type === 'rich' )
			);
		}
		return out;
	}
	if ( ! block.name?.startsWith( 'core/' ) ) {
		return null;
	}
	const type = blocksApi()?.getBlockType( block.name );
	const out: Field[] = [];
	for ( const [ key, def ] of Object.entries< any >(
		type?.attributes || {}
	) ) {
		if ( SKIP_KEYS.test( key ) ) {
			continue;
		}
		if ( def.source === 'query' ) {
			out.push( ...queryFields( block.attributes[ key ], def.query ) );
		} else if (
			[ 'html', 'rich-text', 'text' ].includes( def.source ) ||
			( def.role === 'content' && def.type === 'string' ) ||
			CORE_EXTRA_TEXT.includes( key )
		) {
			out.push(
				...pathFields(
					block.attributes,
					key,
					def.source !== 'text' && key !== 'alt'
				)
			);
		}
	}
	return out;
}

export interface Progress {
	( done: number, total: number ): void;
}

export interface Result {
	content: string;
	title: string;
	excerpt: string;
	segments: Array< { source: string; target: string } >;
	skipped: string[];
}

/**
 * Translate a list of strings: memory hits first, then the engine. Rich strings keep inline
 * markup through placeholders, with a text-node fallback.
 * @param items
 * @param options
 * @param options.engine
 * @param options.source
 * @param options.target
 * @param options.glossary
 * @param options.memory
 * @param options.signal
 * @param options.progress
 * @param options.hash
 */
async function translateAll(
	items: Array< { text: string; rich: boolean } >,
	options: {
		engine: TranslationEngine;
		source: string;
		target: string;
		glossary: Term[];
		memory: Record< string, { text: string } >;
		signal: AbortSignal;
		progress: Progress;
		hash: ( text: string ) => string;
	}
): Promise< string[] > {
	const noTranslate = options.glossary
		.filter( ( t ) => t.noTranslate )
		.map( ( t ) => t.source );
	const cache = new Map< string, string >();
	const out: string[] = [];
	let done = 0;
	for ( const item of items ) {
		options.signal.throwIfAborted();
		const key = ( item.rich ? 'r:' : 't:' ) + item.text;
		if ( cache.has( key ) ) {
			out.push( cache.get( key )! );
			options.progress( ++done, items.length );
			continue;
		}
		const remembered = options.memory[ options.hash( item.text ) ];
		let result = item.text;
		if ( remembered ) {
			result = remembered.text;
		} else if ( item.rich ) {
			const segment = toSegment( item.text, noTranslate );
			if ( hasText( segment ) ) {
				const translated = await options.engine.translate(
					segment.text,
					options.source,
					options.target,
					options.glossary,
					options.signal
				);
				const restored = restore( translated, segment );
				if ( restored !== null ) {
					result = restored;
				} else {
					// Fallback: text nodes one by one, markup left exactly as it was.
					let rebuilt = '';
					for ( const part of segment.parts ) {
						if ( 'tag' in part ) {
							rebuilt += part.tag;
						} else if ( /[\p{L}]/u.test( part.text ) ) {
							rebuilt += (
								await options.engine.translate(
									part.text,
									options.source,
									options.target,
									options.glossary,
									options.signal
								)
							)
								.replace( /&/g, '&amp;' )
								.replace( /</g, '&lt;' )
								.replace( />/g, '&gt;' );
						} else {
							rebuilt += part.text;
						}
					}
					result = rebuilt;
				}
			}
		} else if ( /[\p{L}]/u.test( item.text ) ) {
			result = await options.engine.translate(
				item.text,
				options.source,
				options.target,
				options.glossary,
				options.signal
			);
		}
		cache.set( key, result );
		out.push( result );
		options.progress( ++done, items.length );
	}
	return out;
}

/**
 * SHA-1 of trimmed text (matches the server's Memory::hash).
 * @param text
 */
export async function sha1( text: string ): Promise< string > {
	const bytes = new TextEncoder().encode( text.trim() );
	const digest = await crypto.subtle.digest( 'SHA-1', bytes );
	return Array.from( new Uint8Array( digest ) )
		.map( ( b ) => b.toString( 16 ).padStart( 2, '0' ) )
		.join( '' );
}

/**
 * Translate a post.
 *
 * @param post             Source title, excerpt and content.
 * @param post.title
 * @param post.excerpt
 * @param post.content
 * @param options          Engine, languages, glossary, memory lookup, progress.
 * @param options.only     Top-level block indexes to translate (others are taken from `keepFrom`).
 * @param options.keepFrom Existing translation content (same structure as the source).
 * @param options.engine
 * @param options.source
 * @param options.target
 * @param options.glossary
 * @param options.lookup
 * @param options.signal
 * @param options.progress
 */
export async function translatePost(
	post: { title: string; excerpt: string; content: string },
	options: {
		engine: TranslationEngine;
		source: string;
		target: string;
		glossary: Term[];
		lookup: (
			texts: string[]
		) => Promise< Record< string, { text: string } > >;
		signal: AbortSignal;
		progress: Progress;
		only?: number[];
		keepFrom?: string;
	}
): Promise< Result > {
	const api = blocksApi();
	const blocks: any[] = api.parse( post.content );
	const kept: any[] | null = options.keepFrom
		? api.parse( options.keepFrom )
		: null;
	const fields: Field[] = [];
	const skipped: string[] = [];
	const visit = ( block: any ) => {
		const own = fieldsOf( block );
		if ( own === null ) {
			skipped.push( block.name );
		} else {
			fields.push( ...own );
		}
		( block.innerBlocks || [] ).forEach( visit );
	};
	const significant = blocks.filter( ( b ) => b.name );
	significant.forEach( ( block, index ) => {
		if ( ! options.only || options.only.includes( index ) ) {
			visit( block );
		}
	} );
	const items = [
		{ text: post.title, rich: false },
		{ text: post.excerpt, rich: false },
		...fields.map( ( field ) => ( {
			text: field.get(),
			rich: field.rich,
		} ) ),
	].map( ( item ) => ( { ...item, text: item.text || '' } ) );
	const hashes = new Map< string, string >();
	for ( const item of items ) {
		if ( item.text ) {
			hashes.set( item.text, await sha1( item.text ) );
		}
	}
	const memory = await options
		.lookup( items.map( ( i ) => i.text ).filter( Boolean ) )
		.catch( () => ( {} ) );
	const translated = await translateAll( items, {
		...options,
		memory,
		hash: ( text ) => hashes.get( text ) || '',
	} );
	fields.forEach( ( field, i ) => field.set( translated[ i + 2 ] ) );

	// Re-translation of changed blocks: keep the other blocks from the existing translation.
	let output = blocks;
	if ( options.only && kept ) {
		const keptSignificant = kept.filter( ( b ) => b.name );
		let index = -1;
		output = blocks.map( ( block ) => {
			if ( ! block.name ) {
				return block;
			}
			index++;
			return options.only!.includes( index ) || ! keptSignificant[ index ]
				? block
				: keptSignificant[ index ];
		} );
	}
	const segments = items
		.map( ( item, i ) => ( {
			source: item.text,
			target: translated[ i ],
		} ) )
		.filter(
			( pair ) =>
				pair.source && pair.target && pair.source !== pair.target
		);
	return {
		content: api.serialize( output ),
		title: translated[ 0 ] || post.title,
		excerpt: post.excerpt ? translated[ 1 ] : '',
		segments,
		skipped: [ ...new Set( skipped ) ],
	};
}
