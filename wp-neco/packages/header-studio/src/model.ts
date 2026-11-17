/**
 * ヘッダー・フッタースタジオ — settings helpers (no WordPress, so tests can run them in Node).
 */

export type Tree = Record< string, any >;

export function getAt( tree: Tree, path: string ): any {
	return path
		.split( '.' )
		.reduce(
			( node: any, key ) =>
				node === null || node === undefined ? undefined : node[ key ],
			tree
		);
}

/**
 * A copy of the tree with one value changed (the nodes on the way are copied).
 * @param tree
 * @param path
 * @param value
 */
export function setAt< T extends Tree >(
	tree: T,
	path: string,
	value: unknown
): T {
	const keys = path.split( '.' );
	const walk = ( node: any, i: number ): any => {
		const copy = Array.isArray( node )
			? [ ...node ]
			: { ...( node || {} ) };
		copy[ keys[ i ] ] =
			i === keys.length - 1 ? value : walk( node?.[ keys[ i ] ], i + 1 );
		return copy;
	};
	return walk( tree, 0 );
}

/**
 * Plain objects merged deeply; arrays and values from `over` replace.
 * @param base
 * @param over
 */
export function merge( base: Tree, over: Tree ): Tree {
	const out: Tree = { ...base };
	for ( const [ key, value ] of Object.entries( over || {} ) ) {
		out[ key ] =
			value &&
			typeof value === 'object' &&
			! Array.isArray( value ) &&
			base?.[ key ] &&
			typeof base[ key ] === 'object' &&
			! Array.isArray( base[ key ] )
				? merge( base[ key ], value )
				: value;
	}
	return out;
}

/** What a preset leaves alone: the content (menus, texts, links, logo) and the on/off switches. */
export const KEEP_ON_PRESET = [
	'sns',
	'header.enabled',
	'footer.enabled',
	'header.menu.items',
	'header.logo.source',
	'header.logo.url',
	'header.cta.label',
	'header.cta.url',
	'header.notice.text',
	'header.notice.url',
	'header.hero.frontTitle',
	'header.hero.frontSubtitle',
	'header.hero.image',
	'footer.groups',
	'footer.about',
	'footer.copyright',
	'footer.bgImage',
];

/**
 * The look of a preset over the defaults, keeping the current content.
 * @param current
 * @param defaults
 * @param preset
 */
export function applyPreset(
	current: Tree,
	defaults: Tree,
	preset: Tree
): Tree {
	let next = merge( defaults, preset );
	for ( const path of KEEP_ON_PRESET ) {
		const value = getAt( current, path );
		if ( value !== undefined ) {
			next = setAt( next, path, value );
		}
	}
	return next;
}

export type MenuItem = {
	label: string;
	url: string;
	lang: string;
	/** Where the item shows: everywhere, only in the PC menu, only in the phone menu. */
	show?: 'all' | 'pc' | 'sp';
	children: MenuItem[];
};

export const newItem = ( label = '', url = '' ): MenuItem => ( {
	label,
	url,
	lang: '',
	children: [],
} );

/**
 * Move an item of a list up (-1) or down (+1).
 * @param list
 * @param index
 * @param by
 */
export function move< T >( list: T[], index: number, by: number ): T[] {
	const to = index + by;
	if ( to < 0 || to >= list.length ) {
		return list;
	}
	const copy = [ ...list ];
	const [ item ] = copy.splice( index, 1 );
	copy.splice( to, 0, item );
	return copy;
}

/**
 * The preview address of a page.
 * @param url
 * @param param
 */
export function previewUrl( url: string, param: string ): string {
	try {
		const u = new URL( url, 'http://localhost' );
		u.searchParams.set( param, '1' );
		return /^https?:\/\//.test( url )
			? u.toString()
			: u.pathname + u.search + u.hash;
	} catch {
		return url;
	}
}

/**
 * Whether two trees hold the same values.
 * @param a
 * @param b
 */
export const same = ( a: unknown, b: unknown ): boolean =>
	JSON.stringify( a ) === JSON.stringify( b );

export const DEVICES = {
	pc: { label: 'PC', width: 1366 },
	tablet: { label: 'タブレット', width: 820 },
	phone: { label: 'スマホ', width: 390 },
} as const;

/**
 * Scale of a device frame shown in the space there is.
 * @param space
 * @param width
 */
export const fit = ( space: number, width: number ): number =>
	space > 0 ? Math.min( 1, space / width ) : 1;

export type Gradient = {
	type: 'linear' | 'radial';
	angle: number;
	from: string;
	to: string;
};

