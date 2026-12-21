/**
 * Headings of the editor blocks for the 目次 preview (the public page reads the rendered HTML).
 */
export interface TocItem {
	level: number;
	text: string;
}

const EXCLUDE = 'neco-toc-exclude';

function plain( html: unknown ): string {
	return String( html ?? '' )
		.replace( /<[^>]*>/g, '' )
		.replace( /&nbsp;/g, ' ' )
		.replace( /&amp;/g, '&' )
		.replace( /&lt;/g, '<' )
		.replace( /&gt;/g, '>' )
		.replace( /\s+/g, ' ' )
		.trim();
}

/**
 * Headings (core/heading and neco/heading) in document order, h2 … maxLevel.
 * @param blocks
 * @param maxLevel
 */
export function collectHeadings( blocks: any[], maxLevel: number ): TocItem[] {
	const out: TocItem[] = [];
	const walk = ( list: any[] ) => {
		for ( const block of list || [] ) {
			if (
				block?.name === 'core/heading' ||
				block?.name === 'neco/heading'
			) {
				const level = Number( block.attributes?.level ) || 2;
				const classes = String( block.attributes?.className || '' )
					.split( /\s+/ )
					.filter( Boolean );
				const text = plain( block.attributes?.content );
				if (
					level >= 2 &&
					level <= maxLevel &&
					text &&
					! classes.includes( EXCLUDE )
				) {
					out.push( { level, text } );
				}
			}
			walk( block?.innerBlocks || [] );
		}
	};
	walk( blocks );
	return out;
}

/**
 * Numbers like the public list: 1 / 1-1 / 1-1-1 (relative to the shallowest level).
 * @param items
 */
export function numberItems( items: TocItem[] ): string[] {
	const counters: number[] = [];
	const stack: number[] = [];
	return items.map( ( item ) => {
		// Same nesting as the public list (Toc::list_html()): the first level stays the outer list.
		while ( stack.length > 1 && item.level < stack[ stack.length - 1 ] ) {
			stack.pop();
			counters.pop();
		}
		if ( ! stack.length || item.level > stack[ stack.length - 1 ] ) {
			stack.push( item.level );
			counters.push( 1 );
		} else {
			counters[ counters.length - 1 ]++;
		}
		return counters.join( '-' );
	} );
}
