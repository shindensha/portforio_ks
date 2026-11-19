/**
 * WP-NECO コンテナ (neco/container) — F10, design §7.8.1.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	createBlocksFromInnerBlocksTemplate,
	registerBlockType,
	registerBlockVariation,
} from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
	useSettings,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
	ToolbarButton,
	ToolbarGroup,
	Notice,
	ColorPalette,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { useRefEffect } from '@wordpress/compose';
import metadata from './block.json';
import {
	classesAndStyle,
	formatRatios,
	parseRatios,
	ratiosFor,
	template,
	type ContainerAttributes,
	type Device,
} from './shared';
import { RatioHandles } from './handles';
import './style.css';
import './editor.css';

const DEVICE_OF: Record< string, Device > = {
	Desktop: 'base',
	Tablet: 'tablet',
	Mobile: 'mobile',
};

const DEVICE_LABEL: Record< Device, string > = {
	base: 'PC',
	tablet: 'タブレット',
	mobile: 'スマホ',
};

/**
 * One child box. Boxes come with content, so core's empty-group layout picker (a split
 * preview on every card) never shows, and each box has its own place to add blocks.
 *
 * @param card Bento card (heading + text) or a plain box (text).
 */
export function box( card = false ): any {
	return [
		'core/group',
		{
			layout: { type: 'constrained' },
			...( card ? { className: 'is-style-neco-card' } : {} ),
		},
		card
			? [
					[
						'core/heading',
						{
							level: 3,
							placeholder: __( 'カードの見出し', 'wp-neco' ),
						},
					],
					[
						'core/paragraph',
						{
							placeholder: __(
								'文章・画像などを入れます',
								'wp-neco'
							),
						},
					],
			  ]
			: [
					[
						'core/paragraph',
						{
							placeholder: __(
								'ここに内容を入れます（画像・見出しなど何でも）',
								'wp-neco'
							),
						},
					],
			  ],
	];
}

const MAX_BOXES = 24;

/** 「枠を追加」 widens the row up to this many columns before wrapping. */
const SIDE_BY_SIDE = 4;

/** Quick layouts of the grid (columns and their ratios). */
const LAYOUTS: Array< { label: string; ratios: number[] } > = [
	{ label: __( '2列', 'wp-neco' ), ratios: [ 1, 1 ] },
	{ label: __( '3列', 'wp-neco' ), ratios: [ 1, 1, 1 ] },
	{ label: __( '4列', 'wp-neco' ), ratios: [ 1, 1, 1, 1 ] },
	{ label: '1:2', ratios: [ 1, 2 ] },
	{ label: '2:1', ratios: [ 2, 1 ] },
	{ label: '1:2:1', ratios: [ 1, 2, 1 ] },
];

