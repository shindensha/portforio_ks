/**
 * Arriving from 「🐾 この要素を調べる」 on a public page (design §7.1.2): select the block that
 * was clicked, scroll to it and open the block sidebar.
 *
 *   ?neco_select={necoId}            the block with that stable id
 *   ?neco_block={name}&neco_nth={n}  the n-th block of that type (document order)
 */
import { dispatch, select, subscribe } from '@wordpress/data';

interface BlockLike {
	clientId: string;
	name: string;
	attributes: Record< string, unknown >;
	innerBlocks: BlockLike[];
}

function flatten( blocks: BlockLike[], out: BlockLike[] = [] ): BlockLike[] {
	for ( const block of blocks ) {
		out.push( block );
		flatten( block.innerBlocks || [], out );
	}
	return out;
}

export function findTarget(
	blocks: BlockLike[],
	params: URLSearchParams
): BlockLike | undefined {
	const all = flatten( blocks );
	const necoId = params.get( 'neco_select' );
	if ( necoId ) {
		return all.find( ( block ) => block.attributes?.necoId === necoId );
	}
	const name = params.get( 'neco_block' );
	if ( name ) {
		const nth = Math.max( 0, Number( params.get( 'neco_nth' ) ) || 0 );
		return all.filter( ( block ) => block.name === name )[ nth ];
	}
	return undefined;
}

export function selectFromUrl(): void {
	const params = new URLSearchParams( window.location.search );
	if ( ! params.get( 'neco_select' ) && ! params.get( 'neco_block' ) ) {
		return;
	}
	let tries = 0;
	const unsubscribe = subscribe( () => {
		const blocks = ( select( 'core/block-editor' ) as any ).getBlocks();
		if ( ! blocks?.length && tries++ < 200 ) {
			return;
		}
		unsubscribe();
		const target = findTarget( blocks || [], params );
		if ( ! target ) {
			return;
		}
		( dispatch( 'core/block-editor' ) as any ).selectBlock(
			target.clientId
		);
		( dispatch( 'core/edit-post' ) as any )?.openGeneralSidebar?.(
			'edit-post/block'
		);
		window.setTimeout( () => {
			const frame = document.querySelector< HTMLIFrameElement >(
				'iframe[name="editor-canvas"]'
			);
			const doc = frame?.contentDocument || document;
			doc
				.getElementById( `block-${ target.clientId }` )
				?.scrollIntoView( {
					block: 'center',
				} );
		}, 300 );
	}, 'core/block-editor' );
}
