/**
 * WP-NECO スクロールシーン (neco/scroll-scene) — child blocks play their effects along the
 * scroll progress of the scene (0–100 %). The children are normal blocks.
 * Timeline editing of the children is in the timeline panel (Motion).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InnerBlocks,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	Notice,
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import metadata from './block.json';
import { BackgroundLayers, BackgroundsPanel } from './backgrounds';
import './style.css';

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( {
		className: `is-editing${ a.stack ? ' is-stacked' : '' }`,
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-scene__stage' },
		{
			template: [
				[
					'core/heading',
					{
						level: 2,
						placeholder: __( 'シーンの見出し', 'wp-neco' ),
					},
				],
				[
					'core/paragraph',
					{
						placeholder: __(
							'スクロールに合わせて表示する文章',
							'wp-neco'
						),
					},
				],
			],
		}
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'スクロールシーン', 'wp-neco' ) }>
					<Notice status="info" isDismissible={ false }>
						{ __(
							'文字や画像を自由な位置（左右・上下）に置きたいとき、背景を確かめながら作りたいときは、専用の編集画面「シーンスタジオ」とブロック「WP-NECO シーン（シーンスタジオ）」が向いています。',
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
						label={ __(
							'スクロールの長さ（画面の高さの %）',
							'wp-neco'
						) }
						help={ __(
							'300 なら画面3枚分スクロールする間に 0→100% が進みます。',
							'wp-neco'
						) }
						min={ 100 }
						max={ 2000 }
						step={ 50 }
						value={ a.length }
						onChange={ ( length?: number ) =>
							setAttributes( { length: length ?? 300 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __(
							'スマホでの長さ（0 = PC と同じ）',
							'wp-neco'
						) }
						min={ 0 }
						max={ 2000 }
						step={ 50 }
						value={ a.lengthMobile }
						onChange={ ( lengthMobile?: number ) =>
							setAttributes( { lengthMobile: lengthMobile ?? 0 } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '舞台（固定表示）の高さ', 'wp-neco' ) }
						value={ a.stageHeight }
						onChange={ ( stageHeight: string ) =>
							setAttributes( { stageHeight } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '内容の縦位置', 'wp-neco' ) }
						value={ a.stageAlign }
						options={ [
							{ value: 'top', label: __( '上', 'wp-neco' ) },
							{ value: 'center', label: __( '中央', 'wp-neco' ) },
						] }
						onChange={ ( stageAlign: string ) =>
							setAttributes( { stageAlign } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'スマホでは演出を省略し、通常表示にする',
							'wp-neco'
						) }
						checked={ a.simplifyMobile }
						onChange={ ( simplifyMobile: boolean ) =>
							setAttributes( { simplifyMobile } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '中のブロックを重ねて表示', 'wp-neco' ) }
						help={ __(
							'場面ごとの文章を同じ位置に重ね、タイムラインの範囲で入れ替えます。演出がない環境では縦に並びます。',
							'wp-neco'
						) }
						checked={ !! a.stack }
						onChange={ ( stack: boolean ) =>
							setAttributes( { stack } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '進み具合のバーを表示', 'wp-neco' ) }
						checked={ a.showProgress }
						onChange={ ( showProgress: boolean ) =>
							setAttributes( { showProgress } )
						}
					/>
				</PanelBody>
				<BackgroundsPanel
					attributes={ a }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>
			<section { ...blockProps }>
				<p className="neco-scene__editor-label">
					{ __( 'スクロールシーン', 'wp-neco' ) } · { a.length }vh
				</p>
				<div className="neco-scene__frame">
					<BackgroundLayers backgrounds={ a.backgrounds || [] } />
					<div { ...innerBlocksProps } />
				</div>
			</section>
		</>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: () => <InnerBlocks.Content />,
} );
