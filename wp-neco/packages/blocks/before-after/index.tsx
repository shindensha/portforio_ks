/**
 * WP-NECO ビフォーアフター (neco/before-after) — two images on top of each other and a handle
 * to compare them. The handle is a native range input (keyboard and screen readers work);
 * without JavaScript both images are shown one after another.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { MediaField } from '../shared/controls';
import metadata from './block.json';
import './style.css';

function Figure( { a }: { a: any } ) {
	return (
		<>
			<figure className="neco-ba__before">
				{ a.beforeUrl && (
					<img
						src={ a.beforeUrl }
						alt={ a.beforeAlt }
						className={
							a.beforeId ? `wp-image-${ a.beforeId }` : undefined
						}
					/>
				) }
				{ a.beforeLabel && (
					<figcaption className="neco-ba__label">
						{ a.beforeLabel }
					</figcaption>
				) }
			</figure>
			<figure className="neco-ba__after">
				{ a.afterUrl && (
					<img
						src={ a.afterUrl }
						alt={ a.afterAlt }
						className={
							a.afterId ? `wp-image-${ a.afterId }` : undefined
						}
					/>
				) }
				{ a.afterLabel && (
					<figcaption className="neco-ba__label">
						{ a.afterLabel }
					</figcaption>
				) }
			</figure>
		</>
	);
}

function props( a: any ) {
	return {
		className: `is-${ a.orientation }`,
		style: { '--neco-ba-pos': `${ a.position }%` } as Record<
			string,
			string
		>,
		'data-neco-ba': String( a.position ),
	};
}

function Edit( { attributes: a, setAttributes }: any ) {
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '画像', 'wp-neco' ) }>
					<MediaField
						label={ __( 'ビフォー（下に置く画像）', 'wp-neco' ) }
						value={ { id: a.beforeId, url: a.beforeUrl } }
						onChange={ ( m ) =>
							setAttributes( {
								beforeId: m?.id || 0,
								beforeUrl: m?.url || '',
								beforeAlt: m?.alt || '',
							} )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ビフォーの代替テキスト', 'wp-neco' ) }
						value={ a.beforeAlt }
						onChange={ ( beforeAlt: string ) =>
							setAttributes( { beforeAlt } )
						}
					/>
					<MediaField
						label={ __( 'アフター（上に重ねる画像）', 'wp-neco' ) }
						value={ { id: a.afterId, url: a.afterUrl } }
						onChange={ ( m ) =>
							setAttributes( {
								afterId: m?.id || 0,
								afterUrl: m?.url || '',
								afterAlt: m?.alt || '',
							} )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'アフターの代替テキスト', 'wp-neco' ) }
						value={ a.afterAlt }
						onChange={ ( afterAlt: string ) =>
							setAttributes( { afterAlt } )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( '表示', 'wp-neco' ) }>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ビフォーのラベル', 'wp-neco' ) }
						value={ a.beforeLabel }
						onChange={ ( beforeLabel: string ) =>
							setAttributes( { beforeLabel } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'アフターのラベル', 'wp-neco' ) }
						value={ a.afterLabel }
						onChange={ ( afterLabel: string ) =>
							setAttributes( { afterLabel } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '最初の位置（%）', 'wp-neco' ) }
						min={ 0 }
						max={ 100 }
						value={ a.position }
						onChange={ ( position?: number ) =>
							setAttributes( { position: position ?? 50 } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '動かす向き', 'wp-neco' ) }
						value={ a.orientation }
						options={ [
							{
								value: 'horizontal',
								label: __( '左右', 'wp-neco' ),
							},
							{
								value: 'vertical',
								label: __( '上下', 'wp-neco' ),
							},
						] }
						onChange={ ( orientation: string ) =>
							setAttributes( { orientation } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div
				{ ...useBlockProps( {
					...props( a ),
					className: `${ props( a ).className } is-neco-ready`,
				} ) }
			>
				<Figure a={ a } />
				<span className="neco-ba__handle" aria-hidden="true" />
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<div { ...useBlockProps.save( props( a ) ) }>
			<Figure a={ a } />
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
