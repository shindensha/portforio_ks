/**
 * Persistent block ids (design §6.4).
 *
 * - Every block type accepts a `necoId` string attribute (the server declares it too).
 * - An id is issued only when a WP-NECO setting is first attached to a block.
 * - Duplicates created by copy/paste, duplicate or pattern insertion are re-issued:
 *   the block that appears later in document order gets a new id.
 */
import { addFilter } from '@wordpress/hooks';
import { dispatch, select, subscribe } from '@wordpress/data';

export const ATTRIBUTE = 'necoId';
const STORE = 'core/block-editor';
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export function generateNecoId(): string {
	const bytes = new Uint8Array( 8 );
	window.crypto.getRandomValues( bytes );
	let id = ALPHABET[ bytes[ 0 ] % 26 ];
	for ( let i = 1; i < 8; i++ ) {
		id += ALPHABET[ bytes[ i ] % 36 ];
	}
	return id;
}

export function isValidNecoId( value: unknown ): value is string {
	return typeof value === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test( value );
}

/**
 * Returns the block's id, issuing one when it has none yet.
 *
 * @param clientId Block editor client ID.
 */
export function ensureNecoId( clientId: string ): string {
	const attributes =
		( select( STORE ) as any ).getBlockAttributes( clientId ) || {};
	if ( isValidNecoId( attributes[ ATTRIBUTE ] ) ) {
		return attributes[ ATTRIBUTE ];
	}
	const id = generateNecoId();
	const actions = dispatch( STORE ) as any;
	actions.updateBlockAttributes( clientId, { [ ATTRIBUTE ]: id } );
	return id;
}

interface BlockLike {
	clientId: string;
	attributes: Record< string, unknown >;
	innerBlocks: BlockLike[];
}

/**
 * Pairs of [clientId, newId] for blocks whose id is already used earlier in the document.
 *
 * @param blocks Blocks in document order.
 * @param seen   IDs encountered so far, shared with nested blocks.
 */
export function findDuplicates(
	blocks: BlockLike[],
	seen = new Set< string >()
): Array< [ string, string ] > {
	const fixes: Array< [ string, string ] > = [];
	for ( const block of blocks ) {
		const id = block.attributes?.[ ATTRIBUTE ];
		if ( isValidNecoId( id ) ) {
			if ( seen.has( id ) ) {
				let fresh = generateNecoId();
				while ( seen.has( fresh ) ) {
					fresh = generateNecoId();
				}
				seen.add( fresh );
				fixes.push( [ block.clientId, fresh ] );
			} else {
				seen.add( id );
			}
		}
		if ( block.innerBlocks?.length ) {
			fixes.push( ...findDuplicates( block.innerBlocks, seen ) );
		}
	}
	return fixes;
}

export function registerNecoId(): void {
	addFilter(
		'blocks.registerBlockType',
		'neco/neco-id',
		( settings: any, name: string ) => {
			if ( settings.attributes && ! settings.attributes[ ATTRIBUTE ] ) {
				settings.attributes = {
					...settings.attributes,
					[ ATTRIBUTE ]: { type: 'string' },
				};
			}
			// Declared here (always loaded) rather than by the Motion editor, so effects are
			// kept when a post is edited while the Motion module is off.
			if ( settings.attributes && ! settings.attributes.necoFx ) {
				settings.attributes = {
					...settings.attributes,
					necoFx: { type: 'object' },
				};
			}
			// Tablet / mobile sizes set by drag adjustment (F10). Declared here so they survive
			// editing while Studio is switched off.
			if ( settings.attributes && ! settings.attributes.necoSize ) {
				settings.attributes = {
					...settings.attributes,
					necoSize: { type: 'object' },
				};
			}
			if ( name === 'core/group' && ! settings.attributes?.necoHeader ) {
				settings.attributes = {
					...settings.attributes,
					necoHeader: { type: 'object' },
				};
			}
			return settings;
		}
	);

	let lastBlocks: unknown = null;
	let fixing = false;
	subscribe( () => {
		if ( fixing ) {
			return;
		}
		const blocks = ( select( STORE ) as any ).getBlocks() as BlockLike[];
		if ( blocks === lastBlocks ) {
			return;
		}
		lastBlocks = blocks;
		const fixes = findDuplicates( blocks );
		if ( ! fixes.length ) {
			return;
		}
		fixing = true;
		try {
			const actions = dispatch( STORE ) as any;
			// Correct the IDs during the same store notification as the insertion.
			// A non-persistent update here also hides the insertion from the save handler.
			const attributes = Object.fromEntries(
				fixes.map( ( [ clientId, id ] ) => [
					clientId,
					{ [ ATTRIBUTE ]: id },
				] )
			);
			actions.updateBlockAttributes(
				Object.keys( attributes ),
				attributes,
				{
					uniqueByBlock: true,
				}
			);
		} finally {
			fixing = false;
		}
	}, STORE );
}
