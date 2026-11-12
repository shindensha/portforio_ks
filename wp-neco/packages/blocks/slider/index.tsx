/**
 * WP-NECO スライダー (neco/slider) — each child block is one slide. The saved markup is a
 * horizontally scrolling list with scroll snapping (usable without JavaScript); view.ts adds
 * previous / next, dots, autoplay with a pause button, and keyboard support.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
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

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( {
		style: props( a ).style,
		className: 'is-editing',
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-slider__track' },
		{
			orientation: 'horizontal',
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
			<InspectorControls>
				<PanelBody title={ __( 'スライダー', 'wp-neco' ) }>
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
