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
	image: [ 'id', 'url', 'alt', 'caption', 'href', 'linkDestination', 'sizeSlug' ],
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
	if ( name === 'core/image' || name === 'core/cover' || name === 'core/media-text' ) {
		return 'image';
	}
	if ( name === 'core/heading' || name === 'neco/heading' ) {
		return 'heading';
	}
	if ( name === 'core/paragraph' || name === 'core/list' || name === 'core/quote' ) {
		return 'body';
	}
	if ( name === 'core/button' ) {
		return 'button';
	}
	return null;
}

export type Pools = Record< Role, BlockLike[] >;

/**
 * Collect the content blocks of a tree by role, in reading order.
 *
 * @param blocks Blocks.
 */
export function collect( blocks: BlockLike[] ): Pools {
	const pools: Pools = { image: [], heading: [], body: [], button: [] };
	const walk = ( list: BlockLike[] ) => {
		for ( const block of list ) {
			const role = roleOf( block.name );
			if ( role ) {
				pools[ role ].push( block );
			}
			if ( block.name !== 'core/button' ) {
				walk( block.innerBlocks || [] );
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
	return blocks.slice( 0, 30 ).map( ( block ) => {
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
		if ( block.innerBlocks?.length ) {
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
export function build( nodes: StructureNode[], pools: Pools, create: Create ): any[] {
	const make = ( list: StructureNode[] ): any[] =>
		list.map( ( node ) => {
			const attrs = { ...( node.attrs || {} ) };
			if ( node.role ) {
				const source = pools[ node.role ].shift();
				if ( source ) {
					for ( const key of ROLE_CONTENT[ node.role ] ) {
						if ( source.attributes[ key ] !== undefined ) {
							attrs[ key ] = source.attributes[ key ];
						}
					}
				}
			}
			return create( node.name, attrs, make( node.inner || [] ) );
		} );
	const out = make( nodes );
	// Leftovers keep their own block (with its settings) at the end.
	( [ 'heading', 'body', 'image' ] as Role[] ).forEach( ( role ) => {
		for ( const block of pools[ role ].splice( 0 ) ) {
			out.push( create( block.name, { ...block.attributes }, [] ) );
		}
	} );
	const buttons = pools.button.splice( 0 );
	if ( buttons.length ) {
		out.push(
			create(
				'core/buttons',
				{},
				buttons.map( ( b ) => create( b.name, { ...b.attributes }, [] ) )
			)
		);
	}
	return out;
}
