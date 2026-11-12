/**
 * WP-NECO ギャラリー (neco/gallery) — masonry, grid or a horizontal slider of images, with an
 * optional lightbox (view.ts). Without JavaScript every image links to its full size.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	Placeholder,
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { presetToCss } from '../container/shared';
import { MediaList, type ImageItem } from '../shared/media-list';
import metadata from './block.json';
import './style.css';

function props( a: any ) {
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

function Items( { a, editing }: { a: any; editing?: boolean } ) {
	const images: ImageItem[] = Array.isArray( a.images ) ? a.images : [];
	return (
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
							{ a.lightbox && ! editing ? (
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
	);
}

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( props( a ) );
	const images: ImageItem[] = Array.isArray( a.images ) ? a.images : [];
	const list = (
		<MediaList
			items={ images }
			onChange={ ( next ) => setAttributes( { images: next } ) }
		/>
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '画像', 'wp-neco' ) }>
					{ list }
				</PanelBody>
				<PanelBody title={ __( '並べ方', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'レイアウト', 'wp-neco' ) }
						value={ a.layout }
						options={ [
							{
								value: 'masonry',
								label: __( '石積み（Masonry）', 'wp-neco' ),
							},
							{
								value: 'grid',
								label: __( 'グリッド', 'wp-neco' ),
							},
							{
								value: 'slider',
								label: __( '横スライド', 'wp-neco' ),
							},
						] }
						onChange={ ( layout: string ) =>
							setAttributes( { layout } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '列数（PC）', 'wp-neco' ) }
						min={ 1 }
						max={ 6 }
						value={ a.columns }
						onChange={ ( columns?: number ) =>
							setAttributes( { columns: columns ?? 3 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '列数（スマホ）', 'wp-neco' ) }
						min={ 1 }
						max={ 3 }
						value={ a.columnsMobile }
						onChange={ ( columnsMobile?: number ) =>
							setAttributes( {
								columnsMobile: columnsMobile ?? 2,
							} )
						}
					/>
					{ a.layout !== 'masonry' && (
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '縦横比', 'wp-neco' ) }
							value={ a.ratio }
							options={ [
								'auto',
								'1/1',
								'4/3',
								'3/2',
								'16/9',
							].map( ( value ) => ( {
								value,
								label:
									value === 'auto'
										? __( '画像のまま', 'wp-neco' )
										: value.replace( '/', ':' ),
							} ) ) }
							onChange={ ( ratio: string ) =>
								setAttributes( { ratio } )
							}
						/>
					) }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'クリックで拡大表示', 'wp-neco' ) }
						checked={ a.lightbox }
						onChange={ ( lightbox: boolean ) =>
							setAttributes( { lightbox } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'キャプションを表示', 'wp-neco' ) }
						checked={ a.showCaptions }
						onChange={ ( showCaptions: boolean ) =>
							setAttributes( { showCaptions } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				{ images.length ? (
					<Items a={ a } editing />
				) : (
					<Placeholder
						icon="format-gallery"
						label={ __( 'WP-NECO ギャラリー', 'wp-neco' ) }
						instructions={ __(
							'メディアライブラリから画像を選んでください。',
							'wp-neco'
						) }
					>
						{ list }
					</Placeholder>
				) }
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<div { ...useBlockProps.save( props( a ) ) }>
			<Items a={ a } />
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