/**
 * Arguments of a CSS function, split at the commas outside parentheses.
 * @param inner
 */
function args( inner: string ): string[] {
	const out: string[] = [];
	let depth = 0;
	let part = '';
	for ( const ch of inner ) {
		if ( ch === '(' ) {
			depth++;
		} else if ( ch === ')' ) {
			depth--;
		}
		if ( ch === ',' && depth === 0 ) {
			out.push( part.trim() );
			part = '';
		} else {
			part += ch;
		}
	}
	out.push( part.trim() );
	return out;
}

/**
 * A two-color gradient read from CSS, or null when the CSS is something else (more colors,
 * color stops …); the studio then keeps the CSS as it is.
 * @param css
 */
export function parseGradient( css: string ): Gradient | null {
	const m = /^(linear|radial)-gradient\((.*)\)$/i.exec(
		( css || '' ).trim()
	);
	if ( ! m ) {
		return null;
	}
	const list = args( m[ 2 ] );
	let angle = 180;
	if ( m[ 1 ].toLowerCase() === 'linear' ) {
		const dir = /^(-?\d+(?:\.\d+)?)deg$/.exec( list[ 0 ] );
		const words: Record< string, number > = {
			'to top': 0,
			'to right': 90,
			'to bottom': 180,
			'to left': 270,
			'to top right': 45,
			'to right top': 45,
			'to bottom right': 135,
			'to right bottom': 135,
			'to bottom left': 225,
			'to left bottom': 225,
			'to top left': 315,
			'to left top': 315,
		};
		if ( dir ) {
			angle = ( ( Math.round( Number( dir[ 1 ] ) ) % 360 ) + 360 ) % 360;
			list.shift();
		} else if ( list[ 0 ].toLowerCase() in words ) {
			angle = words[ list[ 0 ].toLowerCase() ];
			list.shift();
		}
	} else if ( /^(circle|ellipse)/i.test( list[ 0 ] ) ) {
		list.shift();
	}
	if ( list.length !== 2 || list.some( ( c ) => ! c || /\s\d/.test( c ) ) ) {
		return null;
	}
	return {
		type: m[ 1 ].toLowerCase() as Gradient[ 'type' ],
		angle,
		from: list[ 0 ],
		to: list[ 1 ],
	};
}

/**
 * CSS of a two-color gradient.
 * @param g
 */
export function buildGradient( g: Gradient ): string {
	const from = g.from || '#ffffff';
	const to = g.to || '#000000';
	return g.type === 'radial'
		? `radial-gradient(circle at center, ${ from }, ${ to })`
		: `linear-gradient(${ Math.round( g.angle ) }deg, ${ from }, ${ to })`;
}

/** Directions offered as arrows (angle of CSS linear gradients). */
export const DIRECTIONS: Array< [ number, string, string ] > = [
	[ 0, '↑', '下から上へ' ],
	[ 45, '↗', '左下から右上へ' ],
	[ 90, '→', '左から右へ' ],
	[ 135, '↘', '左上から右下へ' ],
	[ 180, '↓', '上から下へ' ],
	[ 225, '↙', '右上から左下へ' ],
	[ 270, '←', '右から左へ' ],
	[ 315, '↖', '右下から左上へ' ],
];

export type EdgePath = { d: string; opacity?: number; rule?: string };
export type EdgeShape = { name: string; label: string; paths: EdgePath[] };

/**
 * An edge shape as a CSS image (same drawing as HeaderStudioRender::shape_svg()).
 * @param shape
 * @param flipX
 * @param flipY
 */
export function shapeMask(
	shape: EdgeShape | undefined,
	flipX = false,
	flipY = false
): string {
	if ( ! shape ) {
		return 'none';
	}
	let body = shape.paths
		.filter( ( p ) => /^[MmLlHhVvCcSsQqTtAaZz\d\s.,eE+-]+$/.test( p.d ) )
		.map(
			( p ) =>
				`<path d="${ p.d }"${
					p.opacity !== undefined
						? ` fill-opacity="${ p.opacity }"`
						: ''
				}${ p.rule === 'evenodd' ? ' fill-rule="evenodd"' : '' }/>`
		)
		.join( '' );
	const t = [
		flipX ? 'translate(1440 0) scale(-1 1)' : '',
		flipY ? 'translate(0 100) scale(1 -1)' : '',
	]
		.filter( Boolean )
		.join( ' ' );
	if ( t ) {
		body = `<g transform="${ t }">${ body }</g>`;
	}
	return `url("data:image/svg+xml,${ encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 100" preserveAspectRatio="none">${ body }</svg>`
	) }")`;
}
