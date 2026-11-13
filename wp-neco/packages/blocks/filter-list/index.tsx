/**
 * WP-NECO 絞り込み一覧 (neco/filter-list) — a post list visitors can filter by term, search
 * and sort (design §7.3.1). Rendered on the server; the editor shows a live preview.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	FormTokenField,
	PanelBody,
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import ServerSideRender from '@wordpress/server-side-render';
import metadata from './block.json';
import './style.css';

function Edit( { attributes: a, setAttributes }: any ) {
	const { types, taxonomies, terms } = useSelect(
		( s: any ) => {
			const core = s( 'core' );
			return {
				types: ( core.getPostTypes( { per_page: -1 } ) || [] ).filter(
					( t: any ) => t.viewable && t.slug !== 'attachment'
				),
				taxonomies: (
					core.getTaxonomies( { per_page: -1 } ) || []
				).filter(
					( t: any ) =>
						t.types?.includes( a.postType ) &&
						t.visibility?.public !== false
				),
				terms:
					core.getEntityRecords( 'taxonomy', a.taxonomy, {
						per_page: 100,
					} ) || [],
			};
		},
		[ a.postType, a.taxonomy ]
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '一覧の内容', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '投稿タイプ', 'wp-neco' ) }
						value={ a.postType }
						options={ types.map( ( t: any ) => ( {
							value: t.slug,
							label: t.name,
						} ) ) }
						onChange={ ( postType: string ) =>
							setAttributes( { postType, terms: [] } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '絞り込みに使う分類', 'wp-neco' ) }
						value={ a.taxonomy }
						options={ taxonomies.map( ( t: any ) => ( {
							value: t.slug,
							label: t.name,
						} ) ) }
						onChange={ ( taxonomy: string ) =>
							setAttributes( { taxonomy, terms: [] } )
						}
					/>
					<FormTokenField
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __(
							'ボタンにする項目（空ならすべて）',
							'wp-neco'
						) }
						value={ ( a.terms || [] ).map(
							( slug: string ) =>
								terms.find( ( t: any ) => t.slug === slug )
									?.name || slug
						) }
						suggestions={ terms.map( ( t: any ) => t.name ) }
						onChange={ ( names: any[] ) =>
							setAttributes( {
								terms: names
									.map(
										( n: any ) =>
											terms.find(
												( t: any ) =>
													t.name === ( n.value ?? n )
											)?.slug
									)
									.filter( Boolean ),
							} )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '件数', 'wp-neco' ) }
						min={ 1 }
						max={ 100 }
						value={ a.count }
						onChange={ ( count?: number ) =>
							setAttributes( { count: count ?? 24 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '列数（PC）', 'wp-neco' ) }
						min={ 1 }
						max={ 4 }
						value={ a.columns }
						onChange={ ( columns?: number ) =>
							setAttributes( { columns: columns ?? 3 } )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( '表示', 'wp-neco' ) }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'アイキャッチ画像', 'wp-neco' ) }
						checked={ a.showImage }
						onChange={ ( showImage: boolean ) =>
							setAttributes( { showImage } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '日付', 'wp-neco' ) }
						checked={ a.showDate }
						onChange={ ( showDate: boolean ) =>
							setAttributes( { showDate } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '抜粋', 'wp-neco' ) }
						checked={ a.showExcerpt }
						onChange={ ( showExcerpt: boolean ) =>
							setAttributes( { showExcerpt } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'キーワード検索', 'wp-neco' ) }
						checked={ a.search }
						onChange={ ( search: boolean ) =>
							setAttributes( { search } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '並べ替え', 'wp-neco' ) }
						checked={ a.sort }
						onChange={ ( sort: boolean ) =>
							setAttributes( { sort } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...useBlockProps() }>
				<ServerSideRender block="neco/filter-list" attributes={ a } />
			</div>
		</>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: () => null } );
