/**
 * WP-NECO 画像＋文章ボックス (neco/image-text-box): a photo and a coloured text panel, side by
 * side or overlapping.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	FocalPointPicker,
	PanelBody,
	TextControl,
} from '@wordpress/components';
import metadata from './block.json';
import { FillControls, MediaField, useFields } from '../shared/controls';
import { colorCss, fill, fillCss, focal, media, num } from '../shared/design';
import { MotionPanel } from '../shared/motion-panel';
import { TextEdit, TextPanel, TextSave } from '../shared/text';
import './style.css';

function boxProps( a: any ) {
	const style: Record< string, string > = {
		'--neco-box-image-w': `${ num( a.imageWidth, 55, 20, 90 ) }%`,
		'--neco-box-image-h': `${ num( a.imageHeight, 440, 120, 1600 ) }px`,
		'--neco-box-panel-w': `${ num( a.panelWidth, 50, 20, 90 ) }%`,
		'--neco-box-overlap': `${ num( a.overlap, 12, 0, 60 ) }%`,
		'--neco-box-overlap-m': `${ num( a.mobileOverlap, 40, 0, 400 ) }px`,
		'--neco-box-offset': `${ num( a.panelOffset, 0, -400, 400 ) }px`,
		'--neco-box-gap': `${ num( a.gap, 32, 0, 200 ) }px`,
		'--neco-box-pad': `${ num( a.panelPadding, 48, 0, 200 ) }px`,
		'--neco-box-radius': `${ num( a.radius, 12, 0, 200 ) }px`,
	};
	const background = fillCss( fill( a.fill ) );
	if ( background ) {
		style[ '--neco-box-fill' ] = background;
	}
	const text = colorCss( a.textColor );
	if ( text ) {
		style[ '--neco-box-text' ] = text;
	}
	return {
		className: [
			`is-image-${ a.imageSide }`,
			`is-mobile-${ a.mobileOrder }`,
			`is-valign-${ a.verticalAlign }`,
			`has-text-${ a.textAlign }`,
			num( a.overlap, 12, 0, 60 ) > 0 ? 'is-overlapping' : '',
			a.imageOnTop ? 'is-image-on-top' : '',
			a.fullPanel ? 'is-full-panel' : '',
			a.shadow ? 'has-shadow' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style,
	};
}

function Media( { a }: { a: any } ) {
	const image = media( a.image );
	return (
		<figure className="neco-cover__media">
			{ image.url && (
				<img
					src={ image.url }
					alt={ image.alt }
					loading="lazy"
					decoding="async"
					style={ { objectPosition: focal( a.focalPoint ) } }
				/>
			) }
		</figure>
	);
}

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( boxProps( a ) );
	const image = media( a.image );
	const { set, range, select, toggle, ALIGN } = useFields( a, setAttributes );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '写真', 'wp-neco' ) }>
					<MediaField
						label={ __( '写真', 'wp-neco' ) }
						value={ a.image }
						onChange={ ( m ) =>
							setAttributes( { image: m ?? {} } )
						}
					/>
					{ image.url && (
						<>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '代替テキスト', 'wp-neco' ) }
								value={ image.alt }
								onChange={ ( alt: string ) =>
									setAttributes( {
										image: { ...a.image, alt },
									} )
								}
							/>
							<FocalPointPicker
								__nextHasNoMarginBottom
								label={ __( '焦点', 'wp-neco' ) }
								url={ image.url }
								value={ a.focalPoint }
								onChange={ set( 'focalPoint' ) }
							/>
						</>
					) }
					{ select( 'imageSide', __( 'PC の写真の位置', 'wp-neco' ), [
						{ value: 'left', label: __( '左', 'wp-neco' ) },
						{ value: 'right', label: __( '右', 'wp-neco' ) },
					] ) }
					{ range(
						'imageWidth',
						__( '写真の幅（%）', 'wp-neco' ),
						20,
						90,
						55
					) }
					{ range(
						'imageHeight',
						__( '写真の高さ（px）', 'wp-neco' ),
						120,
						1600,
						440
					) }
					{ range(
						'radius',
						__( '角丸（px）', 'wp-neco' ),
						0,
						200,
						12
					) }
					{ toggle( 'shadow', __( '影', 'wp-neco' ) ) }
				</PanelBody>
				<PanelBody
					title={ __( '文章パネル', 'wp-neco' ) }
					initialOpen={ false }
				>
					<FillControls
						label={ __( 'パネルの背景', 'wp-neco' ) }
						value={ a.fill }
						onChange={ set( 'fill' ) }
					/>
					{ toggle(
						'fullPanel',
						__( 'パネルを全幅の背景にする', 'wp-neco' ),
						__(
							'色付きの帯の上に写真を重ね、文章を写真の横に置きます。',
							'wp-neco'
						)
					) }
					{ ! a.fullPanel &&
						range(
							'panelWidth',
							__( 'PC のパネルの幅（%）', 'wp-neco' ),
							20,
							90,
							50
						) }
					{ ! a.fullPanel &&
						range(
							'overlap',
							__( '写真への重なり（%）', 'wp-neco' ),
							0,
							60,
							12,
							__( '0 のときは間隔を空けて並べます。', 'wp-neco' )
						) }
					{ ! a.fullPanel &&
						a.overlap === 0 &&
						range(
							'gap',
							__( '間隔（px）', 'wp-neco' ),
							0,
							200,
							32
						) }
					{ range(
						'panelOffset',
						__( 'PC のパネルの上下位置（px）', 'wp-neco' ),
						-400,
						400,
						0
					) }
					{ range(
						'mobileOverlap',
						__( 'スマホで写真に重ねる量（px）', 'wp-neco' ),
						0,
						400,
						40
					) }
					{ toggle(
						'imageOnTop',
						__( '写真を手前に表示', 'wp-neco' )
					) }
					{ range(
						'panelPadding',
						__( 'パネルの余白（px）', 'wp-neco' ),
						0,
						200,
						48
					) }
					{ select( 'verticalAlign', __( '縦の位置', 'wp-neco' ), [
						{ value: 'top', label: __( '上', 'wp-neco' ) },
						{ value: 'center', label: __( '中央', 'wp-neco' ) },
						{ value: 'bottom', label: __( '下', 'wp-neco' ) },
					] ) }
					{ select(
						'textAlign',
						__( '文字揃え', 'wp-neco' ),
						ALIGN
					) }
					{ select( 'mobileOrder', __( 'スマホの並び', 'wp-neco' ), [
						{
							value: 'image-first',
							label: __( '写真が上', 'wp-neco' ),
						},
						{
							value: 'text-first',
							label: __( '文章が上', 'wp-neco' ),
						},
					] ) }
				</PanelBody>
				<TextPanel attributes={ a } setAttributes={ setAttributes } />
				<MotionPanel
					attributes={ a }
					setAttributes={ setAttributes }
					blurReveal={ false }
				/>
			</InspectorControls>
			<div { ...blockProps }>
				<Media a={ a } />
				<div className="neco-cover__content">
					<div className="neco-box__panel">
						<TextEdit
							attributes={ a }
							setAttributes={ setAttributes }
						/>
					</div>
				</div>
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<div { ...useBlockProps.save( boxProps( a ) ) }>
			<Media a={ a } />
			<div className="neco-cover__content">
				<div className="neco-box__panel">
					<TextSave attributes={ a } />
				</div>
			</div>
		</div>
	);
}

registerBlockType(
	metadata as any,
	{
		edit: Edit,
		save: Save,
		example: {
			attributes: {
				heading: '写真と文章を重ねて。',
				body: '色付きのパネルで、伝えたいことを際立たせます。',
			},
		},
	} as any
);
