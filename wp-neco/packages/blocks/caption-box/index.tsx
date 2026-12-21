/**
 * WP-NECO 見出し付きの囲み枠 (neco/caption-box) — editor. The label is typed on the box; the
 * box is drawn by render.php (the editor uses the same classes and style.css).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InnerBlocks,
	InspectorControls,
	RichText,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl } from '@wordpress/components';
import metadata from './block.json';
import './style.css';

const DESIGNS = [
	{ value: 'band', label: __( '見出しが帯', 'wp-neco' ) },
	{ value: 'tab', label: __( '見出しがタブ（左上）', 'wp-neco' ) },
	{ value: 'legend', label: __( '見出しが枠線の上', 'wp-neco' ) },
	{ value: 'side', label: __( '左に太い線', 'wp-neco' ) },
	{ value: 'simple', label: __( '背景だけ（枠なし）', 'wp-neco' ) },
];

const LINES = [
	{ value: 'solid', label: __( '実線', 'wp-neco' ) },
	{ value: 'dashed', label: __( '破線', 'wp-neco' ) },
	{ value: 'dotted', label: __( '点線', 'wp-neco' ) },
	{ value: 'double', label: __( '二重線', 'wp-neco' ) },
];

const TONES = [
	{ value: 'accent', label: __( 'アクセントカラー', 'wp-neco' ) },
	{ value: 'blue', label: __( '青', 'wp-neco' ) },
	{ value: 'green', label: __( '緑', 'wp-neco' ) },
	{ value: 'red', label: __( '赤', 'wp-neco' ) },
	{ value: 'orange', label: __( 'オレンジ', 'wp-neco' ) },
	{ value: 'gray', label: __( 'グレー', 'wp-neco' ) },
];

const ICONS = [
	{ value: '', label: __( 'なし', 'wp-neco' ) },
	{ value: 'check', label: __( 'チェック', 'wp-neco' ) },
	{ value: 'info', label: __( 'インフォメーション（i）', 'wp-neco' ) },
	{ value: 'alert', label: __( '注意（！）', 'wp-neco' ) },
	{ value: 'question', label: __( 'はてな（？）', 'wp-neco' ) },
	{ value: 'memo', label: __( 'メモ（えんぴつ）', 'wp-neco' ) },
	{ value: 'idea', label: __( 'ひらめき（電球）', 'wp-neco' ) },
	{ value: 'star', label: __( '星', 'wp-neco' ) },
];

const TEMPLATE: any[] = [
	[ 'core/paragraph', { placeholder: __( '内容を入力', 'wp-neco' ) } ],
];

export function captionClass( attributes: any ): string {
	let out = `neco-caption is-design-${
		attributes.design || 'band'
	} is-line-${ attributes.line || 'solid' } is-tone-${
		attributes.tone || 'accent'
	}`;
	if ( attributes.icon ) {
		out += ` has-icon is-icon-${ attributes.icon }`;
	}
	return out;
}

function Edit( { attributes, setAttributes }: any ) {
	const blockProps = useBlockProps( {
		className: captionClass( attributes ),
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-caption__body' },
		{ template: TEMPLATE }
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '囲み枠の見た目', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '形', 'wp-neco' ) }
						value={ attributes.design }
						options={ DESIGNS }
						onChange={ ( design: string ) =>
							setAttributes( { design } )
						}
					/>
					{ attributes.design !== 'simple' && (
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '線の種類', 'wp-neco' ) }
							value={ attributes.line }
							options={ LINES }
							onChange={ ( line: string ) =>
								setAttributes( { line } )
							}
						/>
					) }
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '色', 'wp-neco' ) }
						value={ attributes.tone }
						options={ TONES }
						onChange={ ( tone: string ) =>
							setAttributes( { tone } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '見出しのアイコン', 'wp-neco' ) }
						value={ attributes.icon }
						options={ ICONS }
						onChange={ ( icon: string ) =>
							setAttributes( { icon } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<RichText
					tagName="div"
					className="neco-caption__label"
					value={ attributes.label }
					allowedFormats={ [ 'core/bold', 'core/italic' ] }
					placeholder={ __(
						'見出し（空にすると見出しなし）',
						'wp-neco'
					) }
					aria-label={ __( '囲み枠の見出し', 'wp-neco' ) }
					onChange={ ( label: string ) => setAttributes( { label } ) }
				/>
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: () => <InnerBlocks.Content />,
} );