function Edit( { attributes, setAttributes, isSelected, clientId }: any ) {
	const attrs = attributes as ContainerAttributes;
	const deviceType = useSelect(
		( select: any ) =>
			select( 'core/editor' )?.getDeviceType?.() ?? 'Desktop',
		[]
	);
	const device = DEVICE_OF[ deviceType ] ?? 'base';
	const current = ratiosFor( attrs.ratios, device );
	const ownRatios = attrs.ratios?.[ device ];
	const [ element, setElement ] = useState< HTMLElement | null >( null );
	const [ preview, setPreview ] = useState< number[] | null >( null );
	const [ ratioText, setRatioText ] = useState< string | null >( null );
	const [ spacingSizes ] = useSettings( 'spacing.spacingSizes' ) as [
		any[] | undefined,
	];

	const ref = useRefEffect( ( node: HTMLElement ) => {
		setElement( node );
		return () => setElement( null );
	}, [] );

	const { className, style } = classesAndStyle( attrs );
	// While dragging, show the new ratios for the device being edited without saving each step.
	if ( preview && attrs.mode === 'grid' && ! attrs.bento ) {
		style[ `--neco-cols-${ device }` ] = template( preview ) as string;
	}
	const childIds: string[] = useSelect(
		( select: any ) =>
			select( blockEditorStore ).getBlockOrder( clientId ) as string[],
		[ clientId ]
	);
	const { insertBlocks, removeBlocks } = useDispatch(
		blockEditorStore
	) as any;
	const [ palette ] = useSettings( 'color.palette' );
	const count = childIds.length;
	const isCard = Boolean( attrs.bento );
	// Adds boxes at the end / removes them from the end (undo restores them).
	const setCount = ( next: number ) => {
		const target = Math.max( 1, Math.min( MAX_BOXES, next ) );
		if ( target > count ) {
			insertBlocks(
				createBlocksFromInnerBlocksTemplate(
					Array.from( { length: target - count }, () =>
						box( isCard )
					)
				),
				count,
				clientId,
				false
			);
		} else if ( target < count ) {
			removeBlocks( childIds.slice( target ), false );
		}
	};
	const columnsGrid =
		attrs.mode === 'grid' &&
		! attrs.bento &&
		! ( ( attrs.itemWidth ?? 0 ) > 0 );
	const baseColumns = ratiosFor( attrs.ratios, 'base' );
	/*
	 * 「枠を追加」: while every box is in one row (as many boxes as PC columns, up to
	 * SIDE_BY_SIDE), the new box is put next to them — one more column — so two boxes
	 * become three side by side. Once boxes wrap to a second row, it is added there.
	 * Phone columns (stacked by default) do not change.
	 */
	const addBox = () => {
		if (
			columnsGrid &&
			count === baseColumns.length &&
			baseColumns.length < SIDE_BY_SIDE
		) {
			setAttributes( {
				ratios: {
					...( attrs.ratios || {} ),
					base: [ ...baseColumns, 1 ],
				},
			} );
		}
		setCount( count + 1 );
	};
	// Number of columns chosen from the presets, for the device being edited.
	const setLayout = ( ratios: number[] ) => {
		const next = { ...( attrs.ratios || {} ) };
		next[ device ] = ratios;
		setAttributes( { ratios: next } );
		if ( device === 'base' && count < ratios.length ) {
			setCount( ratios.length );
		}
	};
	const addLabel = isCard
		? __( 'カードを追加', 'wp-neco' )
		: __( '枠を追加', 'wp-neco' );
	const blockProps = useBlockProps( { ref, className, style } );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		template: [ box(), box() ],
		templateLock: false,
		// The add button sits in its own row under the boxes (editor.css).
		renderAppender: () =>
			count < MAX_BOXES ? (
				<Button
					className="neco-container__add"
					variant="secondary"
					icon="plus"
					onClick={ addBox }
				>
					{ addLabel }
				</Button>
			) : null,
	} );

	const setRatios = ( ratios: number[] | undefined ) => {
		const next = { ...( attrs.ratios || {} ) };
		if ( ratios ) {
			next[ device ] = ratios;
		} else {
			delete next[ device ];
		}
		setAttributes( { ratios: next } );
	};

	const showHandles =
		isSelected &&
		attrs.mode === 'grid' &&
		! attrs.bento &&
		! ( ( attrs.itemWidth ?? 0 ) > 0 ) &&
		current.length > 1;

	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						icon="plus"
						label={ addLabel }
						onClick={ addBox }
						disabled={ count >= MAX_BOXES }
					/>
					<ToolbarButton
						icon="minus"
						label={
							isCard
								? __( '最後のカードを削除', 'wp-neco' )
								: __( '最後の枠を削除', 'wp-neco' )
						}
						onClick={ () => setCount( count - 1 ) }
						disabled={ count <= 1 }
					/>
				</ToolbarGroup>
			</BlockControls>
			<InspectorControls>
				<PanelBody title={ __( '並べ方', 'wp-neco' ) }>
					<p className="components-base-control__help neco-container__intro">
						{ isCard
							? __(
									'ベント：大きさの違うカードを組み合わせて並べます。カード1枚が1つのグループで、中に見出し・文章・画像などを自由に入れられます。形 a は1枚目が大きく、2〜5枚目が小さいカードです。6枚目からは小さいカードとして続きます。',
									'wp-neco'
							  )
							: __(
									'中の枠（グループ）を、決めた列の比率で横に並べます。枠の中には見出し・文章・画像など何でも入れられます。枠が列より多いと次の段に折り返します。',
									'wp-neco'
							  ) }
					</p>
					<RangeControl
						label={
							isCard
								? __( 'カードの数', 'wp-neco' )
								: __( '枠の数', 'wp-neco' )
						}
						help={ __(
							'減らすと、最後の枠から削除します（取り消しで戻せます）。',
							'wp-neco'
						) }
						min={ 1 }
						max={ MAX_BOXES }
						value={ count }
						onChange={ ( value?: number ) =>
							value !== undefined && setCount( value )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '方式', 'wp-neco' ) }
						value={ attrs.bento ? 'bento' : attrs.mode }
						options={ [
							{
								value: 'grid',
								label: __( 'グリッド（列の比率）', 'wp-neco' ),
							},
							{
								value: 'bento',
								label: __(
									'ベント（大小のカード）',
									'wp-neco'
								),
							},
							{
								value: 'flex',
								label: __(
									'フレックス（自由に並べる）',
									'wp-neco'
								),
							},
						] }
						onChange={ ( value: string ) =>
							setAttributes(
								value === 'bento'
									? {
											mode: 'grid',
											bento: attrs.bento || 'a',
									  }
									: { mode: value, bento: '' }
							)
						}
					/>
					{ attrs.mode === 'grid' && ! attrs.bento && (
						<>
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __( 'カードの幅で並べる', 'wp-neco' ) }
								help={ __(
									'中の枠（カード）をすべて同じ幅にして、画面に入るだけ横に並べます。列の数は画面の幅に合わせて自動で変わります。',
									'wp-neco'
								) }
								checked={ ( attrs.itemWidth ?? 0 ) > 0 }
								onChange={ ( on: boolean ) =>
									setAttributes( { itemWidth: on ? 280 : 0 } )
								}
							/>
							{ ( attrs.itemWidth ?? 0 ) > 0 && (
								<>
									<RangeControl
										__nextHasNoMarginBottom
										__next40pxDefaultSize
										label={ __(
											'カード1枚の幅（px）',
											'wp-neco'
										) }
										value={ attrs.itemWidth }
										min={ 120 }
										max={ 800 }
										step={ 10 }
										onChange={ ( itemWidth?: number ) =>
											setAttributes( {
												itemWidth: itemWidth ?? 280,
											} )
										}
									/>
									<SelectControl
										__nextHasNoMarginBottom
										__next40pxDefaultSize
										label={ __(
											'行の余りの扱い',
											'wp-neco'
										) }
										value={ attrs.itemFit ?? 'fill' }
										options={ [
											{
												value: 'fill',
												label: __(
													'カードを少し広げて行を埋める',
													'wp-neco'
												),
											},
											{
												value: 'center',
												label: __(
													'幅を守って中央にそろえる',
													'wp-neco'
												),
											},
											{
												value: 'start',
												label: __(
													'幅を守って左から並べる',
													'wp-neco'
												),
											},
										] }
										onChange={ ( itemFit: string ) =>
											setAttributes( { itemFit } )
										}
									/>
								</>
							) }
						</>
					) }
					{ attrs.mode === 'grid' &&
						! attrs.bento &&
						! ( ( attrs.itemWidth ?? 0 ) > 0 ) && (
							<>
								<Notice
									status="info"
									isDismissible={ false }
									className="neco-container__device"
								>
									{ sprintf(
										/* translators: %s: device name */
										__(
											'%s の比率を編集しています。端末の切り替えはエディター上部のプレビューから行います。',
											'wp-neco'
										),
										DEVICE_LABEL[ device ]
									) }
								</Notice>
								<div
									className="neco-container__layouts"
									role="group"
									aria-label={ __(
										'横に並べる数',
										'wp-neco'
									) }
								>
									<span className="components-base-control__label">
										{ __( '横に並べる数', 'wp-neco' ) }
									</span>
									<div className="neco-container__layout-buttons">
										{ LAYOUTS.map( ( layout ) => {
											const on =
												formatRatios( current ) ===
												formatRatios( layout.ratios );
											return (
												<Button
													key={ layout.label }
													size="compact"
													variant={
														on
															? 'primary'
															: 'secondary'
													}
													aria-pressed={ on }
													onClick={ () =>
														setLayout(
															layout.ratios
														)
													}
												>
													{ layout.label }
												</Button>
											);
										} ) }
									</div>
								</div>
								<RangeControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __( '列の数', 'wp-neco' ) }
									value={ current.length }
									min={ 1 }
									max={ 6 }
									help={ __(
										'列を増やすと、足りない枠を右に追加します。枠が列より多いときは次の段に折り返します。',
										'wp-neco'
									) }
									onChange={ ( columns?: number ) => {
										const n = columns ?? 1;
										const next = current.slice( 0, n );
										while ( next.length < n ) {
											next.push( 1 );
										}
										setRatios( next );
										if ( device === 'base' && count < n ) {
											setCount( n );
										}
									} }
								/>
								<TextControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __( '列の比率', 'wp-neco' ) }
									help={ __(
										'例：1:2、1:1:1。ブロック上の境目をドラッグしても変えられます。',
										'wp-neco'
									) }
									value={
										ratioText ?? formatRatios( current )
									}
									onChange={ ( text: string ) => {
										setRatioText( text );
										const parsed = parseRatios( text );
										if ( parsed ) {
											setRatios( parsed );
										}
									} }
									onBlur={ () => setRatioText( null ) }
								/>
								{ device !== 'base' && (
									<ToggleControl
										__nextHasNoMarginBottom
										label={ sprintf(
											/* translators: %s: device name */
											__(
												'%s では大きい画面の比率を使う',
												'wp-neco'
											),
											DEVICE_LABEL[ device ]
										) }
										checked={ ! ownRatios }
										onChange={ ( inherit: boolean ) =>
											setRatios(
												inherit
													? undefined
													: [ ...current ]
											)
										}
									/>
								) }
							</>
						) }
					{ attrs.mode === 'grid' && attrs.bento && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( 'ベントの形', 'wp-neco' ) }
								value={ attrs.bento }
								options={ [
									{
										value: 'a',
										label: __(
											'大1＋小（4列）',
											'wp-neco'
										),
									},
									{
										value: 'b',
										label: __(
											'縦長＋横長（3列）',
											'wp-neco'
										),
									},
									{
										value: 'c',
										label: __(
											'横長を交互に（4列）',
											'wp-neco'
										),
									},
								] }
								onChange={ ( bento: string ) =>
									setAttributes( { bento } )
								}
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '1段の最小の高さ', 'wp-neco' ) }
								value={ attrs.rowMin }
								onChange={ ( rowMin: string ) =>
									setAttributes( { rowMin } )
								}
							/>
						</>
					) }
					{ attrs.mode === 'flex' && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '向き', 'wp-neco' ) }
								value={ attrs.flexDirection }
								options={ [
									{
										value: 'row',
										label: __( '横に並べる', 'wp-neco' ),
									},
									{
										value: 'column',
										label: __( '縦に並べる', 'wp-neco' ),
									},
								] }
								onChange={ ( flexDirection: string ) =>
									setAttributes( { flexDirection } )
								}
							/>
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'入りきらないときは折り返す',
									'wp-neco'
								) }
								checked={ attrs.flexWrap }
								onChange={ ( flexWrap: boolean ) =>
									setAttributes( { flexWrap } )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '寄せ方', 'wp-neco' ) }
								value={ attrs.justify }
								options={ [
									{
										value: 'start',
										label: __( '先頭に寄せる', 'wp-neco' ),
									},
									{
										value: 'center',
										label: __( '中央', 'wp-neco' ),
									},
									{
										value: 'end',
										label: __( '末尾に寄せる', 'wp-neco' ),
									},
									{
										value: 'space-between',
										label: __( '両端に広げる', 'wp-neco' ),
									},
								] }
								onChange={ ( justify: string ) =>
									setAttributes( { justify } )
								}
							/>
						</>
					) }
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '縦の揃え', 'wp-neco' ) }
						value={ attrs.alignItems }
						options={ [
							{
								value: 'stretch',
								label: __( '高さを揃える', 'wp-neco' ),
							},
							{ value: 'start', label: __( '上', 'wp-neco' ) },
							{ value: 'center', label: __( '中央', 'wp-neco' ) },
							{ value: 'end', label: __( '下', 'wp-neco' ) },
						] }
						onChange={ ( alignItems: string ) =>
							setAttributes( { alignItems } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '間隔', 'wp-neco' ) }
						value={ attrs.gap }
						options={ [
							{ value: '0', label: __( 'なし', 'wp-neco' ) },
							...( spacingSizes ?? [] ).map( ( size: any ) => ( {
								value: `var:preset|spacing|${ size.slug }`,
								label: size.name,
							} ) ),
						] }
						onChange={ ( gap: string ) => setAttributes( { gap } ) }
					/>
				</PanelBody>
				<PanelBody
					title={ __( '枠の中の画像をそろえる', 'wp-neco' ) }
					initialOpen={ !! attrs.boxMedia }
				>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '画像の大きさをそろえる', 'wp-neco' ) }
						help={ __(
							'中の枠（カード）それぞれの最初の画像を、同じ形の枠にそろえます。カード風のグループでも、WP-NECO カードでも使えます。縦横比のそろわない画像を並べても、カードの高さがそろいます。',
							'wp-neco'
						) }
						checked={ !! attrs.boxMedia }
						onChange={ ( boxMedia: boolean ) =>
							setAttributes( { boxMedia } )
						}
					/>
					{ attrs.boxMedia && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '画像の縦横比', 'wp-neco' ) }
								value={
									( attrs.boxMediaRatio ?? '4/3' ) as any
								}
								options={ [
									{
										value: 'auto',
										label: __( '元の比率', 'wp-neco' ),
									},
									{ value: '16/9', label: '16:9' },
									{ value: '4/3', label: '4:3' },
									{ value: '1/1', label: '1:1' },
									{ value: '3/4', label: '3:4' },
								] }
								onChange={ ( boxMediaRatio: string ) =>
									setAttributes( { boxMediaRatio } )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '画像の収め方', 'wp-neco' ) }
								help={
									( attrs.boxMediaFit ?? 'contain' ) ===
									'contain'
										? __(
												'画像全体を枠に収め、足りないところ（縦長なら左右、横長なら上下）を余白で埋めます。「元の比率」のときは 4:3 の枠です。',
												'wp-neco'
										  )
										: __(
												'枠いっぱいに広げ、はみ出したところを切り取ります。',
												'wp-neco'
										  )
								}
								value={
									( attrs.boxMediaFit ?? 'contain' ) as any
								}
								options={ [
									{
										value: 'cover',
										label: __(
											'枠いっぱい（はみ出しは切り取る）',
											'wp-neco'
										),
									},
									{
										value: 'contain',
										label: __(
											'画像全体を見せる（余白を入れる）',
											'wp-neco'
										),
									},
								] }
								onChange={ ( boxMediaFit: string ) =>
									setAttributes( { boxMediaFit } )
								}
							/>
							{ ( attrs.boxMediaFit ?? 'contain' ) ===
								'contain' && (
								<div className="neco-container__media-bg">
									<span className="components-base-control__label">
										{ __( '余白の色', 'wp-neco' ) }
									</span>
									<ColorPalette
										colors={ ( palette as any[] ) ?? [] }
										value={ attrs.boxMediaBg || undefined }
										onChange={ ( boxMediaBg?: string ) =>
											setAttributes( {
												boxMediaBg: boxMediaBg ?? '',
											} )
										}
										clearable
									/>
								</div>
							) }
						</>
					) }
				</PanelBody>
			</InspectorControls>
			<div { ...innerBlocksProps }>
				{ innerBlocksProps.children }
				{ showHandles && (
					<RatioHandles
						container={ element }
						ratios={ current }
						onPreview={ setPreview }
						onChange={ ( ratios ) => {
							setPreview( null );
							setRatios( ratios );
						} }
					/>
				) }
			</div>
		</>
	);
}

