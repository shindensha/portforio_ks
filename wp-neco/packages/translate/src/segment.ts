/**
 * Sentence-level translation with inline markup kept (design §7.5.5).
 *
 * Rich text such as 「詳しくは<a href="/x">こちら</a>をご覧ください」 becomes
 * 「詳しくは<1>こちら</1>をご覧ください」 for the model. Void tags (<br>, <img>) and protected
 * strings (inline code, URLs, shortcodes, PLaMo control tokens, do-not-translate glossary
 * terms) become self-closing placeholders like <2/>. After translation the placeholders are put
 * back; if their set or nesting changed, the caller falls back to translating text nodes one by
 * one (restore() returns null).
 *
 * Pure functions (no DOM), shared by the editor panel, the bulk worker and tests.
 */

export interface Segment {
	/** Text for the model, with numbered placeholders. */
	text: string;
	/** Placeholder number → original markup. */
	open: Record< number, string >;
	close: Record< number, string >;
	single: Record< number, string >;
	/** Text nodes between tags, for the node-by-node fallback. */
	nodes: string[];
	/** The source split into tags and text, for the fallback. */
	parts: Array< { tag: string } | { text: string } >;
}

const VOID = new Set( [ 'br', 'img', 'wbr', 'hr', 'input' ] );
const TAG = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?\/?>/g;
const PROTECT = [
	/https?:\/\/[^\s<>"'）)]+/g, // URLs
	/\[[a-z_-]+[^\]]*\]/gi, // shortcodes
	/<\|plamo:[^|]*\|>/g, // control tokens
];

const ENTITIES: Record< string, string > = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' ',
	'#39': "'",
};

export function decode( text: string ): string {
	return text.replace(
		/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
		( whole, name: string ) => {
			if ( name[ 0 ] === '#' ) {
				const code =
					name[ 1 ] === 'x' || name[ 1 ] === 'X'
						? parseInt( name.slice( 2 ), 16 )
						: parseInt( name.slice( 1 ), 10 );
				return Number.isFinite( code )
					? String.fromCodePoint( code )
					: whole;
			}
			return ENTITIES[ name.toLowerCase() ] ?? whole;
		}
	);
}

export function encode( text: string ): string {
	return text
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' );
}

function escapeRegExp( value: string ): string {
	return value.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );
}

/**
 * Build the segment of a rich text value.
 *
 * @param html          Inline HTML.
 * @param noTranslate   Terms to keep as they are.
 */
export function toSegment( html: string, noTranslate: string[] = [] ): Segment {
	const segment: Segment = {
		text: '',
		open: {},
		close: {},
		single: {},
		nodes: [],
		parts: [],
	};
	let counter = 0;
	const stack: Array< { name: string; n: number } > = [];
	let last = 0;
	let codeDepth = 0;
	let codeBuffer = '';

	const pushText = ( raw: string ) => {
		if ( ! raw ) {
			return;
		}
		if ( codeDepth > 0 ) {
			codeBuffer += raw;
			return;
		}
		segment.parts.push( { text: raw } );
		segment.nodes.push( raw );
		let text = decode( raw );
		// Protected strings become self-closing placeholders.
		const rules = [
			...PROTECT,
			...noTranslate
				.filter( ( term ) => term.trim() )
				.map( ( term ) => new RegExp( escapeRegExp( term ), 'g' ) ),
		];
		const marks: Array< { from: number; to: number; value: string } > = [];
		for ( const rule of rules ) {
			rule.lastIndex = 0;
			let match: RegExpExecArray | null;
			while ( ( match = rule.exec( text ) ) ) {
				const from = match.index;
				const to = from + match[ 0 ].length;
				if ( ! marks.some( ( m ) => from < m.to && to > m.from ) ) {
					marks.push( { from, to, value: match[ 0 ] } );
				}
				if ( match[ 0 ].length === 0 ) {
					rule.lastIndex++;
				}
			}
		}
		marks.sort( ( a, b ) => a.from - b.from );
		let out = '';
		let cursor = 0;
		for ( const mark of marks ) {
			out += text.slice( cursor, mark.from );
			const n = ++counter;
			segment.single[ n ] = encode( mark.value );
			out += `<${ n }/>`;
			cursor = mark.to;
		}
		text = out + text.slice( cursor );
		segment.text += text;
	};

	TAG.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ( ( match = TAG.exec( html ) ) ) {
		pushText( html.slice( last, match.index ) );
		last = match.index + match[ 0 ].length;
		const whole = match[ 0 ];
		const name = match[ 1 ].toLowerCase();
		const closing = whole.startsWith( '</' );
		// Inline code is kept as it is (one placeholder for the whole element).
		if ( name === 'code' || name === 'kbd' ) {
			if ( ! closing ) {
				if ( codeDepth === 0 ) {
					codeBuffer = whole;
				} else {
					codeBuffer += whole;
				}
				codeDepth++;
			} else {
				codeBuffer += whole;
				codeDepth = Math.max( 0, codeDepth - 1 );
				if ( codeDepth === 0 ) {
					const n = ++counter;
					segment.single[ n ] = codeBuffer;
					segment.text += `<${ n }/>`;
					segment.parts.push( { tag: codeBuffer } );
					codeBuffer = '';
				}
			}
			continue;
		}
		if ( codeDepth > 0 ) {
			codeBuffer += whole;
			continue;
		}
		segment.parts.push( { tag: whole } );
		if ( VOID.has( name ) || whole.endsWith( '/>' ) ) {
			const n = ++counter;
			segment.single[ n ] = whole;
			segment.text += `<${ n }/>`;
		} else if ( ! closing ) {
			const n = ++counter;
			segment.open[ n ] = whole;
			stack.push( { name, n } );
			segment.text += `<${ n }>`;
		} else {
			// Close the nearest open element with the same name.
			for ( let i = stack.length - 1; i >= 0; i-- ) {
				if ( stack[ i ].name === name ) {
					const { n } = stack[ i ];
					stack.splice( i, 1 );
					segment.close[ n ] = whole;
					segment.text += `</${ n }>`;
					break;
				}
			}
		}
	}
	pushText( html.slice( last ) );
	if ( codeDepth > 0 && codeBuffer ) {
		const n = ++counter;
		segment.single[ n ] = codeBuffer;
		segment.text += `<${ n }/>`;
	}
	return segment;
}

