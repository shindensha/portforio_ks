/**
 * WP-NECO カード (neco/card).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
	useSettings,
} from '@wordpress/block-editor';
import {
	ColorPalette,
	PanelBody,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import metadata from './block.json';
import './style.css';

export function cardProps( attributes: any ) {
	const style: Record< string, string > = {};
	if ( attributes.mediaRatio !== 'auto' ) {
		style[ '--neco-card-ratio' ] = attributes.mediaRatio.replace(
			'/',
			' / '
		);
	}
	if ( attributes.mediaFit === 'contain' && attributes.mediaBg ) {
		style[ '--neco-card-media-bg' ] = attributes.mediaBg;
	}
	return {
		className: [
			`is-layout-${ attributes.layout }`,
			attributes.stretchedLink ? 'has-stretched-link' : '',
			attributes.mediaFit === 'contain' ? 'is-media-contain' : '',
			attributes.equalHeight ? 'is-equal-height' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style: Object.keys( style ).length ? style : undefined,
	};
}

/**
 * The cards placed in the same row as this one: its sibling cards, or, when each card sits in
 * its own column (カラム), the cards in the other columns of those columns.
 * @param select
 * @param clientId
 */
export function rowCards( select: any, clientId: string ): string[] {
	const store = select( 'core/block-editor' );
	const parent = store.getBlockRootClientId( clientId );
	if ( ! parent ) {
		return [ clientId ];
	}
	const cardsIn = ( id: string ) =>
		store
			.getBlockOrder( id )
			.filter( ( c: string ) => store.getBlockName( c ) === 'neco/card' );
	if ( store.getBlockName( parent ) === 'core/column' ) {
		const columns = store.getBlockRootClientId( parent );
		if ( columns ) {
			return store
				.getBlockOrder( columns )
				.flatMap( ( column: string ) => cardsIn( column ) );
		}
	}
	return cardsIn( parent );
}

const TEMPLATE: any[] = [
	[ 'core/image', { sizeSlug: 'large' } ],
	[
		'core/heading',
		{ level: 3, placeholder: __( 'カードの見出し', 'wp-neco' ) },
	],
	[ 'core/paragraph', { placeholder: __( '説明文を入力', 'wp-neco' ) } ],
	[
		'core/buttons',
		{},
		[ [ 'core/button', { className: 'is-style-neco-arrow' } ] ],
	],
];

function Edit( { attributes, setAttributes, clientId }: any ) {
	const [ palette ] = useSettings( 'color.palette' );
	const row = useSelect(
		( select: any ) => rowCards( select, clientId ),
		[ clientId ]
	);
	const { updateBlockAttributes } = useDispatch( 'core/block-editor' ) as any;
	const blockProps = useBlockProps( cardProps( attributes ) );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		template: TEMPLATE,
	} );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'カード', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'レイアウト', 'wp-neco' ) }
						value={ attributes.layout }
						options={ [
							{
								value: 'vertical',
								label: __( '縦（画像が上）', 'wp-neco' ),
							},
							{
								value: 'horizontal',
								label: __( '横（画像が左）', 'wp-neco' ),
							},
						] }
						onChange={ ( layout: string ) =>
							setAttributes( { layout } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '画像の縦横比', 'wp-neco' ) }
						value={ attributes.mediaRatio }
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
						onChange={ ( mediaRatio: string ) =>
							setAttributes( { mediaRatio } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '画像の収め方', 'wp-neco' ) }
						help={
							attributes.mediaFit === 'contain'
								? __(
										'画像全体を枠の中に収め、足りないところ（縦長なら左右、横長なら上下）を余白で埋めます。カードの高さがそろいます。「元の比率」のときは 4:3 の枠になります。',
										'wp-neco'
								  )
								: __(
										'枠いっぱいに広げ、はみ出したところを切り取ります。',
										'wp-neco'
								  )
						}
						value={ attributes.mediaFit }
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
						onChange={ ( mediaFit: string ) =>
							setAttributes( { mediaFit } )
						}
					/>
					{ attributes.mediaFit === 'contain' && (
						<div className="neco-card__media-bg">
							<span className="components-base-control__label">
								{ __( '余白の色', 'wp-neco' ) }
							</span>
							<ColorPalette
								colors={ ( palette as any[] ) ?? [] }
								value={ attributes.mediaBg || undefined }
								onChange={ ( mediaBg?: string ) =>
									setAttributes( { mediaBg: mediaBg ?? '' } )
								}
								clearable
							/>
						</div>
					) }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '隣のカードと高さをそろえる', 'wp-neco' ) }
						help={
							row.length > 1
								? __(
										'同じ並びのカードすべてに設定します。短いカードは下に余白ができ、最後のボタンはカードの下端にそろいます。',
										'wp-neco'
								  )
								: __(
										'横に並べたカードの高さを、いちばん高いカードに合わせます。',
										'wp-neco'
								  )
						}
						checked={ !! attributes.equalHeight }
						onChange={ ( equalHeight: boolean ) =>
							updateBlockAttributes(
								row.includes( clientId ) ? row : [ clientId ],
								{ equalHeight }
							)
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'カード全体をリンクにする', 'wp-neco' ) }
						help={ __(
							'見出しに付けたリンクが、カードのどこを押しても開くようになります。ボタンは個別に押せます。',
							'wp-neco'
						) }
						checked={ attributes.stretchedLink }
						onChange={ ( stretchedLink: boolean ) =>
							setAttributes( { stretchedLink } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...innerBlocksProps } />
		</>
	);
}

function Save( { attributes }: any ) {
	const blockProps = useBlockProps.save( cardProps( attributes ) );
	return <div { ...useInnerBlocksProps.save( blockProps ) } />;
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