function Save( { attributes }: any ) {
	const { className, style } = classesAndStyle(
		attributes as ContainerAttributes
	);
	const blockProps = useBlockProps.save( { className, style } );
	const innerBlocksProps = useInnerBlocksProps.save( blockProps );
	return <div { ...innerBlocksProps } />;
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: Save,
} );

registerBlockVariation( 'neco/container', {
	name: 'bento',
	title: __( 'WP-NECO ベント', 'wp-neco' ),
	description: __( '大小のカードを組み合わせたグリッドです。', 'wp-neco' ),
	icon: 'grid-view',
	attributes: { mode: 'grid', bento: 'a' },
	innerBlocks: [
		box( true ),
		box( true ),
		box( true ),
		box( true ),
		box( true ),
	],
	scope: [ 'inserter', 'transform' ],
	isActive: ( attributes: any ) => Boolean( attributes.bento ),
} );

/**
 * Same layout as the quick buttons: columns side by side on PC, stacked on phones.
 * @param n
 */
const sideBySide = ( n: number ) => ( attributes: any ) =>
	attributes.mode === 'grid' &&
	! attributes.bento &&
	! ( ( attributes.itemWidth ?? 0 ) > 0 ) &&
	attributes.ratios?.base?.length === n &&
	attributes.ratios.base.every( ( r: number ) => r === 1 );

