/**
 * WP-NECO スライダー (neco/slider) — each child block is one slide. The saved markup is a
 * horizontally scrolling list with scroll snapping (usable without JavaScript); view.ts adds
 * previous / next, dots, autoplay with a pause button, and keyboard support.
 */
import { __ } from '@wordpress/i18n';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	Button,
	Notice,
	PanelBody,
	RangeControl,
	TextControl,
	ToggleControl,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { presetToCss } from '../container/shared';
import metadata from './block.json';
import './style.css';

function props( a: any ) {
	const style: Record< string, string > = {
		'--neco-slider-per-view': String( a.perView ),
		'--neco-slider-per-view-mobile': String( a.perViewMobile ),
		'--neco-slider-gap': presetToCss( a.gap ),
	};
	// Shapes (隣のスライドが見える): added only when chosen, so sliders saved before keep
	// exactly the same markup.
	const classes = [ a.autoplay ? 'has-autoplay' : '' ];
	if ( a.shape === 'peek' ) {
		classes.push( 'is-shape-peek' );
		style[ '--neco-slider-peek' ] = `${ clampNumber(
			a.peek,
			5,
			45,
			15
		) }%`;
		style[ '--neco-slider-peek-mobile' ] = `${ clampNumber(
			a.peekMobile,
			5,
			45,
			12
		) }%`;
	} else if ( a.shape === 'center' ) {
		classes.push( 'is-shape-center' );
		if ( a.dimSides ) {
			classes.push( 'is-dim-sides' );
		}
		style[ '--neco-slider-center' ] = `${ clampNumber(
			a.centerWidth,
			30,
			95,
			70
		) }%`;
		style[ '--neco-slider-center-mobile' ] = `${ clampNumber(
			a.centerWidthMobile,
			30,
			95,
			78
		) }%`;
	}
	return {
		className: classes.filter( Boolean ).join( ' ' ) || undefined,
		style,
		'data-neco-slider': JSON.stringify( {
			autoplay: Boolean( a.autoplay ),
			interval: Math.max( 2, Number( a.interval ) || 5 ),
			loop: Boolean( a.loop ),
			arrows: Boolean( a.showArrows ),
			dots: Boolean( a.showDots ),
		} ),
		role: 'region',
		'aria-roledescription': 'carousel',
		'aria-label': a.label || 'スライダー',
	};
}

function clampNumber(
	value: unknown,
	min: number,
	max: number,
	fallback: number
) {
	const n = Number( value );
	return Number.isFinite( n )
		? Math.min( max, Math.max( min, Math.round( n ) ) )
		: fallback;
}

const SHAPES: Array< { value: string; label: string; help: string } > = [
	{
		value: 'normal',
		label: __( 'ふつう', 'wp-neco' ),
		help: __( '決めた枚数をきっちり並べます。', 'wp-neco' ),
	},
	{
		value: 'peek',
		label: __( '次がちらっと見える', 'wp-neco' ),
		help: __(
			'右端に次のスライドが少しだけ見え、横に続くことが伝わります。',
			'wp-neco'
		),
	},
	{
		value: 'center',
		label: __( '中央に大きく・左右が見える', 'wp-neco' ),
		help: __(
			'いまのスライドを中央に大きく置き、左右に前後のスライドを見せます。中央の幅を狭くするほど、左右のスライドが大きく見えます。',
			'wp-neco'
		),
	},
];

const MAX_SLIDES = 30;

const newSlide = () =>
	createBlock( 'core/group', { className: 'neco-slide' }, [
		createBlock( 'core/paragraph' ),
	] );

