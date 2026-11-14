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
	return {
		className: a.autoplay ? 'has-autoplay' : undefined,
		style: {
			'--neco-slider-per-view': String( a.perView ),
			'--neco-slider-per-view-mobile': String( a.perViewMobile ),
			'--neco-slider-gap': presetToCss( a.gap ),
		} as Record< string, string >,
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
					{ range(
						'perView',
						__( '一度に見せる枚数（PC）', 'wp-neco' ),
						1,
						6,
						1
					) }
					{ range(
						'perViewMobile',
						__( '一度に見せる枚数（スマホ）', 'wp-neco' ),
						1,
						3,
						1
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
