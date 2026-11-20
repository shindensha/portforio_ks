/**
 * Pattern page: the real core blocks (@wordpress/block-library) and the WP-NECO blocks used
 * in the theme's patterns. window.necoPatterns.build( trees ) returns the serialized markup;
 * window.necoPatterns.check( markup ) lists blocks the editor would mark as invalid.
 */
import { createBlock, parse, serialize, getSaveContent } from '@wordpress/blocks';
import { registerCoreBlocks } from '@wordpress/block-library';

// The WP-NECO attributes on every block (necoFx …), as in the editor.
/* eslint-disable import/first */
const { registerNecoId } = require( '../../../packages/editor-core/src/neco-id.ts' );
registerNecoId();
// "枠の中の画像をそろえる" on groups and columns (necoBoxMedia).
require( '../../../packages/blocks-editor/src/box-media.tsx' ).registerBoxMedia();
require( '../../../packages/blocks-editor/src/stack-mobile.tsx' ).registerStackMobile();
require( '../../../packages/blocks-editor/src/justify.tsx' ).registerJustify();
registerCoreBlocks();
/* eslint-disable import/first */
require( '../../../packages/blocks/post-cards/index.tsx' );

type Tree = [ string, Record< string, unknown >?, Tree[]? ];
const make = ( [ name, attrs, inner ]: Tree ): any => createBlock( name, attrs || {}, ( inner || [] ).map( make ) );

const invalid = ( blocks: any[], out: string[] = [] ): string[] => {
	for ( const b of blocks ) {
		if ( b.isValid === false || b.name === 'core/missing' ) {
			out.push( `${ b.name }: ${ ( b.validationIssues || [] ).map( ( i: any ) => i.args?.slice?.( 1 ).join( ' ' ) ).join( ' | ' ) }\nexpected: ${ getSaveContent( b.name, b.attributes, b.innerBlocks ) }\ngot: ${ b.originalContent }` );
		}
		invalid( b.innerBlocks || [], out );
	}
	return out;
};

( window as any ).necoPatterns = {
	build: ( trees: Tree[] ) => serialize( trees.map( make ) ),
	check: ( markup: string ) => {
		const blocks = parse( markup );
		return { count: blocks.length, invalid: invalid( blocks ) };
	},
};