function Edit( { attributes: a, setAttributes, clientId }: any ) {
	// Editing view: all slides in rows (no sideways scrolling). 「横並びで確認」 shows the
	// real one-row slider.
	const [ preview, setPreview ] = useState( false );
	const slideIds: string[] = useSelect(
		( select: any ) =>
			select( blockEditorStore ).getBlockOrder( clientId ) as string[],
		[ clientId ]
	);
	const { insertBlocks, removeBlocks } = useDispatch(
		blockEditorStore
	) as any;
	const count = slideIds.length;
	const setCount = ( next: number ) => {
		const target = Math.max( 1, Math.min( MAX_SLIDES, next ) );
		if ( target > count ) {
			insertBlocks(
				Array.from( { length: target - count }, newSlide ),
				count,
				clientId,
				false
			);
		} else if ( target < count ) {
			removeBlocks( slideIds.slice( target ), false );
		}
	};
	const blockProps = useBlockProps( {
		style: props( a ).style,
		className: `is-editing${ preview ? ' is-previewing' : '' }`,
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-slider__track' },
		{
			orientation: 'horizontal',
			renderAppender: false,
			template: [
				[
					'core/group',
					{ className: 'neco-slide' },
					[ [ 'core/paragraph' ] ],
				],
				[
					'core/group',
					{ className: 'neco-slide' },
					[ [ 'core/paragraph' ] ],
				],
				[
					'core/group',
					{ className: 'neco-slide' },
					[ [ 'core/paragraph' ] ],
				],
			],
		}
	);
	const range = (
		key: string,
		label: string,
		min: number,
		max: number,
		fallback: number
	) => (
		<RangeControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={ label }
			min={ min }
			max={ max }
			value={ a[ key ] }
			onChange={ ( value?: number ) =>
				setAttributes( { [ key ]: value ?? fallback } )
			}
		/>
	);
	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						icon="plus"
						label={ __( 'スライドを追加', 'wp-neco' ) }
						onClick={ () => setCount( count + 1 ) }
						disabled={ count >= MAX_SLIDES }
					/>
					<ToolbarButton
						icon="minus"
						label={ __( '最後のスライドを削除', 'wp-neco' ) }
						onClick={ () => setCount( count - 1 ) }
						disabled={ count <= 1 }
					/>
					<ToolbarButton
						icon={ preview ? 'grid-view' : 'slides' }
						label={
							preview
								? __( '並べて編集', 'wp-neco' )
								: __( '横並びで確認', 'wp-neco' )
						}
						showTooltip
						isPressed={ preview }
						onClick={ () => setPreview( ! preview ) }
					>
						{ preview
							? __( '並べて編集', 'wp-neco' )
							: __( '横並びで確認', 'wp-neco' ) }
					</ToolbarButton>
				</ToolbarGroup>
			</BlockControls>
			<InspectorControls>
				<PanelBody title={ __( 'スライダー', 'wp-neco' ) }>
					<Notice status="info" isDismissible={ false }>
						{ __(
							'画像や文字を自由に置いたスライド、切り替え方（10種類）、高さの指定は、シーンスタジオで作る「WP-NECO スライダー（シーンスタジオ）」ブロックが向いています。',
							'wp-neco'
						) }{ ' ' }
						<a
							href="admin.php?page=wp-neco-scenes"
							target="_blank"
							rel="noreferrer"
						>
							{ __( 'シーンスタジオを開く', 'wp-neco' ) }
						</a>
					</Notice>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'スライドの枚数', 'wp-neco' ) }
						help={ __(
							'減らすと、最後のスライドから削除します（取り消しで戻せます）。',
							'wp-neco'
						) }
						min={ 1 }
						max={ MAX_SLIDES }
						value={ count }
						onChange={ ( value?: number ) =>
							value !== undefined && setCount( value )
						}
					/>
					<div
						className="neco-slider__shapes"
						role="group"
						aria-label={ __( 'スライドの見せ方', 'wp-neco' ) }
					>
						<span className="components-base-control__label">
							{ __( 'スライドの見せ方', 'wp-neco' ) }
						</span>
						<div className="neco-slider__shape-buttons">
							{ SHAPES.map( ( shape ) => (
								<Button
									key={ shape.value }
									size="compact"
									variant={
										( a.shape || 'normal' ) === shape.value
											? 'primary'
											: 'secondary'
									}
									aria-pressed={
										( a.shape || 'normal' ) === shape.value
									}
									onClick={ () =>
										setAttributes( { shape: shape.value } )
									}
								>
									{ shape.label }
								</Button>
							) ) }
						</div>
						<p className="components-base-control__help">
							{
								SHAPES.find(
									( shape ) =>
										shape.value === ( a.shape || 'normal' )
								)?.help
							}
						</p>
					</div>
					{ a.shape !== 'center' &&
						range(
							'perView',
							__( '一度に見せる枚数（PC）', 'wp-neco' ),
							1,
							6,
							1
						) }
					{ a.shape !== 'center' &&
						range(
							'perViewMobile',
							__( '一度に見せる枚数（スマホ）', 'wp-neco' ),
							1,
							3,
							1
						) }
					{ a.shape === 'peek' &&
						range(
							'peek',
							__( '次のスライドの見える幅（PC・%）', 'wp-neco' ),
							5,
							45,
							15
						) }
					{ a.shape === 'peek' &&
						range(
							'peekMobile',
							__(
								'次のスライドの見える幅（スマホ・%）',
								'wp-neco'
							),
							5,
							45,
							12
						) }
					{ a.shape === 'center' &&
						range(
							'centerWidth',
							__( '中央のスライドの幅（PC・%）', 'wp-neco' ),
							30,
							95,
							70
						) }
					{ a.shape === 'center' &&
						range(
							'centerWidthMobile',
							__( '中央のスライドの幅（スマホ・%）', 'wp-neco' ),
							30,
							95,
							78
						) }
					{ a.shape === 'center' && (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'左右のスライドを少し薄く・小さく',
								'wp-neco'
							) }
							checked={ a.dimSides !== false }
							onChange={ ( dimSides: boolean ) =>
								setAttributes( { dimSides } )
							}
						/>
					) }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '前後ボタン', 'wp-neco' ) }
						checked={ a.showArrows }
						onChange={ ( showArrows: boolean ) =>
							setAttributes( { showArrows } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'ドット', 'wp-neco' ) }
						checked={ a.showDots }
						onChange={ ( showDots: boolean ) =>
							setAttributes( { showDots } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '最後から最初へ戻る', 'wp-neco' ) }
						checked={ a.loop }
						onChange={ ( loop: boolean ) =>
							setAttributes( { loop } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '自動再生', 'wp-neco' ) }
						help={ __(
							'自動再生時は停止ボタンを必ず表示し、ポインターやフォーカスがある間・動きを減らす設定の閲覧者には止めます。',
							'wp-neco'
						) }
						checked={ a.autoplay }
						onChange={ ( autoplay: boolean ) =>
							setAttributes( { autoplay } )
						}
					/>
					{ a.autoplay &&
						range(
							'interval',
							__( '切り替えの間隔（秒）', 'wp-neco' ),
							2,
							20,
							5
						) }
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '読み上げ用の名前', 'wp-neco' ) }
						help={ __(
							'例：お客様の声。空なら「スライダー」。',
							'wp-neco'
						) }
						value={ a.label }
						onChange={ ( label: string ) =>
							setAttributes( { label } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<div { ...innerBlocksProps } />
				{ ! preview && (
					<div className="neco-slider__editor-bar">
						<Button
							variant="secondary"
							icon="plus"
							onClick={ () => setCount( count + 1 ) }
							disabled={ count >= MAX_SLIDES }
						>
							{ __( 'スライドを追加', 'wp-neco' ) }
						</Button>
					</div>
				) }
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	const blockProps = useBlockProps.save( props( a ) );
	const innerBlocksProps = useInnerBlocksProps.save( {
		className: 'neco-slider__track',
		tabIndex: 0,
	} );
	return (
		<div { ...blockProps }>
			<div { ...innerBlocksProps } />
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
