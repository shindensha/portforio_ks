/**
 * Earlier saved forms of the gallery, so galleries made before the rebuild stay valid and move
 * to the new attributes when opened.
 *
 * v1 (until 2026-11): images were always cut to fill (object-fit: cover), the slider showed
 * "columns + 0.35" images. A chosen aspect ratio keeps cutting (fit: cover); the slider no longer
 * peeks.
 */
import { useBlockProps } from '@wordpress/block-editor';
import { presetToCss } from '../container/shared';
import type { ImageItem } from '../shared/media-list';

const v1Attributes = {
	images: { type: 'array', default: [], items: { type: 'object' } },
	layout: {
		type: 'string',
		enum: [ 'masonry', 'grid', 'slider' ],
		default: 'masonry',
	},
	columns: { type: 'number', default: 3 },
	columnsMobile: { type: 'number', default: 2 },
	gap: { type: 'string', default: 'var:preset|spacing|s' },
	lightbox: { type: 'boolean', default: true },
	showCaptions: { type: 'boolean', default: true },
	ratio: {
		type: 'string',
		enum: [ 'auto', '1/1', '4/3', '3/2', '16/9' ],
		default: 'auto',
	},
};

function v1Props( a: any ) {
	return {
		className: [
			`is-layout-${ a.layout }`,
			a.lightbox ? 'has-lightbox' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style: {
			'--neco-gallery-columns': String( a.columns ),
			'--neco-gallery-columns-mobile': String( a.columnsMobile ),
			'--neco-gallery-gap': presetToCss( a.gap ),
			...( a.ratio !== 'auto'
				? { '--neco-gallery-ratio': a.ratio.replace( '/', ' / ' ) }
				: {} ),
		} as Record< string, string >,
	};
}

function V1Save( { attributes: a }: any ) {
	const images: ImageItem[] = Array.isArray( a.images ) ? a.images : [];
	return (
		<div { ...useBlockProps.save( v1Props( a ) ) }>
			<ul
				className="neco-gallery__list"
				aria-label={
					a.layout === 'slider'
						? '画像の一覧（横にスクロールできます）'
						: undefined
				}
				tabIndex={ a.layout === 'slider' ? 0 : undefined }
			>
				{ images.map( ( image, i ) => {
					const img = (
						<img
							src={ image.url }
							alt={ image.alt }
							width={ image.width || undefined }
							height={ image.height || undefined }
							loading="lazy"
							className={
								image.id ? `wp-image-${ image.id }` : undefined
							}
						/>
					);
					return (
						<li
							className="neco-gallery__item"
							key={ `${ image.id }-${ i }` }
						>
							<figure className="neco-gallery__figure">
								{ a.lightbox ? (
									<a
										className="neco-gallery__link"
										href={ image.full || image.url }
										data-neco-index={ i }
									>
										{ img }
									</a>
								) : (
									img
								) }
								{ a.showCaptions && image.caption && (
									<figcaption className="neco-gallery__caption">
										{ image.caption }
									</figcaption>
								) }
							</figure>
						</li>
					);
				} ) }
			</ul>
		</div>
	);
}

export const deprecated = [
	{
		attributes: v1Attributes,
		supports: {
			interactivity: true,
			anchor: true,
			html: false,
			align: [ 'wide', 'full' ],
			spacing: { margin: true, padding: true },
		},
		save: V1Save,
		migrate: ( a: any ) => ( {
			...a,
			// A chosen aspect ratio cut the images to fill: keep that look.
			fit: a.ratio && a.ratio !== 'auto' ? 'cover' : 'contain',
			peek: false,
		} ),
	},
];