registerBlockVariation( 'neco/container', {
	name: 'three',
	title: __( 'WP-NECO コンテナ（横に3つ）', 'wp-neco' ),
	description: __(
		'枠を3つ横に並べます（スマホでは縦に積みます）。',
		'wp-neco'
	),
	icon: 'columns',
	keywords: [ '3列', '3カラム', '横並び', 'three columns' ],
	attributes: {
		mode: 'grid',
		bento: '',
		ratios: { base: [ 1, 1, 1 ], mobile: [ 1 ] },
	},
	innerBlocks: [ box(), box(), box() ],
	scope: [ 'inserter' ],
	isActive: sideBySide( 3 ),
} );

registerBlockVariation( 'neco/container', {
	name: 'four',
	title: __( 'WP-NECO コンテナ（横に4つ）', 'wp-neco' ),
	description: __(
		'枠を4つ横に並べます（タブレットでは2つずつ、スマホでは縦に積みます）。',
		'wp-neco'
	),
	icon: 'columns',
	keywords: [ '4列', '4カラム', '横並び', 'four columns' ],
	attributes: {
		mode: 'grid',
		bento: '',
		ratios: { base: [ 1, 1, 1, 1 ], tablet: [ 1, 1 ], mobile: [ 1 ] },
	},
	innerBlocks: [ box(), box(), box(), box() ],
	scope: [ 'inserter' ],
	isActive: sideBySide( 4 ),
} );
