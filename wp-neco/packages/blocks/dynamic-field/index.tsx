/**
 * WP-NECO 動的データ (neco/dynamic-field) — a field of the current post (title, dates, author,
 * terms, custom fields…) with a format, prefix and suffix. For core blocks the same values are
 * available as the Block Bindings source "neco/post-data".
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import metadata from './block.json';
import './style.css';

export const FIELDS = [
	{ value: 'title', label: 'タイトル' },
	{ value: 'date', label: '公開日' },
	{ value: 'modified', label: '更新日' },
	{ value: 'author', label: '著者名' },
	{ value: 'excerpt', label: '抜粋' },
	{ value: 'categories', label: 'カテゴリー' },
	{ value: 'tags', label: 'タグ' },
	{ value: 'comments', label: 'コメント数' },
	{ value: 'reading', label: '読了の目安（分）' },
	{ value: 'words', label: '文字数' },
	{ value: 'meta', label: 'カスタムフィールド' },
];

function Edit( { attributes: a, setAttributes, context }: any ) {
	const isDate = a.field === 'date' || a.field === 'modified';
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '表示するデータ', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '項目', 'wp-neco' ) }
						value={ a.field }
						options={ FIELDS }
						onChange={ ( field: string ) =>
							setAttributes( { field } )
						}
					/>
					{ a.field === 'meta' && (
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __(
								'フィールド名（公開のもの）',
								'wp-neco'
							) }
							help={ __(
								'「_」で始まる非公開のフィールドは表示できません。',
								'wp-neco'
							) }
							value={ a.metaKey }
							onChange={ ( metaKey: string ) =>
								setAttributes( { metaKey } )
							}
						/>
					) }
					{ ( isDate || a.field === 'meta' ) && (
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={
								isDate
									? __(
											'日付の書式（例：Y年n月j日）',
											'wp-neco'
									  )
									: __(
											'数値の書式（「number」で3桁区切り）',
											'wp-neco'
									  )
							}
							value={ a.format }
							onChange={ ( format: string ) =>
								setAttributes( { format } )
							}
						/>
					) }
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '前に付ける文字', 'wp-neco' ) }
						value={ a.prefix }
						onChange={ ( prefix: string ) =>
							setAttributes( { prefix } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '後に付ける文字', 'wp-neco' ) }
						value={ a.suffix }
						onChange={ ( suffix: string ) =>
							setAttributes( { suffix } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __(
							'値がないときの表示（空なら何も出さない）',
							'wp-neco'
						) }
						value={ a.fallback }
						onChange={ ( fallback: string ) =>
							setAttributes( { fallback } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'タグ', 'wp-neco' ) }
						value={ a.tag }
						options={ [ 'p', 'span', 'div', 'h2', 'h3', 'h4' ].map(
							( t ) => ( { value: t, label: t } )
						) }
						onChange={ ( tag: string ) => setAttributes( { tag } ) }
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '投稿へのリンクにする', 'wp-neco' ) }
						checked={ a.link }
						onChange={ ( link: boolean ) =>
							setAttributes( { link } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...useBlockProps() }>
				<ServerSideRender
					block="neco/dynamic-field"
					attributes={ a }
					urlQueryArgs={
						context?.postId ? { post_id: context.postId } : {}
					}
				/>
			</div>
		</>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: () => null } );
