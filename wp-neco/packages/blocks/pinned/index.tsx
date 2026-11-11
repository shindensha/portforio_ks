/**
 * WP-NECO ピン止め (neco/pinned). The scene (enter, middle, exit while the stage stays on
 * screen) is the Motion effect scroll.pin; without Motion the block is an ordinary full-screen
 * section.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	FocalPointPicker,
	Notice,
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useEffect } from '@wordpress/element';
import metadata from './block.json';
import {
	ColorField,
	FillControls,
	MediaField,
	useFields,
} from '../shared/controls';
import { colorCss, fill, fillCss, focal, media, num } from '../shared/design';
import { getFx, motionActive, setFx } from '../shared/fx';
import { TextEdit, TextPanel, TextSave } from '../shared/text';
import './style.css';
import './editor.css';

export const PIN_DEFAULT = {
	effect: 'scroll.pin',
	params: {
		distance: 240,
		distanceMobile: 160,
		pinOnMobile: true,
		enter: 'fade',
		enterRatio: 20,
		middle: 'stay',
		middleRatio: 60,
		exit: 'fade',
		exitRatio: 20,
		strength: 50,
		mediaOnly: false,
	},
};

const EDGE = [
	{ value: 'none', label: __( 'なし', 'wp-neco' ) },
	{ value: 'fade', label: __( 'フェード', 'wp-neco' ) },
	{ value: 'zoom-in', label: __( '拡大しながら', 'wp-neco' ) },
	{ value: 'zoom-out', label: __( '縮小しながら', 'wp-neco' ) },
	{ value: 'up', label: __( '下から上へ', 'wp-neco' ) },
	{ value: 'down', label: __( '上から下へ', 'wp-neco' ) },
	{ value: 'left', label: __( '右から左へ', 'wp-neco' ) },
	{ value: 'right', label: __( '左から右へ', 'wp-neco' ) },
	{ value: 'blur', label: __( 'ぼかし', 'wp-neco' ) },
];

const MIDDLE = [
	{ value: 'stay', label: __( 'そのまま留まる', 'wp-neco' ) },
	{ value: 'zoom-in', label: __( '拡大', 'wp-neco' ) },
	{ value: 'zoom-out', label: __( '縮小', 'wp-neco' ) },
	{ value: 'up', label: __( '上へ移動', 'wp-neco' ) },
	{ value: 'down', label: __( '下へ移動', 'wp-neco' ) },
	{ value: 'left', label: __( '左へ移動', 'wp-neco' ) },
	{ value: 'right', label: __( '右へ移動', 'wp-neco' ) },
	{ value: 'rotate', label: __( '回転', 'wp-neco' ) },
	{ value: 'blur', label: __( 'ぼかす', 'wp-neco' ) },
];

function pinnedProps( a: any ) {
	const style: Record< string, string > = {
		'--neco-pinned-width': `${ num( a.contentWidth, 960, 320, 2400 ) }px`,
		'--neco-pinned-overlay': colorCss( a.overlayColor, 'transparent' ),
		'--neco-pinned-overlay-o': String(
			num( a.overlayOpacity, 35, 0, 100 ) / 100
		),
	};
	const background = fillCss( fill( a.fill ) );
	if ( background ) {
		style[ '--neco-pinned-fill' ] = background;
	}
	const text = colorCss( a.textColor );
	if ( text ) {
		style[ '--neco-pinned-text' ] = text;
	}
	return {
		className: [
			`is-mode-${ a.contentMode }`,
			`has-text-${ a.textAlign }`,
			`is-valign-${ a.verticalAlign }`,
			a.writingMode === 'vertical-rl' ? 'is-vertical' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style,
	};
}

function Stage( { a, children }: { a: any; children?: any } ) {
	const image = media( a.image );
	return (
		<div className="neco-pinned__stage">
			{ a.contentMode !== 'text-only' && (
				<div className="neco-pinned__media">
					{ image.url && (
						<img
							src={ image.url }
							alt={ image.alt }
							decoding="async"
							style={ { objectPosition: focal( a.focalPoint ) } }
						/>
					) }
				</div>
			) }
			{ a.contentMode !== 'image-only' && (
				<div className="neco-pinned__content">
					<div className="neco-pinned__text">{ children }</div>
				</div>
			) }
		</div>
	);
}

function PinPanel( { a, setAttributes }: any ) {
	if ( ! motionActive() ) {
		return (
			<PanelBody title={ __( 'ピン止めの動き', 'wp-neco' ) }>
				<Notice status="info" isDismissible={ false }>
					{ __(
						'ピン止めの演出を使うには、WP-NECO の設定で「モーション」モジュールを有効にしてください。今は通常のセクションとして表示します。',
						'wp-neco'
					) }
				</Notice>
			</PanelBody>
		);
	}
	const item = getFx( a.necoFx, 'pn' );
	const p: any = { ...PIN_DEFAULT.params, ...( item?.params || {} ) };
	const write = ( patch: Record< string, unknown > ) =>
		setAttributes( {
			necoFx: setFx( a.necoFx, 'pn', {
				effect: 'scroll.pin',
				params: { ...p, ...patch },
			} ),
		} );
	const rangeOf = (
		key: string,
		label: string,
		min: number,
		max: number,
		help?: string
	) => (
		<RangeControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={ label }
			help={ help }
			value={ Number( p[ key ] ) }
			min={ min }
			max={ max }
			onChange={ ( v?: number ) =>
				write( {
					[ key ]: v ?? PIN_DEFAULT.params[ key as 'distance' ],
				} )
			}
		/>
	);
	const selectOf = (
		key: string,
		label: string,
		options: Array< { value: string; label: string } >
	) => (
		<SelectControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={ label }
			value={ String( p[ key ] ) }
			options={ options }
			onChange={ ( v: string ) => write( { [ key ]: v } ) }
		/>
	);
	if ( ! item ) {
		return (
			<PanelBody title={ __( 'ピン止めの動き', 'wp-neco' ) }>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'スクロール中に画面に留める', 'wp-neco' ) }
					checked={ false }
					onChange={ () => write( {} ) }
				/>
			</PanelBody>
		);
	}
	const middleRatio = Math.max(
		0,
		100 - Number( p.enterRatio ) - Number( p.exitRatio )
	);
	return (
		<PanelBody title={ __( 'ピン止めの動き', 'wp-neco' ) }>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'スクロール中に画面に留める', 'wp-neco' ) }
				checked
				onChange={ () =>
					setAttributes( { necoFx: setFx( a.necoFx, 'pn', null ) } )
				}
			/>
			{ rangeOf(
				'distance',
				__( 'ピン止めの長さ・PC（画面の高さの %）', 'wp-neco' ),
				100,
				1000
			) }
			{ rangeOf(
				'distanceMobile',
				__( 'ピン止めの長さ・スマホ（%）', 'wp-neco' ),
				100,
				1000
			) }
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'スマホでもピン止めする', 'wp-neco' ) }
				checked={ p.pinOnMobile !== false }
				onChange={ ( v: boolean ) => write( { pinOnMobile: v } ) }
			/>
			{ selectOf( 'enter', __( '登場', 'wp-neco' ), EDGE ) }
			{ rangeOf(
				'enterRatio',
				__( '登場の割合（%）', 'wp-neco' ),
				0,
				100
			) }
			{ selectOf( 'middle', __( '中間', 'wp-neco' ), MIDDLE ) }
			<p className="neco-pinned-ratio">{ `${ __(
				'中間の割合',
				'wp-neco'
			) }: ${ middleRatio }%` }</p>
			{ selectOf( 'exit', __( '退出', 'wp-neco' ), EDGE ) }
			{ rangeOf(
				'exitRatio',
				__( '退出の割合（%）', 'wp-neco' ),
				0,
				100
			) }
			{ rangeOf( 'strength', __( '動きの強さ', 'wp-neco' ), 0, 100 ) }
			{ a.contentMode === 'image-text' && (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '中間は画像だけを動かす', 'wp-neco' ) }
					help={ __(
						'文字とボタンは止まったまま、画像だけが拡大・移動などをします。',
						'wp-neco'
					) }
					checked={ !! p.mediaOnly }
					onChange={ ( v: boolean ) => write( { mediaOnly: v } ) }
				/>
			) }
		</PanelBody>
	);
}

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( pinnedProps( a ) );
	const image = media( a.image );
	const { set, range, select, ALIGN } = useFields( a, setAttributes );
	// A new block starts with the default scene (once; removing it later is respected).
	useEffect( () => {
		if ( ! a.pinDefaults && motionActive() ) {
			setAttributes( {
				pinDefaults: true,
				necoFx: getFx( a.necoFx, 'pn' )
					? a.necoFx
					: setFx( a.necoFx, 'pn', PIN_DEFAULT ),
			} );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );
	return (
		<>
			<InspectorControls>
				<PinPanel a={ a } setAttributes={ setAttributes } />
				<PanelBody
					title={ __( '内容と背景', 'wp-neco' ) }
					initialOpen={ false }
				>
					{ select( 'contentMode', __( '表示', 'wp-neco' ), [
						{
							value: 'image-text',
							label: __( '画像＋文字', 'wp-neco' ),
						},
						{
							value: 'text-only',
							label: __( '文字のみ', 'wp-neco' ),
						},
						{
							value: 'image-only',
							label: __( '画像のみ', 'wp-neco' ),
						},
					] ) }
					{ a.contentMode !== 'text-only' && (
						<>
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
										label={ __(
											'代替テキスト',
											'wp-neco'
										) }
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
								35
							) }
						</>
					) }
					<FillControls
						label={ __( '背景色', 'wp-neco' ) }
						value={ a.fill }
						onChange={ set( 'fill' ) }
					/>
					{ range(
						'contentWidth',
						__( '文字の最大幅（px）', 'wp-neco' ),
						320,
						2400,
						960
					) }
					{ select(
						'textAlign',
						__( '文字揃え', 'wp-neco' ),
						ALIGN
					) }
					{ select( 'verticalAlign', __( '縦の位置', 'wp-neco' ), [
						{ value: 'top', label: __( '上', 'wp-neco' ) },
						{ value: 'center', label: __( '中央', 'wp-neco' ) },
						{ value: 'bottom', label: __( '下', 'wp-neco' ) },
					] ) }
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
			</InspectorControls>
			<section { ...blockProps }>
				<Stage a={ a }>
					<TextEdit
						attributes={ a }
						setAttributes={ setAttributes }
					/>
				</Stage>
			</section>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<section { ...useBlockProps.save( pinnedProps( a ) ) }>
			<Stage a={ a }>
				<TextSave attributes={ a } />
			</Stage>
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
				contentMode: 'text-only',
				heading: 'スクロールの間、ここに留まる。',
			},
		},
	} as any
);
