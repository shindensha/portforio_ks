/**
 * WP-NECO シェイプカバー (neco/shaped-cover).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	FocalPointPicker,
	PanelBody,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import metadata from './block.json';
import { Background, Save, coverProps } from './cover';
import {
	ColorField,
	FillControls,
	MediaField,
	ShapeControls,
	SpacingControls,
	useFields,
} from '../shared/controls';
import { media } from '../shared/design';
import { MotionPanel } from '../shared/motion-panel';
import { TextEdit, TextPanel } from '../shared/text';
import './style.css';
import './editor.css';

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( coverProps( a ) );
	const fg = media( a.foreground );
	const bg = media( a.background );
	const hasMedia = a.layout === 'image-text' && !! fg.url;
	const { set, range, select, ALIGN } = useFields( a, setAttributes );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '背景', 'wp-neco' ) }>
					{ select( 'backgroundType', __( '背景', 'wp-neco' ), [
						{ value: 'image', label: __( '画像', 'wp-neco' ) },
						{
							value: 'video',
							label: __(
								'動画（短く軽い MP4/WebM を推奨）',
								'wp-neco'
							),
						},
						{ value: 'none', label: __( '色だけ', 'wp-neco' ) },
					] ) }
					{ a.backgroundType !== 'none' && (
						<MediaField
							label={
								a.backgroundType === 'video'
									? __( '背景動画', 'wp-neco' )
									: __( '背景画像', 'wp-neco' )
							}
							allowedTypes={ [ a.backgroundType ] }
							value={ a.background }
							onChange={ ( m ) =>
								setAttributes( { background: m ?? {} } )
							}
						/>
					) }
					{ a.backgroundType === 'video' && (
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'ポスター画像の URL', 'wp-neco' ) }
							value={ a.videoPoster }
							onChange={ set( 'videoPoster' ) }
						/>
					) }
					{ a.backgroundType === 'image' && bg.url && (
						<>
							<FocalPointPicker
								__nextHasNoMarginBottom
								label={ __( '焦点', 'wp-neco' ) }
								url={ bg.url }
								value={ a.focalPoint }
								onChange={ set( 'focalPoint' ) }
							/>
							{ select(
								'fixedBackground',
								__( '背景の固定', 'wp-neco' ),
								[
									{
										value: 'none',
										label: __( '固定しない', 'wp-neco' ),
									},
									{
										value: 'desktop',
										label: __( 'PC だけ固定', 'wp-neco' ),
									},
									{
										value: 'all',
										label: __(
											'PC・スマホとも固定',
											'wp-neco'
										),
									},
								]
							) }
						</>
					) }
					{ range(
						'backgroundBlur',
						__( '背景のぼかし', 'wp-neco' ),
						0,
						40,
						0
					) }
					<FillControls
						label={ __( '背景色', 'wp-neco' ) }
						value={ a.fill }
						onChange={ set( 'fill' ) }
					/>
					<ColorField
						label={ __( 'オーバーレイの色', 'wp-neco' ) }
						value={ a.overlayColor }
						onChange={ set( 'overlayColor' ) }
					/>
					{ range(
						'overlayOpacity',
						__( 'オーバーレイの濃さ（%）', 'wp-neco' ),
						0,
						100,
						45
					) }
				</PanelBody>
				<PanelBody
					title={ __( '写真と配置', 'wp-neco' ) }
					initialOpen={ false }
				>
					{ select( 'layout', __( '表示', 'wp-neco' ), [
						{
							value: 'image-text',
							label: __( '写真＋文字', 'wp-neco' ),
						},
						{
							value: 'text-only',
							label: __( '文字のみ', 'wp-neco' ),
						},
					] ) }
					{ a.layout === 'image-text' && (
						<>
							<MediaField
								label={ __( '写真', 'wp-neco' ) }
								value={ a.foreground }
								onChange={ ( m ) =>
									setAttributes( { foreground: m ?? {} } )
								}
							/>
							{ fg.url && (
								<TextControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __(
										'写真の代替テキスト',
										'wp-neco'
									) }
									value={ fg.alt }
									onChange={ ( alt: string ) =>
										setAttributes( {
											foreground: {
												...a.foreground,
												alt,
											},
										} )
									}
								/>
							) }
							{ select(
								'imageSide',
								__( 'PC の写真の位置', 'wp-neco' ),
								[
									{
										value: 'left',
										label: __( '左', 'wp-neco' ),
									},
									{
										value: 'right',
										label: __( '右', 'wp-neco' ),
									},
								]
							) }
							{ select(
								'mobileOrder',
								__( 'スマホの並び', 'wp-neco' ),
								[
									{
										value: 'image-first',
										label: __( '写真が上', 'wp-neco' ),
									},
									{
										value: 'text-first',
										label: __( '文字が上', 'wp-neco' ),
									},
								]
							) }
							{ range(
								'mediaWidth',
								__( '写真の幅（%）', 'wp-neco' ),
								20,
								80,
								50
							) }
							{ range(
								'foregroundRadius',
								__( '写真の角丸（px）', 'wp-neco' ),
								0,
								200,
								16
							) }
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __( '写真の影', 'wp-neco' ) }
								checked={ a.foregroundShadow }
								onChange={ set( 'foregroundShadow' ) }
							/>
						</>
					) }
					{ range(
						'gap',
						__( '写真と文字の間隔（px）', 'wp-neco' ),
						0,
						400,
						56
					) }
					{ range(
						'contentWidth',
						__( '内容の最大幅（px）', 'wp-neco' ),
						320,
						2400,
						1200
					) }
					{ range(
						'minHeight',
						__( '最小の高さ（px）', 'wp-neco' ),
						0,
						2000,
						560
					) }
					{ range(
						'mobileMinHeight',
						__( 'スマホの最小の高さ（0 で自動）', 'wp-neco' ),
						0,
						2000,
						0
					) }
					{ select( 'verticalAlign', __( '縦の位置', 'wp-neco' ), [
						{ value: 'top', label: __( '上', 'wp-neco' ) },
						{ value: 'center', label: __( '中央', 'wp-neco' ) },
						{ value: 'bottom', label: __( '下', 'wp-neco' ) },
					] ) }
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
				<MotionPanel attributes={ a } setAttributes={ setAttributes } />
			</InspectorControls>
			<section { ...blockProps }>
				<Background attributes={ a } />
				<div className="neco-shaped__inner neco-cover__inner">
					{ hasMedia && (
						<figure className="neco-cover__media">
							<img src={ fg.url } alt={ fg.alt } />
						</figure>
					) }
					<div className="neco-cover__content">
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

registerBlockType(
	metadata as any,
	{
		edit: Edit,
		save: ( { attributes }: any ) => (
			<Save
				attributes={ attributes }
				blockProps={ useBlockProps.save( coverProps( attributes ) ) }
			/>
		),
		example: {
			attributes: {
				heading: '心を動かす、印象的な一枚を。',
				body: '背景と写真、そして言葉を重ねて、奥行きのあるカバーを作成できます。',
				layout: 'text-only',
				minHeight: 320,
			},
		},
	} as any
);
