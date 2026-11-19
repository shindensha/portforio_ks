/**
 * Translates post content block by block (design §7.5.4–7.5.6).
 *
 * The content is parsed with the blocks' own definitions (wp.blocks), translatable values are
 * replaced, and the post content is regenerated with wp.blocks.serialize, so static blocks keep
 * attributes and saved HTML in step. Core blocks: attributes sourced from the saved HTML (rich
 * text / text), alt text and captions. WP-NECO and other blocks: the declared attributes.
 * Undeclared non-core blocks are skipped and counted.
 */
import { parse as rawParse } from '@wordpress/block-serialization-default-parser';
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

/* ------------------------------------------------- keeping the source's settings */

/** Text attributes of core blocks (the server's Validator::CORE_TEXT). */
const CORE_TEXT = [
	'content',
	'text',
	'caption',
	'alt',
	'citation',
	'value',
	'title',
	'label',
	'placeholder',
	'body',
	'head',
	'foot',
	'values',
	'fileName',
	'downloadButtonText',
	'mediaAlt',
	'buttonText',
];

export interface RawBlock {
	blockName: string | null;
	attrs: Record< string, any > | null;
	innerBlocks: RawBlock[];
	innerHTML: string;
	innerContent: Array< string | null >;
}

function serializeAttributes( attributes: Record< string, any > ): string {
	return JSON.stringify( attributes )
		.replace( /\\\\/g, '\\u005c' )
		.replace( /--/g, '\\u002d\\u002d' )
		.replace( /</g, '\\u003c' )
		.replace( />/g, '\\u003e' )
		.replace( /&/g, '\\u0026' )
		.replace( /\\"/g, '\\u0022' );
}

/**
 * A raw block back to markup, exactly as parsed: the HTML between the inner blocks is kept
 * byte for byte (same comment delimiters as wp.blocks.serialize).
 *
 * @param block Raw block.
 */
export function serializeRaw( block: RawBlock ): string {
	let child = 0;
	const content = block.innerContent
		.map( ( part ) =>
			part === null ? serializeRaw( block.innerBlocks[ child++ ] ) : part
		)
		.join( '' );
	if ( ! block.blockName ) {
		return content;
	}
	const name = block.blockName.startsWith( 'core/' )
		? block.blockName.slice( 5 )
		: block.blockName;
	const attrs =
		block.attrs && Object.keys( block.attrs ).length
			? serializeAttributes( block.attrs ) + ' '
			: '';
	return content
		? `<!-- wp:${ name } ${ attrs }-->${ content }<!-- /wp:${ name } -->`
		: `<!-- wp:${ name } ${ attrs }/-->`;
}

/**
 * Comment-attribute paths that hold text of a block (the only ones that may change).
 * @param name
 */
function textPaths( name: string ): string[] {
	const declared = declarations()[ name ];
	const paths = Object.keys( declared?.attributes || {} );
	return name.startsWith( 'core/' ) ? [ ...paths, ...CORE_TEXT ] : paths;
}

function getPath( root: any, steps: string[] ): Array< [ any, string ] > {
	const out: Array< [ any, string ] > = [];
	const walk = ( holder: any, index: number ) => {
		if ( holder === null || typeof holder !== 'object' ) {
			return;
		}
		const keys =
			steps[ index ] === '*' ? Object.keys( holder ) : [ steps[ index ] ];
		for ( const key of keys ) {
			if ( index === steps.length - 1 ) {
				out.push( [ holder, key ] );
			} else {
				walk( holder[ key ], index + 1 );
			}
		}
	};
	walk( root, 0 );
	return out;
}

/**
 * Settings of the source with only the text paths taken from the translation.
 *
 * @param name        Block name.
 * @param source      Source comment attributes.
 * @param translation Comment attributes written for the translation.
 */
export function mergeAttributes(
	name: string,
	source: Record< string, any > | null,
	translation: Record< string, any > | null
): Record< string, any > | null {
	if ( ! source ) {
		return source;
	}
	const merged = JSON.parse( JSON.stringify( source ) );
	for ( const path of textPaths( name ) ) {
		const steps = path
			.replace( /\[\*\]/g, '.*' )
			.split( '.' )
			.filter( Boolean );
		for ( const [ holder, key ] of getPath( merged, steps ) ) {
			// The same place in the translation (wildcards resolved by the source's keys).
			let other: any = translation;
			const concrete = [ ...getPathKeys( merged, holder ), key ];
			for ( const step of concrete ) {
				other =
					other && typeof other === 'object'
						? other[ step ]
						: undefined;
			}
			if (
				typeof other === 'string' &&
				typeof holder[ key ] === 'string'
			) {
				holder[ key ] = other;
			}
		}
	}
	return merged;
}

/**
 * Keys from the root to a nested object (for matching places in two trees).
 * @param root
 * @param target
 */
function getPathKeys( root: any, target: any ): string[] {
	const found: string[] = [];
	const walk = ( holder: any, trail: string[] ): boolean => {
		if ( holder === target ) {
			found.push( ...trail );
			return true;
		}
		if ( holder === null || typeof holder !== 'object' ) {
			return false;
		}
		return Object.keys( holder ).some( ( key ) =>
			walk( holder[ key ], [ ...trail, key ] )
		);
	};
	walk( root, [] );
	return found;
}

/**
 * The translation as markup that keeps everything of the source except text: a block whose
 * text did not change is written exactly as in the source; a translated block gets the source's
 * settings with its text attributes from the translation and its regenerated HTML. Blocks
 * re-serialized by the editor would otherwise lose attributes equal to their default, settings
 * unknown to the current block version, or be migrated from an older format — all reported by
 * the server as "翻訳対象でない設定が原文と違います".
 *
 * @param source      Raw source blocks.
 * @param translation Raw blocks of the serialized translation.
 * @param changed     Per position ("1-2"), whether the block's own text changed.
 * @param path        Position prefix.
 */
export function alignToSource(
	source: RawBlock[],
	translation: RawBlock[],
	changed: ( where: string ) => boolean,
	path = ''
): RawBlock[] | null {
	const a = source.filter( significantRaw );
	const b = translation.filter( significantRaw );
	if ( a.length !== b.length ) {
		return null;
	}
	const out: RawBlock[] = [];
	for ( let i = 0; i < a.length; i++ ) {
		const where = path ? `${ path }-${ i + 1 }` : String( i + 1 );
		const src = a[ i ];
		const tr = b[ i ];
		if ( src.blockName !== tr.blockName ) {
			return null;
		}
		const children = alignToSource(
			src.innerBlocks || [],
			tr.innerBlocks || [],
			changed,
			where
		);
		if (
			! children ||
			children.length !== ( src.innerBlocks || [] ).length
		) {
			return null;
		}
		const own = changed( where ) && src.blockName;
		const base = own ? tr : src;
		if (
			base.innerContent.filter( ( part ) => part === null ).length !==
			children.length
		) {
			return null;
		}
		out.push( {
			...base,
			attrs: own
				? mergeAttributes(
						src.blockName as string,
						src.attrs,
						tr.attrs
				  )
				: src.attrs,
			innerBlocks: children,
		} );
	}
	return out;
}

function significantRaw( block: RawBlock ): boolean {
	return Boolean( block.blockName ) || block.innerHTML.trim() !== '';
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
 * The serialized translation aligned to the source (see alignToSource). Falls back to the
 * editor's serialization when the two do not have the same block tree.
 *
 * @param source        Source content.
 * @param serialized    Translation serialized by the editor.
 * @param owned         Fields of each translated block by position.
 * @param keep          Blocks kept from an existing translation.
 * @param keep.only
 * @param keep.keepFrom
 */
function keepSource(
	source: string,
	serialized: string,
	owned: Map< string, { fields: Field[]; before: string[] } >,
	keep: { only: number[]; keepFrom: string } | null
): string {
	let raw: RawBlock[];
	let translated: RawBlock[];
	try {
		raw = rawParse( source ) as RawBlock[];
		translated = rawParse( serialized ) as RawBlock[];
	} catch {
		return serialized;
	}
	const changed = ( where: string ) => {
		const entry = owned.get( where );
		return Boolean(
			entry?.fields.some(
				( field, i ) => field.get() !== entry.before[ i ]
			)
		);
	};
	const aligned = alignToSource( raw, translated, changed );
	if ( ! aligned ) {
		return serialized;
	}
	if ( keep ) {
		// Blocks not re-translated come from the existing translation as they are.
		const old = ( rawParse( keep.keepFrom ) as RawBlock[] ).filter(
			significantRaw
		);
		aligned.forEach( ( block, index ) => {
			if (
				! keep.only.includes( index ) &&
				old[ index ]?.blockName === block.blockName
			) {
				aligned[ index ] = old[ index ];
			}
		} );
	}
	return aligned.map( serializeRaw ).join( '\n\n' );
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
	// Fields of each block by position ("1", "1-2"), to know which blocks really change.
	const owned = new Map< string, { fields: Field[]; before: string[] } >();
	const visit = ( block: any, where: string ) => {
		const own = fieldsOf( block );
		if ( own === null ) {
			skipped.push( block.name );
		} else {
			fields.push( ...own );
			owned.set( where, {
				fields: own,
				before: own.map( ( field ) => field.get() ),
			} );
		}
		( block.innerBlocks || [] ).forEach( ( child: any, i: number ) =>
			visit( child, `${ where }-${ i + 1 }` )
		);
	};
	const significant = blocks.filter( ( b ) => b.name );
	significant.forEach( ( block, index ) => {
		if ( ! options.only || options.only.includes( index ) ) {
			visit( block, String( index + 1 ) );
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
		content: keepSource(
			post.content,
			api.serialize( output ),
			owned,
			kept && options.only
				? { only: options.only, keepFrom: options.keepFrom as string }
				: null
		),
		title: translated[ 0 ] || post.title,
		excerpt: post.excerpt ? translated[ 1 ] : '',
		segments,
		skipped: [ ...new Set( skipped ) ],
	};
}
