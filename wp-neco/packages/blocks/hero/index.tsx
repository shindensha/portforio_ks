/**
 * WP-NECO ヒーロー (neco/hero) — F06, design §7.8.2.
 * The editor shows the slides one under another so each can be edited; the carousel is
 * built on the public page by view.ts.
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
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import metadata from './block.json';
import './style.css';
import './editor.css';

function heroProps( attributes: any ) {
	return {
		className: `neco-hero is-transition-${ attributes.transition }`,
		style: {
			'--neco-hero-min-height': attributes.minHeight || '70vh',
			'--neco-hero-min-height-mobile':
				attributes.mobileMinHeight || attributes.minHeight || '60svh',
		} as Record< string, string >,
		'aria-label': attributes.label || undefined,
		'data-neco-autoplay': attributes.autoplay ? 'true' : 'false',
		'data-neco-interval': String(
			Math.max( 2000, Math.min( 30000, attributes.interval || 6000 ) )
		),
		'data-neco-dots': attributes.showDots ? 'true' : 'false',
		'data-neco-arrows': attributes.showArrows ? 'true' : 'false',
	};
}

function Edit( { attributes, setAttributes }: any ) {
	const blockProps = useBlockProps( heroProps( attributes ) );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-hero__slides' },
		{
			allowedBlocks: [ 'neco/hero-slide' ],
			template: [ [ 'neco/hero-slide' ] ],
			renderAppender: () => null,
		}
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'スライドの切り替え', 'wp-neco' ) }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '自動で切り替える', 'wp-neco' ) }
						help={ __(
							'自動再生中は「一時停止」ボタンが必ず表示されます。動きを減らす設定の閲覧者には自動再生しません。',
							'wp-neco'
						) }
						checked={ attributes.autoplay }
						onChange={ ( autoplay: boolean ) =>
							setAttributes( { autoplay } )
						}
					/>
					{ attributes.autoplay && (
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '1枚の表示時間（秒）', 'wp-neco' ) }
							value={ attributes.interval / 1000 }
							min={ 2 }
							max={ 30 }
							onChange={ ( seconds?: number ) =>
								setAttributes( {
									interval: ( seconds ?? 6 ) * 1000,
								} )
							}
						/>
					) }
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '切り替え方', 'wp-neco' ) }
						value={ attributes.transition }
						options={ [
							{
								value: 'fade',
								label: __( 'フェード', 'wp-neco' ),
							},
							{
								value: 'slide',
								label: __( 'スライド', 'wp-neco' ),
							},
							{
								value: 'zoom-in',
								label: __( 'ズームイン', 'wp-neco' ),
							},
							{
								value: 'zoom-out',
								label: __( 'ズームアウト', 'wp-neco' ),
							},
							{
								value: 'blur',
								label: __( 'ぼかし', 'wp-neco' ),
							},
							{
								value: 'wipe',
								label: __( 'ワイプ（左から）', 'wp-neco' ),
							},
							{
								value: 'circle',
								label: __( '円形に広がる', 'wp-neco' ),
							},
						] }
						onChange={ ( transition: string ) =>
							setAttributes( { transition } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '前へ・次へボタン', 'wp-neco' ) }
						checked={ attributes.showArrows }
						onChange={ ( showArrows: boolean ) =>
							setAttributes( { showArrows } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '枚数のドット', 'wp-neco' ) }
						checked={ attributes.showDots }
						onChange={ ( showDots: boolean ) =>
							setAttributes( { showDots } )
						}
					/>
				</PanelBody>
				<PanelBody
					title={ __( '大きさと名前', 'wp-neco' ) }
					initialOpen={ false }
				>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '最小の高さ（PC）', 'wp-neco' ) }
						help={ __( '例：70vh、600px', 'wp-neco' ) }
						value={ attributes.minHeight }
						onChange={ ( minHeight: string ) =>
							setAttributes( { minHeight } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '最小の高さ（スマホ）', 'wp-neco' ) }
						value={ attributes.mobileMinHeight }
						onChange={ ( mobileMinHeight: string ) =>
							setAttributes( { mobileMinHeight } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'画面の高さいっぱい（100%）にする',
							'wp-neco'
						) }
						help={ __(
							'PC・スマホとも、表示している画面の高さに合わせます（スマホはアドレスバーを除いた高さ）。',
							'wp-neco'
						) }
						checked={
							attributes.minHeight === '100svh' &&
							attributes.mobileMinHeight === '100svh'
						}
						onChange={ ( full: boolean ) =>
							setAttributes(
								full
									? {
											minHeight: '100svh',
											mobileMinHeight: '100svh',
									  }
									: {
											minHeight: '70vh',
											mobileMinHeight: '60svh',
									  }
							)
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '読み上げ用の名前', 'wp-neco' ) }
						value={ attributes.label }
						onChange={ ( label: string ) =>
							setAttributes( { label } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<section { ...blockProps }>
				<div { ...innerBlocksProps } />
			</section>
		</>
	);
}

function Save( { attributes }: any ) {
	const blockProps = useBlockProps.save( heroProps( attributes ) );
	const innerBlocksProps = useInnerBlocksProps.save( {
		className: 'neco-hero__slides',
	} );
	return (
		<section { ...blockProps }>
			<div { ...innerBlocksProps } />
		</section>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
