/** Partial Global Styles updates preserve unrelated properties, including nested ones. */
export interface Variation {
	title: string;
	settings?: Record< string, any >;
	styles?: Record< string, any >;
}
export type Part = 'colors' | 'typography' | 'spacing' | 'all';

function object( value: unknown ): value is Record< string, any > {
	return !! value && typeof value === 'object' && ! Array.isArray( value );
}

function merge(
	current: Record< string, any >,
	source: Record< string, any >,
	part: Part
): Record< string, any > {
	const out = { ...current };
	const accepted: string[] = {
		colors: [ 'color' ],
		typography: [ 'typography' ],
		spacing: [ 'spacing', 'radius', 'shadow' ],
		all: [],
	}[ part ];
	for ( const [ key, value ] of Object.entries( source ) ) {
		if ( [ '__proto__', 'constructor', 'prototype' ].includes( key ) ) {
			continue;
		}
		if ( part === 'all' || accepted.includes( key ) ) {
			out[ key ] = object( value )
				? merge( object( out[ key ] ) ? out[ key ] : {}, value, 'all' )
				: value;
		} else if ( object( value ) ) {
			const nested = merge(
				object( out[ key ] ) ? out[ key ] : {},
				value,
				part
			);
			if ( Object.keys( nested ).length ) {
				out[ key ] = nested;
			}
		}
	}
	return out;
}

export function partial(
	variation: Variation,
	part: Part,
	current: { settings?: any; styles?: any }
) {
	return {
		settings: merge(
			current.settings || {},
			variation.settings || {},
			part
		),
		styles: merge( current.styles || {}, variation.styles || {}, part ),
	};
}

export interface Change {
	path: string;
	before: unknown;
	after: unknown;
}

/**
 * Values that differ between the current Global Styles and the result (leaves only).
 *
 * @param before Current settings / styles.
 * @param after  Result of applying.
 * @param path   Path prefix.
 */
export function diff( before: unknown, after: unknown, path = '' ): Change[] {
	if ( object( before ) || object( after ) ) {
		const a = object( before ) ? before : {};
		const b = object( after ) ? after : {};
		const keys = Array.from(
			new Set( [ ...Object.keys( a ), ...Object.keys( b ) ] )
		);
		return keys.flatMap( ( key ) =>
			diff( a[ key ], b[ key ], path ? `${ path }.${ key }` : key )
		);
	}
	return JSON.stringify( before ) === JSON.stringify( after )
		? []
		: [ { path, before, after } ];
}

/**
 * Readable name of a Global Styles path, e.g. "styles.color.background" → "背景色".
 * @param path
 */
export function label( path: string ): string {
	const names: Array< [ RegExp, string ] > = [
		[ /^styles\.color\.background$/, '背景色' ],
		[ /^styles\.color\.text$/, '文字色' ],
		[ /^styles\.color\.gradient$/, '背景のグラデーション' ],
		[ /^settings\.color\.palette/, '配色パレット' ],
		[ /^settings\.color\.gradients/, 'グラデーション' ],
		[ /^settings\.typography\.fontFamilies/, '書体' ],
		[ /^settings\.typography\.fontSizes/, '文字サイズの段階' ],
		[ /^styles\.typography\.fontFamily$/, '本文の書体' ],
		[ /^styles\.typography\.fontSize$/, '本文の文字サイズ' ],
		[ /^styles\.typography\.lineHeight$/, '行間' ],
		[ /^styles\.elements\.heading/, '見出し' ],
		[ /^styles\.elements\.link/, 'リンク' ],
		[ /^styles\.elements\.button/, 'ボタン' ],
		[ /^settings\.spacing/, '余白の段階' ],
		[ /^styles\.spacing/, '余白' ],
		[ /radius/i, '角丸' ],
		[ /shadow/i, '影' ],
		[ /^styles\.blocks\.([^.]+)/, 'ブロック別の設定' ],
	];
	return names.find( ( [ re ] ) => re.test( path ) )?.[ 1 ] || path;
}
