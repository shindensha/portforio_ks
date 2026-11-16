/**
 * Values shared by the container's editor and saved markup.
 */

export type Device = 'base' | 'tablet' | 'mobile';
export type Ratios = Partial< Record< Device, number[] > >;

export interface ContainerAttributes {
	mode: 'grid' | 'flex';
	ratios: Ratios;
	gap: string;
	alignItems: 'stretch' | 'start' | 'center' | 'end';
	flexDirection: 'row' | 'column';
	flexWrap: boolean;
	justify: 'start' | 'center' | 'end' | 'space-between';
	bento: '' | 'a' | 'b' | 'c';
	rowMin: string;
	/** Width of each box in px (0 = columns from the ratios). */
	itemWidth?: number;
	/** What happens to the rest of a row: boxes grow, or stay at their width (left / centre). */
	itemFit?: 'fill' | 'start' | 'center';
	/** The first image of every box gets the same frame (cards made of groups or card blocks). */
	boxMedia?: boolean;
	boxMediaRatio?: string;
	boxMediaFit?: 'cover' | 'contain';
	boxMediaBg?: string;
	necoId?: string;
}

/**
 * Ratio to grid track. minmax(0, …) lets long words wrap instead of overflowing.
 * @param ratios
 */
export function template( ratios: number[] | undefined ): string | undefined {
	if ( ! ratios?.length ) {
		return undefined;
	}
	return ratios
		.map(
			( r ) =>
				`minmax(0, ${ Math.max(
					0.05,
					Math.round( r * 100 ) / 100
				) }fr)`
		)
		.join( ' ' );
}

/**
 * Ratios in effect for a device: mobile → tablet → base, like the rest of WP-NECO.
 * @param ratios
 * @param device
 */
export function ratiosFor( ratios: Ratios, device: Device ): number[] {
	const order: Record< Device, Device[] > = {
		base: [ 'base' ],
		tablet: [ 'tablet', 'base' ],
		mobile: [ 'mobile', 'tablet', 'base' ],
	};
	for ( const candidate of order[ device ] ) {
		if ( ratios?.[ candidate ]?.length ) {
			return ratios[ candidate ] as number[];
		}
	}
	return [ 1 ];
}

export function presetToCss( value: string ): string {
	const match = /^var:(preset|custom)\|([a-z0-9-]+)\|([a-z0-9-]+)$/.exec(
		value || ''
	);
	if ( ! match ) {
		return value;
	}
	// WordPress writes slugs such as "2xl" as "2-xl" in CSS variable names.
	const slug = match[ 3 ].replace( /([0-9])([a-z])/g, '$1-$2' );
	return `var(--wp--${ match[ 1 ] }--${ match[ 2 ] }--${ slug })`;
}

export function classesAndStyle( attributes: ContainerAttributes ): {
	className: string;
	style: Record< string, string >;
} {
	const classes = [
		`is-mode-${ attributes.mode }`,
		`is-align-${ attributes.alignItems }`,
	];
	const style: Record< string, string > = {};
	if ( attributes.gap ) {
		style[ '--neco-gap' ] = presetToCss( attributes.gap );
	}
	if ( attributes.mode === 'grid' ) {
		if ( ! attributes.bento && ( attributes.itemWidth ?? 0 ) > 0 ) {
			// As many boxes of this width as fit; the number of columns follows the screen.
			const w = `min(100%, ${ Math.round(
				attributes.itemWidth as number
			) }px)`;
			const fit = attributes.itemFit ?? 'fill';
			classes.push( 'is-item-width', `is-items-${ fit }` );
			style[ '--neco-cols-base' ] =
				fit === 'fill'
					? `repeat(auto-fill, minmax(${ w }, 1fr))`
					: // auto-fit: empty tracks collapse, so a short row really is centred.
					  `repeat(auto-fit, ${ w })`;
		} else if ( attributes.bento ) {
			classes.push( `is-bento-${ attributes.bento }` );
			if ( attributes.rowMin ) {
				style[ '--neco-row-min' ] = attributes.rowMin;
			}
		} else {
			( [ 'base', 'tablet', 'mobile' ] as Device[] ).forEach(
				( device ) => {
					const value = template( attributes.ratios?.[ device ] );
					if ( value ) {
						style[ `--neco-cols-${ device }` ] = value;
					}
				}
			);
		}
	} else {
		classes.push(
			`is-direction-${ attributes.flexDirection }`,
			attributes.flexWrap ? 'is-wrap' : 'is-nowrap',
			`is-justify-${ attributes.justify }`
		);
	}
	if ( attributes.boxMedia ) {
		classes.push( 'has-box-media' );
		const ratio = attributes.boxMediaRatio ?? '4/3';
		// "元の比率" has no frame; the whole image needs one, so 4:3 is used then.
		let frame = ratio.replace( '/', ' / ' );
		if ( ratio === 'auto' ) {
			frame = attributes.boxMediaFit === 'cover' ? 'auto' : '4 / 3';
		}
		style[ '--neco-box-ratio' ] = frame;
		style[ '--neco-box-fit' ] = attributes.boxMediaFit ?? 'contain';
		if ( attributes.boxMediaBg ) {
			style[ '--neco-box-bg' ] = attributes.boxMediaBg;
		}
	}
	return { className: classes.join( ' ' ), style };
}

export function parseRatios( text: string ): number[] | null {
	const parts = text
		.split( /[:：,，\s]+/ )
		.map( ( part ) => part.trim() )
		.filter( Boolean )
		.map( Number );
	if (
		! parts.length ||
		parts.length > 6 ||
		parts.some( ( n ) => ! Number.isFinite( n ) || n <= 0 || n > 12 )
	) {
		return null;
	}
	return parts;
}

export function formatRatios( ratios: number[] ): string {
	return ratios
		.map( ( r ) => String( Math.round( r * 100 ) / 100 ) )
		.join( ':' );
}
