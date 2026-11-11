/**
 * WP-NECO スプリット (neco/split-cover): image and text side by side, edge to edge.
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
import {
	FillControls,
	MediaField,
	ShapeControls,
	SpacingControls,
	useFields,
} from '../shared/controls';
import {
	colorCss,
	fill,
	fillCss,
	focal,
	media,
	num,
	shape,
	shapeClasses,
	shapeVars,
	spacingVars,
} from '../shared/design';
import { MotionPanel } from '../shared/motion-panel';
import { TextEdit, TextPanel, TextSave } from '../shared/text';
import './style.css';

function splitProps( a: any ) {
	const top = shape( a.topShape );
	const bottom = shape( a.bottomShape );
	const spacing = spacingVars( a.spacing );
	const style: Record< string, string > = {
		...shapeVars( top, bottom ),
		...spacing,
		'--neco-split-media': `${ num( a.mediaWidth, 50, 20, 80 ) }%`,
		'--neco-split-min-h': `${ num( a.minHeight, 520, 0, 2000 ) }px`,
		'--neco-split-image-hm': `${ num(
			a.mobileImageHeight,
			280,
			80,
			1200
		) }px`,
		'--neco-pad': `${ num( a.textPadding, 64, 0, 300 ) }px`,
	};
	const background = fillCss( fill( a.fill ) );
	if ( background ) {
		style[ '--neco-split-fill' ] = background;
	}
	const text = colorCss( a.textColor );
	if ( text ) {
		style[ '--neco-split-text' ] = text;
	}
	return {
		className: [
			'neco-shaped',
			...shapeClasses( top, bottom ),
			Object.keys( spacing ).length ? 'has-spacing' : '',
			`is-image-${ a.imageSide }`,
			`is-mobile-${ a.mobileOrder }`,
			`is-valign-${ a.verticalAlign }`,
			`has-text-${ a.textAlign }`,
			`has-mobile-text-${ a.mobileTextAlign }`,
			a.writingMode === 'vertical-rl' ? 'is-vertical' : '',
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
	const blockProps = useBlockProps( splitProps( a ) );
	const image = media( a.image );
	const { set, range, select, ALIGN } = useFields( a, setAttributes );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '画像と配置', 'wp-neco' ) }>
					<MediaField
						label={ __( '画像', 'wp-neco' ) }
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
					{ select( 'imageSide', __( 'PC の画像の位置', 'wp-neco' ), [
						{ value: 'left', label: __( '左', 'wp-neco' ) },
						{ value: 'right', label: __( '右', 'wp-neco' ) },
					] ) }
					{ select( 'mobileOrder', __( 'スマホの並び', 'wp-neco' ), [
						{
							value: 'image-first',
							label: __( '画像が上', 'wp-neco' ),
						},
						{
							value: 'text-first',
							label: __( '文字が上', 'wp-neco' ),
						},
					] ) }
					{ range(
						'mediaWidth',
						__( '画像の幅（%）', 'wp-neco' ),
						20,
						80,
						50
					) }
					{ range(
						'minHeight',
						__( '最小の高さ（px）', 'wp-neco' ),
						0,
						2000,
						520
					) }
					{ range(
						'mobileImageHeight',
						__( 'スマホの画像の高さ（px）', 'wp-neco' ),
						80,
						1200,
						280
					) }
					{ range(
						'textPadding',
						__( '文字の余白（px）', 'wp-neco' ),
						0,
						300,
						64
					) }
					{ select(
						'verticalAlign',
						__( '文字の縦位置', 'wp-neco' ),
						[
							{ value: 'top', label: __( '上', 'wp-neco' ) },
							{ value: 'center', label: __( '中央', 'wp-neco' ) },
							{ value: 'bottom', label: __( '下', 'wp-neco' ) },
						]
					) }
					{ select(
						'textAlign',
						__( '文字揃え（PC）', 'wp-neco' ),
						ALIGN
					) }
					{ select(
						'mobileTextAlign',
						__( '文字揃え（スマホ）', 'wp-neco' ),
						ALIGN
					) }
					{ select( 'writingMode', __( '書字方向', 'wp-neco' ), [
						{
							value: 'horizontal-tb',
							label: __( '横書き', 'wp-neco' ),
						},
						{
							value: 'vertical-rl',
							label: __( '縦書き', 'wp-neco' ),
						},
					] ) }
					<FillControls
						label={ __( '文字側の背景', 'wp-neco' ) }
						value={ a.fill }
						onChange={ set( 'fill' ) }
					/>
				</PanelBody>
				<TextPanel attributes={ a } setAttributes={ setAttributes } />
				<PanelBody
					title={ __( '境界の形と間隔', 'wp-neco' ) }
					initialOpen={ false }
				>
					<ShapeControls
						label={ __( '上端', 'wp-neco' ) }
						value={ a.topShape }
						onChange={ set( 'topShape' ) }
					/>
					<ShapeControls
						label={ __( '下端', 'wp-neco' ) }
						value={ a.bottomShape }
						onChange={ set( 'bottomShape' ) }
					/>
					<SpacingControls
						value={ a.spacing }
						onChange={ set( 'spacing' ) }
					/>
				</PanelBody>
				<MotionPanel
					attributes={ a }
					setAttributes={ setAttributes }
					blurReveal={ false }
				/>
			</InspectorControls>
			<section { ...blockProps }>
				<Media a={ a } />
				<div className="neco-cover__content">
					<div className="neco-split__text">
						<TextEdit
							attributes={ a }
							setAttributes={ setAttributes }
						/>
					</div>
				</div>
			</section>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<section { ...useBlockProps.save( splitProps( a ) ) }>
			<Media a={ a } />
			<div className="neco-cover__content">
				<div className="neco-split__text">
					<TextSave attributes={ a } />
				</div>
			</div>
		</section>
	);
}

registerBlockType(
	metadata as any,
	{
		edit: Edit,
		save: Save,
		example: {
			attributes: {
				heading: '画像と言葉を半分ずつ。',
				body: '隙間なく並べて、印象を強く残します。',
			},
		},
	} as any
);
