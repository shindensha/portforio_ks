/**
 * Same checks as CustomCss.php, for immediate feedback while typing (the server checks again).
 */
export const MAX_BYTES = 51200;

function normalizeTokens( css: string ): string {
	return css
		.replace( /\\(?:\r\n|[\r\n\f])/g, '' )
		.replace(
			/\\([0-9a-f]{1,6})(?:\r\n|[\t\n\r\f ])?|\\([^\r\n\f])/gi,
			( _match, hex: string | undefined, character: string ) => {
				if ( ! hex ) {
					return character;
				}
				const point = parseInt( hex, 16 );
				return String.fromCodePoint(
					point > 0 && point <= 0x10ffff ? point : 0xfffd
				);
			}
		)
		.replace( /\/\*[\s\S]*?\*\//g, '' );
}

export function urls( css: string ): string[] {
	css = normalizeTokens( css );
	const out: string[] = [];
	for ( const m of css.matchAll( /url\(\s*(['"]?)(.*?)\1\s*\)/gis ) ) {
		if ( m[ 2 ] ) {
			out.push( m[ 2 ] );
		}
	}
	for ( const set of css.matchAll( /(?:-webkit-)?image-set\(/gi ) ) {
		let depth = 1;
		let quote = '';
		let text = '';
		for (
			let i = ( set.index || 0 ) + set[ 0 ].length;
			i < css.length && depth > 0;
			i++
		) {
			const character = css[ i ];
			if ( quote ) {
				if ( character === quote ) {
					out.push( text );
					quote = '';
					text = '';
				} else {
					text += character;
				}
			} else if ( character === '"' || character === "'" ) {
				quote = character;
			} else if ( character === '(' ) {
				depth++;
			} else if ( character === ')' ) {
				depth--;
			}
		}
	}
	return out;
}

export function urlAllowed( url: string, hosts: string[] ): boolean {
	const value = url.trim();
	if ( /^data:image\/(png|gif|jpeg|webp|svg\+xml);/i.test( value ) ) {
		return true;
	}
	if (
		/^[a-z][a-z0-9+.-]*:/i.test( value ) &&
		! /^https?:\/\//i.test( value )
	) {
		return false;
	}
	const absolute = value.startsWith( '//' ) ? `https:${ value }` : value;
	if ( ! /^https?:\/\//i.test( absolute ) ) {
		return true;
	}
	try {
		return hosts.includes( new URL( absolute ).hostname.toLowerCase() );
	} catch {
		return false;
	}
}

export function balanceError( css: string ): string {
	const text = css.replace( /\/\*[\s\S]*?\*\//g, '' );
	const stack: string[] = [];
	const pairs: Record< string, string > = { '}': '{', ')': '(', ']': '[' };
	let quote = '';
	for ( let i = 0; i < text.length; i++ ) {
		const ch = text[ i ];
		if ( quote ) {
			if ( ch === '\\' ) {
				i++;
			} else if ( ch === quote ) {
				quote = '';
			}
			continue;
		}
		if ( ch === '"' || ch === "'" ) {
			quote = ch;
		} else if ( '{(['.includes( ch ) ) {
			stack.push( ch );
		} else if ( ch in pairs ) {
			if ( stack.pop() !== pairs[ ch ] ) {
				return 'かっこ（{ } ( ) [ ]）の対応が正しくありません。';
			}
		}
	}
	if ( quote ) {
		return '引用符（" または \'）が閉じていません。';
	}
	return stack.length ? 'かっこ（{ } ( ) [ ]）が閉じていません。' : '';
}

/**
 * Problems in a CSS text; empty when it can be saved.
 *
 * @param css   CSS text.
 * @param hosts Hosts allowed in url() (the site's own host included).
 */
export function problems( css: string, hosts: string[] ): string[] {
	const out: string[] = [];
	if ( new TextEncoder().encode( css ).length > MAX_BYTES ) {
		out.push( 'CSS が長すぎます（50KB まで）。' );
	}
	if ( /<\/\s*style|<!--|-->/i.test( css ) ) {
		out.push( '「</style」や HTML のコメントは使えません。' );
	}
	const normalized = normalizeTokens( css );
	const plain = normalized
		.replace( /\/\*[\s\S]*?\*\//g, '' )
		.replace( /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""' );
	if ( /@import\b/i.test( plain ) ) {
		out.push( '@import は使えません。' );
	}
	if (
		/expression\s*\(|javascript\s*:|vbscript\s*:|\bbehavior\s*:|-moz-binding/i.test(
			normalized
		)
	) {
		out.push(
			'スクリプトを実行する書き方（expression、javascript: など）は使えません。'
		);
	}
	for ( const url of urls( css ) ) {
		if ( ! urlAllowed( url, hosts ) ) {
			out.push(
				`外部のファイルは読み込めません：${ url }（許可するドメインは設定で追加できます）`
			);
		}
	}
	const balance = balanceError( css );
	if ( balance ) {
		out.push( balance );
	}
	return [ ...new Set( out ) ];
}

/**
 * Element CSS scoped to a selector ("&" = the block). Mirrors CustomCss::scope().
 *
 * @param css      Element CSS.
 * @param selector Selector of the block.
 */
export function scope( css: string, selector: string ): string {
	let text = css.trim();
	if ( ! text ) {
		return '';
	}
	if ( ! text.includes( '{' ) ) {
		text = `& { ${ text } }`;
	}
	return text.replace(
		/(^|[{}])(\s*)([^{}@]+?)(\s*\{)/g,
		(
			_m,
			before: string,
			space: string,
			selectors: string,
			open: string
		) =>
			before +
			space +
			selectors
				.split( ',' )
				.map( ( part ) => {
					const item = part.trim();
					if ( ! item || /^(from|to|\d+(\.\d+)?%)$/i.test( item ) ) {
						return item;
					}
					return item.includes( '&' )
						? item.split( '&' ).join( selector )
						: `${ selector } ${ item }`;
				} )
				.join( ', ' ) +
			open
	);
}
