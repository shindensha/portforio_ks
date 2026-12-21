/**
 * WP-NECO 投稿カード (neco/post-cards) — dynamic cards of recent posts.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import ServerSideRender from '@wordpress/server-side-render';
import metadata from './block.json';
import './style.css';

function Edit( { attributes: a, setAttributes }: any ) {
	const categories = useSelect(
		( select: any ) =>
			select( 'core' ).getEntityRecords( 'taxonomy', 'category', {
				per_page: 100,
			} ) || [],
		[]
	);
	const toggle = ( key: string, label: string ) => (
		<ToggleControl
			__nextHasNoMarginBottom
			label={ label }
			checked={ Boolean( a[ key ] ) }
			onChange={ ( value: boolean ) =>
				setAttributes( { [ key ]: value } )
			}
		/>
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '表示する投稿', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '何を表示するか', 'wp-neco' ) }
						value={ a.source || 'latest' }
						options={ [
							{
								value: 'latest',
								label: __( '投稿（条件で選ぶ）', 'wp-neco' ),
							},
							{
								value: 'related',
								label: __(
									'関連記事（表示中の記事と同じカテゴリー・タグ）',
									'wp-neco'
								),
							},
						] }
						onChange={ ( source: string ) =>
							setAttributes( { source } )
						}
					/>
					{ a.source === 'related' && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '関連の決め方', 'wp-neco' ) }
								value={ a.relatedBy || 'both' }
								options={ [
									{
										value: 'both',
										label: __(
											'カテゴリーとタグ',
											'wp-neco'
										),
									},
									{
										value: 'category',
										label: __(
											'カテゴリーだけ',
											'wp-neco'
										),
									},
									{
										value: 'tag',
										label: __( 'タグだけ', 'wp-neco' ),
									},
								] }
								onChange={ ( relatedBy: string ) =>
									setAttributes( { relatedBy } )
								}
							/>
							{ toggle(
								'relatedFill',
								__(
									'足りないときは新しい記事で埋める',
									'wp-neco'
								)
							) }
							<p className="components-base-control__help">
								{ __(
									'記事のページ（またはテンプレートの記事部分）に置くと、その記事の関連記事を表示します。編集画面のプレビューは新着順です。',
									'wp-neco'
								) }
							</p>
						</>
					) }
					{ a.rows > 0 || a.rowsMobile > 0 ? (
						<p className="components-base-control__help">
							{ __(
								'件数は「列数 × 行数」で決まります（下の「カード」で設定）。',
								'wp-neco'
							) }
						</p>
					) : (
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '件数', 'wp-neco' ) }
							min={ 1 }
							max={ 24 }
							value={ a.count }
							onChange={ ( count?: number ) =>
								setAttributes( { count: count ?? 6 } )
							}
						/>
					) }
					{ a.source !== 'related' && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( 'カテゴリー', 'wp-neco' ) }
								value={ String( a.category ) }
								options={ [
									{
										value: '0',
										label: __( 'すべて', 'wp-neco' ),
									},
									...categories.map( ( term: any ) => ( {
										value: String( term.id ),
										label: term.name,
									} ) ),
								] }
								onChange={ ( value: string ) =>
									setAttributes( {
										category: Number( value ),
									} )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '並び順', 'wp-neco' ) }
								value={ a.order }
								options={ [
									{
										value: 'date-desc',
										label: __( '新しい順', 'wp-neco' ),
									},
									{
										value: 'date-asc',
										label: __( '古い順', 'wp-neco' ),
									},
									{
										value: 'title-asc',
										label: __( 'タイトル順', 'wp-neco' ),
									},
									{
										value: 'modified-desc',
										label: __(
											'更新日の新しい順',
											'wp-neco'
										),
									},
									{
										value: 'views-desc',
										label: __(
											'人気順（閲覧数の多い順）',
											'wp-neco'
										),
									},
									{
										value: 'random',
										label: __( 'ランダム', 'wp-neco' ),
									},
								] }
								help={
									a.order === 'views-desc'
										? __(
												'「WP-NECO → 記事まわり → 閲覧数」で記録をオンにした後の閲覧数で並べます。閲覧数が同じ記事は新しい順です。',
												'wp-neco'
										  )
										: undefined
								}
								onChange={ ( order: string ) =>
									setAttributes( { order } )
								}
							/>
						</>
					) }
					{ toggle(
						'excludeCurrent',
						__( '表示中の投稿を除く', 'wp-neco' )
					) }
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '0件のときの文', 'wp-neco' ) }
						value={ a.emptyText }
						onChange={ ( emptyText: string ) =>
							setAttributes( { emptyText } )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( 'カード', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '見せ方', 'wp-neco' ) }
						value={ a.layout }
						options={ [
							{
								value: 'card',
								label: __( 'カード（画像が上）', 'wp-neco' ),
							},
							{
								value: 'list',
								label: __( 'リスト（画像が左）', 'wp-neco' ),
							},
							{
								value: 'text',
								label: __( '文字だけ（画像なし）', 'wp-neco' ),
							},
						] }
						help={
							a.layout === 'card'
								? undefined
								: __(
										'リスト・文字だけは 1〜2 列がおすすめです。',
										'wp-neco'
								  )
						}
						onChange={ ( layout: string ) =>
							setAttributes(
								layout !== 'card' && a.columns > 2
									? { layout, columns: 1 }
									: { layout }
							)
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '列数（PC）', 'wp-neco' ) }
						min={ 1 }
						max={ 6 }
						value={ a.columns }
						onChange={ ( columns?: number ) =>
							setAttributes( { columns: columns ?? 3 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '列数（スマホ）', 'wp-neco' ) }
						min={ 1 }
						max={ 3 }
						value={ a.columnsMobile }
						onChange={ ( columnsMobile?: number ) =>
							setAttributes( {
								columnsMobile: columnsMobile ?? 1,
							} )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '行数（PC）', 'wp-neco' ) }
						help={ __(
							'0 は「件数」どおり。たとえば 3列で 2行にすると 6件を2段に並べます。',
							'wp-neco'
						) }
						min={ 0 }
						max={ 6 }
						value={ a.rows }
						onChange={ ( rows?: number ) =>
							setAttributes( { rows: rows ?? 0 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '行数（スマホ）', 'wp-neco' ) }
						help={ __(
							'0 は PC と同じ件数。スマホで見せる件数を「列数（スマホ）× 行数」にします。',
							'wp-neco'
						) }
						min={ 0 }
						max={ 12 }
						value={ a.rowsMobile }
						onChange={ ( rowsMobile?: number ) =>
							setAttributes( { rowsMobile: rowsMobile ?? 0 } )
						}
					/>
					{ toggle(
						'showImage',
						__( 'アイキャッチ画像', 'wp-neco' )
					) }
					{ toggle( 'showDate', __( '日付', 'wp-neco' ) ) }
					{ a.showDate && (
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '表示する日付', 'wp-neco' ) }
							value={ a.dateType }
							options={ [
								{
									value: 'date',
									label: __( '公開日', 'wp-neco' ),
								},
								{
									value: 'modified',
									label: __( '更新日', 'wp-neco' ),
								},
							] }
							onChange={ ( dateType: string ) =>
								setAttributes( { dateType } )
							}
						/>
					) }
					{ toggle( 'showCategory', __( 'カテゴリー', 'wp-neco' ) ) }
					{ a.showCategory && a.showImage && a.layout !== 'text' && (
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'カテゴリーの場所', 'wp-neco' ) }
							value={ a.categoryPlace }
							options={ [
								{
									value: 'meta',
									label: __( '日付の横', 'wp-neco' ),
								},
								{
									value: 'image',
									label: __(
										'画像の上（ラベル）',
										'wp-neco'
									),
								},
							] }
							onChange={ ( categoryPlace: string ) =>
								setAttributes( { categoryPlace } )
							}
						/>
					) }
					{ toggle( 'showExcerpt', __( '抜粋', 'wp-neco' ) ) }
					{ a.showExcerpt && (
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __(
								'抜粋の長さ（全角文字数）',
								'wp-neco'
							) }
							min={ 10 }
							max={ 300 }
							value={ a.excerptLength }
							onChange={ ( excerptLength?: number ) =>
								setAttributes( {
									excerptLength: excerptLength ?? 60,
								} )
							}
						/>
					) }
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '「続きを読む」の文字', 'wp-neco' ) }
						help={ __(
							'例：続きを読む、READ MORE。空にすると出しません（カード全体がリンクです）。',
							'wp-neco'
						) }
						value={ a.moreText }
						onChange={ ( moreText: string ) =>
							setAttributes( { moreText } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'タイトルの見出しレベル', 'wp-neco' ) }
						value={ String( a.headingLevel ) }
						options={ [ 2, 3, 4, 5, 6 ].map( ( level ) => ( {
							value: String( level ),
							label: `H${ level }`,
						} ) ) }
						onChange={ ( value: string ) =>
							setAttributes( { headingLevel: Number( value ) } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...useBlockProps() }>
				<ServerSideRender
					block="neco/post-cards"
					attributes={ a }
					skipBlockSupportAttributes
				/>
			</div>
		</>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: () => null } );
