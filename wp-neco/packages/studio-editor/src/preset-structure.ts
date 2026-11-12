/**
 * Structure presets (design §7.1.6 `parts: structure`, `roles`): a preset can replace the
 * inner blocks of the selected block with its own arrangement. The content of the current
 * inner blocks is moved by role — image, heading, body text, button — into the new
 * arrangement in order, so text, images and links are kept. Content without a place in the new
 * arrangement is added at the end, never dropped.
 */

export type Role = 'image' | 'heading' | 'body' | 'button';

export interface StructureNode {
	name: string;
	attrs?: Record< string, any >;
	role?: Role;
	inner?: StructureNode[];
}

export interface BlockLike {
	name: string;
	attributes: Record< string, any >;
	innerBlocks: BlockLike[];
}

/** Content attributes moved for each role. */
export const ROLE_CONTENT: Record< Role, string[] > = {
	image: [
		'id',
		'url',
		'alt',
		'caption',
		'href',
		'linkDestination',
		'sizeSlug',
	],
	heading: [ 'content' ],
	body: [ 'content', 'values', 'citation' ],
	button: [ 'text', 'url', 'linkTarget', 'rel' ],
};

/**
 * Role of a block by its name.
 *
 * @param name Block name.
 */
export function roleOf( name: string ): Role | null {
	if (
		name === 'core/image' ||
		name === 'core/cover' ||
		name === 'core/media-text'
	) {
		return 'image';
	}
	if ( name === 'core/heading' || name === 'neco/heading' ) {
		return 'heading';
	}
	if (
		name === 'core/paragraph' ||
		name === 'core/list' ||
		name === 'core/quote'
	) {
		return 'body';
	}
	if ( name === 'core/button' ) {
		return 'button';
	}
	return null;
}

export type Pools = Record< Role, BlockLike[] > & {
	other: BlockLike[];
	order: BlockLike[];
};

// Only layout wrappers may be dismantled. Other blocks keep their complete subtree.
const CONTAINERS = new Set( [
	'core/group',
	'core/columns',
	'core/column',
	'core/buttons',
	'neco/section',
] );

/**
 * Collect the content blocks of a tree by role, in reading order.
 *
 * @param blocks Blocks.
 */
export function collect( blocks: BlockLike[] ): Pools {
	const pools: Pools = {
		image: [],
		heading: [],
		body: [],
		button: [],
		other: [],
		order: [],
	};
	const walk = ( list: BlockLike[] ) => {
		for ( const block of list ) {
			const role = roleOf( block.name );
			if ( role ) {
				pools[ role ].push( block );
				pools.order.push( block );
			} else if ( CONTAINERS.has( block.name ) ) {
				walk( block.innerBlocks || [] );
			} else {
				pools.other.push( block );
				pools.order.push( block );
			}
		}
	};
	walk( blocks );
	return pools;
}

/**
 * Structure of a saved tree, with content removed and roles marked.
 *
 * @param blocks Inner blocks.
 * @param depth  Depth.
 */
export function toStructure( blocks: BlockLike[], depth = 0 ): StructureNode[] {
	if ( depth > 4 ) {
		return [];
	}
	return blocks
		.slice( 0, 30 )
		.filter(
			( block ) =>
				roleOf( block.name ) ||
				CONTAINERS.has( block.name ) ||
				[ 'core/spacer', 'core/separator', 'neco/shape' ].includes(
					block.name
				)
		)
		.map( ( block ) => {
			const role = roleOf( block.name );
			const attrs: Record< string, any > = { ...block.attributes };
			delete attrs.necoId;
			if ( role ) {
				for ( const key of ROLE_CONTENT[ role ] ) {
					delete attrs[ key ];
				}
			}
			const node: StructureNode = { name: block.name, attrs };
			if ( role ) {
				node.role = role;
			}
			if ( ! role && block.innerBlocks?.length ) {
				node.inner = toStructure( block.innerBlocks, depth + 1 );
			}
			return node;
		} );
}

type Create = (
	name: string,
	attributes: Record< string, any >,
	inner: any[]
) => any;

/**
 * New inner blocks from a structure, filled with the content of the pools (taken in order).
 * Content left in the pools is appended so nothing is lost.
 *
 * @param nodes  Structure.
 * @param pools  Content by role (consumed).
 * @param create Block factory (createBlock).
 */
export function build(
	nodes: StructureNode[],
	pools: Pools,
	create: Create
): any[] {
	const clone = ( source: BlockLike ): any =>
		create(
			source.name,
			{ ...source.attributes },
			( source.innerBlocks || [] ).map( clone )
		);
	const make = ( list: StructureNode[] ): any[] =>
		list.map( ( node ) => {
			let attrs = { ...( node.attrs || {} ) };
			let name = node.name;
			let inner = make( node.inner || [] );
			if ( node.role ) {
				const source = pools[ node.role ].shift();
				if ( source ) {
					// A list, quote, cover or media-text cannot safely be flattened into
					// a paragraph/image. Keep its type and children while moving its role.
					name = source.name;
					attrs = { ...source.attributes, ...attrs };
					inner = ( source.innerBlocks || [] ).map( clone );
					for ( const key of ROLE_CONTENT[ node.role ] ) {
						if ( source.attributes[ key ] !== undefined ) {
							attrs[ key ] = source.attributes[ key ];
						}
					}
				}
			}
			return create( name, attrs, inner );
		} );
	const out = make( nodes );
	// Leftovers retain their tree, settings and original reading order.
	const left = new Set( [
		...pools.heading,
		...pools.body,
		...pools.image,
		...pools.button,
		...pools.other,
	] );
	for ( const source of pools.order ) {
		if ( left.has( source ) ) {
			out.push(
				source.name === 'core/button'
					? create( 'core/buttons', {}, [ clone( source ) ] )
					: clone( source )
			);
		}
	}
	return out;
}
