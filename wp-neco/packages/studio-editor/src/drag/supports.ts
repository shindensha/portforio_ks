import { getBlockSupport } from '@wordpress/blocks';
import { specsFor, TEXT_BLOCKS } from './model';

/**
 * What a block supports for the size handles (shared by the handles, the side panel, the
 * design bar and the dual preview).
 *
 * @param name       Block name.
 * @param attributes Block attributes (for the layout direction of the gap).
 */
export function supportsFor(
	name: string,
	attributes: Record< string, any > = {}
): Parameters< typeof specsFor >[ 1 ] {
	const support = ( path: string ) =>
		Boolean( getBlockSupport( name, path ) );
	const border: any =
		getBlockSupport( name, '__experimentalBorder' ) ||
		getBlockSupport( name, 'border' );
	const typography: any = getBlockSupport( name, 'typography' );
	const layout = attributes.layout || {};
	const row =
		name === 'core/columns' ||
		name === 'core/buttons' ||
		name === 'core/social-links' ||
		( layout.type === 'flex' && layout.orientation !== 'vertical' );
	return {
		padding: support( 'spacing.padding' ),
		margin: support( 'spacing.margin' ),
		fontSize:
			Boolean( typography?.fontSize ) && TEXT_BLOCKS.includes( name ),
		radius: Boolean( border?.radius ),
		blockGap:
			support( 'spacing.blockGap' ) &&
			[
				'core/group',
				'core/columns',
				'core/buttons',
				'core/social-links',
				'core/column',
			].includes( name ),
		gapAxis: row ? 'x' : 'y',
	};
}
