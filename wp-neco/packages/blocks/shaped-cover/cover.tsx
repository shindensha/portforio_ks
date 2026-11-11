/**
 * WP-NECO シェイプカバー — values shared by save() and the editor so both render the same
 * markup. Save format v1: changes to the saved HTML need a deprecation entry.
 */
import { TextSave } from '../shared/text';

export { focal };
import {
	focal,
	colorCss,
	fill,
	fillCss,
	media,
	num,
	shape,
	shapeClasses,
	shapeVars,
	spacingVars,
} from '../shared/design';

export function coverProps( a: any ) {
	const top = shape( a.topShape );
	const bottom = shape( a.bottomShape );
	const bg = media( a.background );
	const spacing = spacingVars( a.spacing );
	const style: Record< string, string > = {
		...shapeVars( top, bottom ),
		...spacing,
		'--neco-cover-min-h': `${ num( a.minHeight, 560, 0, 2000 ) }px`,
		'--neco-cover-width': `${ num( a.contentWidth, 1200, 320, 2400 ) }px`,
		'--neco-cover-gap': `${ num( a.gap, 56, 0, 400 ) }px`,
		'--neco-cover-media': `${ num( a.mediaWidth, 50, 20, 80 ) }%`,
		'--neco-cover-overlay': colorCss( a.overlayColor, 'transparent' ),
		'--neco-cover-overlay-o': String(
			num( a.overlayOpacity, 45, 0, 100 ) / 100
		),
		'--neco-cover-radius': `${ num( a.foregroundRadius, 16, 0, 200 ) }px`,
	};
	const background = fillCss( fill( a.fill ) );
	if ( background ) {
		style[ '--neco-cover-fill' ] = background;
	}
	const text = colorCss( a.textColor );
	if ( text ) {
		style[ '--neco-cover-text' ] = text;
	}
	if ( a.mobileMinHeight ) {
		style[ '--neco-cover-min-hm' ] = `${ num(
			a.mobileMinHeight,
			0,
			0,
			2000
		) }px`;
	}
	if ( a.backgroundBlur ) {
		style[ '--neco-cover-blur' ] = `${ num(
			a.backgroundBlur,
			0,
			0,
			40
		) }px`;
	}
	const fixed =
		a.backgroundType === 'image' && bg.url && a.fixedBackground !== 'none';
	if ( fixed ) {
		style[ '--neco-cover-image' ] = `url("${ bg.url.replace(
			/"/g,
			'%22'
		) }")`;
		style[ '--neco-cover-pos' ] = focal( a.focalPoint );
	}
	const hasMedia = a.layout === 'image-text' && !! media( a.foreground ).url;
	return {
		className: [
			'neco-shaped',
			...shapeClasses( top, bottom ),
			Object.keys( spacing ).length ? 'has-spacing' : '',
			hasMedia ? `has-media is-image-${ a.imageSide }` : 'is-text-only',
			`is-mobile-${ a.mobileOrder }`,
			`is-valign-${ a.verticalAlign }`,
			`has-text-${ a.textAlign }`,
			`has-mobile-text-${ a.mobileTextAlign }`,
			a.writingMode === 'vertical-rl' ? 'is-vertical' : '',
			a.foregroundShadow ? 'has-media-shadow' : '',
			fixed ? `is-bg-fixed-${ a.fixedBackground }` : '',
			a.backgroundBlur ? 'has-bg-blur' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style,
	};
}

export function Background( { attributes: a }: { attributes: any } ) {
	const bg = media( a.background );
	const fixed =
		a.backgroundType === 'image' && bg.url && a.fixedBackground !== 'none';
	let inner = null;
	if ( a.backgroundType === 'image' && bg.url && ! fixed ) {
		inner = (
			<img
				className="neco-cover__bg-media"
				src={ bg.url }
				alt=""
				loading="lazy"
				decoding="async"
				style={ { objectPosition: focal( a.focalPoint ) } }
			/>
		);
	} else if ( a.backgroundType === 'video' && bg.url ) {
		const poster = media( { url: a.videoPoster } ).url;
		inner = (
			<video
				className="neco-cover__bg-media"
				src={ bg.url }
				poster={ poster || undefined }
				autoPlay
				muted
				loop
				playsInline
				preload="metadata"
				style={ { objectPosition: focal( a.focalPoint ) } }
			/>
		);
	}
	return (
		<>
			<div className="neco-cover__bg" aria-hidden="true">
				{ inner }
			</div>
			<span className="neco-cover__overlay" aria-hidden="true" />
		</>
	);
}

export function Save( {
	attributes: a,
	blockProps,
}: {
	attributes: any;
	blockProps: any;
} ) {
	const fg = media( a.foreground );
	const hasMedia = a.layout === 'image-text' && !! fg.url;
	return (
		<section { ...blockProps }>
			<Background attributes={ a } />
			<div className="neco-shaped__inner neco-cover__inner">
				{ hasMedia && (
					<figure className="neco-cover__media">
						<img
							src={ fg.url }
							alt={ fg.alt }
							loading="lazy"
							decoding="async"
						/>
					</figure>
				) }
				<div className="neco-cover__content">
					<TextSave attributes={ a } />
				</div>
			</div>
		</section>
	);
}