/**
 * Put the markup back into a translation. Null when the placeholders do not match the source
 * (a missing, extra or crossed placeholder).
 *
 * @param translated Model output.
 * @param segment    Segment of the source.
 */
export function restore( translated: string, segment: Segment ): string | null {
	const expectedOpen = Object.keys( segment.open ).map( Number );
	const expectedSingle = Object.keys( segment.single ).map( Number );
	const seenOpen: number[] = [];
	const seenSingle: number[] = [];
	const stack: number[] = [];
	let out = '';
	let last = 0;
	const re = /<(\/?)(\d+)(\/?)>/g;
	let match: RegExpExecArray | null;
	while ( ( match = re.exec( translated ) ) ) {
		out += encode( translated.slice( last, match.index ) );
		last = match.index + match[ 0 ].length;
		const n = Number( match[ 2 ] );
		if ( match[ 3 ] === '/' ) {
			if ( ! segment.single[ n ] || seenSingle.includes( n ) ) {
				return null;
			}
			seenSingle.push( n );
			out += segment.single[ n ];
		} else if ( match[ 1 ] === '/' ) {
			if ( stack.pop() !== n || ! segment.close[ n ] ) {
				return null;
			}
			out += segment.close[ n ];
		} else {
			if ( ! segment.open[ n ] || seenOpen.includes( n ) ) {
				return null;
			}
			seenOpen.push( n );
			stack.push( n );
			out += segment.open[ n ];
		}
	}
	out += encode( translated.slice( last ) );
	if (
		stack.length ||
		seenOpen.length !== expectedOpen.length ||
		seenSingle.length !== expectedSingle.length
	) {
		return null;
	}
	return out;
}

/**
 * Whether a segment has anything to translate (letters outside placeholders).
 *
 * @param segment Segment.
 */
export function hasText( segment: Segment ): boolean {
	return /[\p{L}]/u.test( segment.text.replace( /<\/?\d+\/?>/g, '' ) );
}

/**
 * Split long text into pieces of at most `max` characters at sentence ends (the model's input
 * limit). Placeholders are never split.
 *
 * @param text Text.
 * @param max  Maximum characters.
 */
export function chunks( text: string, max = 480 ): string[] {
	if ( Array.from( text ).length <= max ) {
		return [ text ];
	}
	const sentences = text.match(
		/[^。．.!?！？\n]+[。．.!?！？\n]*|[。．.!?！？\n]+/g
	) || [ text ];
	const out: string[] = [];
	let current = '';
	for ( const sentence of sentences ) {
		if ( current && Array.from( current + sentence ).length > max ) {
			out.push( current );
			current = '';
		}
		current += sentence;
	}
	if ( current ) {
		out.push( current );
	}
	return out;
}
