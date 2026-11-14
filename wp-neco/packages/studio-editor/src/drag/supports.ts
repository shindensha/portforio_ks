import { getBlockSupport } from '@wordpress/blocks';
import { specsFor, TEXT_BLOCKS, type HeightTarget } from './model';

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
		minHeight: heightTarget( name ),
		marginTopAny: ! NO_MARGIN_TOP.includes( name ),
	};
}

/** Blocks laid out by their parent, where a space above makes no sense. */
export const NO_MARGIN_TOP = [
	'core/list-item',
	'core/button',
	'core/navigation-link',
	'core/navigation-submenu',
	'core/social-link',
	'core/freeform',
	'core/missing',
	'neco/hero-slide',
	'neco/layer-item',
];

/** WP-NECO blocks that keep their height in their own attributes. */
const OWN_HEIGHT: Record< string, HeightTarget > = {
	'neco/hero': {
		path: [ 'minHeight' ],
		mobile: [ 'mobileMinHeight' ],
		hideOn: [ 'tablet' ],
	},
	'neco/section': { path: [ 'minHeight' ] },
	'neco/shaped-cover': {
		path: [ 'minHeight' ],
		mobile: [ 'mobileMinHeight' ],
		numeric: true,
		hideOn: [ 'tablet' ],
	},
	'neco/split-cover': {
		path: [ 'minHeight' ],
		numeric: true,
		hideOn: [ 'tablet' ],
	},
};

/** Blocks whose height follows their text or that have their own height control. */
const NO_HEIGHT = [
	'core/paragraph',
	'core/heading',
	'core/list',
	'core/list-item',
	'core/button',
	'core/image',
	'core/spacer',
	'core/separator',
	'core/navigation-link',
	'core/navigation-submenu',
	'core/site-title',
	'core/site-tagline',
	'core/post-title',
	'core/post-date',
	'core/post-author',
	'core/post-terms',
	'core/read-more',
	'core/shortcode',
	'core/html',
	'core/freeform',
	'core/missing',
	'neco/heading',
	'neco/layer-item',
	'neco/compare-column',
	'neco/hero-slide',
	'neco/step',
	'neco/timeline-item',
	'neco/scroll-scene',
	'neco/pinned',
];

/**
 * Where the height of a block goes: its own attribute (WP-NECO blocks with a height
 * setting), core's "最小の高さ" when the block supports it, or else the block's size rules
 * (necoSize.base, printed by DeviceSizes).
 *
 * @param name Block name.
 */
export function heightTarget( name: string ): HeightTarget | null {
	if ( OWN_HEIGHT[ name ] ) {
		return OWN_HEIGHT[ name ];
	}
	if ( NO_HEIGHT.includes( name ) || ! name ) {
		return null;
	}
	if ( getBlockSupport( name, 'dimensions.minHeight' ) ) {
		return { path: [ 'style', 'dimensions', 'minHeight' ] };
	}
	return { path: [ 'necoSize', 'base', 'minHeight' ] };
}
