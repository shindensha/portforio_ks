/**
 * WP-NECO 360度ビューア (neco/panorama) — an equirectangular photo viewed with WebGL.
 * Saved markup holds the photo in a horizontally scrollable box (the fallback without
 * WebGL / JavaScript); the store draws the 360° view over it.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { MediaField } from '../shared/controls';
import metadata from './block.json';
import './style.css';

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( {
		style: { '--neco-pano-h': a.height } as any,
	} );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'パノラマ写真', 'wp-neco' ) }>
					<MediaField
						label={ __( '360度写真（横:縦 = 2:1）', 'wp-neco' ) }
						value={ { id: a.id, url: a.url } }
						onChange={ ( m ) =>
							setAttributes( {
								id: m?.id || 0,
								url: m?.url || '',
								alt: m?.alt || a.alt,
							} )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '代替テキスト', 'wp-neco' ) }
						value={ a.alt }
						onChange={ ( alt: string ) => setAttributes( { alt } ) }
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '高さ（例：60vh, 480px）', 'wp-neco' ) }
						value={ a.height }
						onChange={ ( height: string ) =>
							setAttributes( { height } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '最初に向く方向（度）', 'wp-neco' ) }
						min={ -180 }
						max={ 180 }
						value={ a.startYaw }
						onChange={ ( startYaw?: number ) =>
							setAttributes( { startYaw: startYaw ?? 0 } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'ゆっくり自動で回す', 'wp-neco' ) }
						help={ __(
							'動きを減らす設定の閲覧者や、操作中は止まります。',
							'wp-neco'
						) }
						checked={ a.autoRotate }
						onChange={ ( autoRotate: boolean ) =>
							setAttributes( { autoRotate } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<figure { ...blockProps }>
				<div className="neco-pano__view">
					{ a.url ? (
						<img src={ a.url } alt={ a.alt } />
					) : (
						<p className="neco-pano__empty">
							{ __(
								'右の設定で 360度写真（正距円筒図法）を選んでください。',
								'wp-neco'
							) }
						</p>
					) }
				</div>
				<RichText
					tagName="figcaption"
					className="neco-pano__caption"
					value={ a.caption }
					placeholder={ __( 'キャプション（任意）', 'wp-neco' ) }
					onChange={ ( caption: string ) =>
						setAttributes( { caption } )
					}
				/>
			</figure>
		</>
	);
}

function Save( { attributes: a }: any ) {
	if ( ! a.url ) {
		return null;
	}
	const blockProps = useBlockProps.save( {
		style: { '--neco-pano-h': a.height } as any,
		'data-wp-interactive': 'neco/panorama',
		'data-wp-context': JSON.stringify( {
			yaw: a.startYaw || 0,
			pitch: 0,
			fov: 75,
			auto: Boolean( a.autoRotate ),
			ready: false,
		} ),
		'data-wp-init': 'callbacks.init',
		'data-wp-class--is-neco-ready': 'context.ready',
	} );
	return (
		<figure { ...blockProps }>
			<div
				className="neco-pano__view"
				role="img"
				aria-label={ a.alt || __( '360度パノラマ', 'wp-neco' ) }
				aria-roledescription={ __( '360度パノラマ', 'wp-neco' ) }
				tabIndex={ 0 }
				data-wp-on--keydown="actions.keydown"
			>
				<img
					className={ `neco-pano__img${
						a.id ? ` wp-image-${ a.id }` : ''
					}` }
					src={ a.url }
					alt=""
				/>
			</div>
			<div
				className="neco-pano__controls"
				hidden
				data-wp-bind--hidden="!context.ready"
			>
				<button
					type="button"
					aria-label={ __( '拡大', 'wp-neco' ) }
					data-wp-on--click="actions.zoomIn"
				>
					+
				</button>
				<button
					type="button"
					aria-label={ __( '縮小', 'wp-neco' ) }
					data-wp-on--click="actions.zoomOut"
				>
					−
				</button>
				<button
					type="button"
					aria-label={ __( '最初の向きに戻す', 'wp-neco' ) }
					data-wp-on--click="actions.reset"
				>
					⟲
				</button>
			</div>
			{ a.caption && (
				<RichText.Content
					tagName="figcaption"
					className="neco-pano__caption"
					value={ a.caption }
				/>
			) }
		</figure>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
