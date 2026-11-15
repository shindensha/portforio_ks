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
