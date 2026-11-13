/**
 * WP-NECO 比較表 (neco/compare) — plans or products in columns (neco/compare-column). On
 * phones the columns stack, or scroll sideways.
 */
import { __ } from '@wordpress/i18n';
import {
	createBlocksFromInnerBlocksTemplate,
	registerBlockType,
} from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	RangeControl,
	SelectControl,
	ToggleControl,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import metadata from './block.json';
import './style.css';

const COLUMN = ( name: string, price: string, highlight = false ): any => [
	'neco/compare-column',
	{ highlight, badge: highlight ? 'おすすめ' : '' },
	[
		[ 'core/heading', { level: 3, content: name } ],
		[
			'core/paragraph',
			{ content: price, className: 'neco-compare__price' },
		],
		[
			'core/list',
			{},
			[ [ 'core/list-item', { content: '特徴を入力' } ] ],
		],
		[ 'core/buttons', {}, [ [ 'core/button', { text: '申し込む' } ] ] ],
	],
];

function props( a: any ) {
	return {
		className: [
			`is-mobile-${ a.columnsMobile }`,
			a.equalHeight ? 'is-equal-height' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
	};
}

const MAX_COLUMNS = 8;

function Edit( { attributes: a, setAttributes, clientId }: any ) {
	const columnIds: string[] = useSelect(
		( select: any ) =>
			select( blockEditorStore ).getBlockOrder( clientId ) as string[],
		[ clientId ]
	);
	const { insertBlocks, removeBlocks } = useDispatch(
		blockEditorStore
	) as any;
	const count = columnIds.length;
	// Adds plain columns at the end, or removes columns from the end (undo restores them).
	const setCount = ( next: number ) => {
		const target = Math.max( 1, Math.min( MAX_COLUMNS, next ) );
		if ( target > count ) {
			insertBlocks(
				createBlocksFromInnerBlocksTemplate(
					Array.from( { length: target - count }, () =>
						COLUMN( 'プラン名', '月額 0円' )
					)
				),
				count,
				clientId,
				false
			);
		} else if ( target < count ) {
			removeBlocks( columnIds.slice( target ), false );
		}
	};
	const blockProps = useBlockProps( props( a ) );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		template: [
			COLUMN( 'ライト', '月額 500円' ),
			COLUMN( 'スタンダード', '月額 1,200円', true ),
			COLUMN( 'プロ', '月額 3,000円' ),
		],
		allowedBlocks: [ 'neco/compare-column' ],
		orientation: 'horizontal',
		// A 「列を追加」 button in the row under the columns (see style.css).
		renderAppender: () =>
			count < MAX_COLUMNS ? (
				<Button
					className="neco-compare__add"
					variant="secondary"
					icon="plus"
					onClick={ () => setCount( count + 1 ) }
				>
					{ __( '列を追加', 'wp-neco' ) }
				</Button>
			) : null,
	} );
	return (
		<>
			<BlockControls>
				<ToolbarGroup>
					<ToolbarButton
						icon="plus"
						label={ __( '列を追加', 'wp-neco' ) }
						onClick={ () => setCount( count + 1 ) }
						disabled={ count >= MAX_COLUMNS }
					/>
					<ToolbarButton
						icon="minus"
						label={ __( '最後の列を削除', 'wp-neco' ) }
						onClick={ () => setCount( count - 1 ) }
						disabled={ count <= 1 }
					/>
				</ToolbarGroup>
			</BlockControls>
			<InspectorControls>
				<PanelBody title={ __( '比較表', 'wp-neco' ) }>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '列の数', 'wp-neco' ) }
						help={ __(
							'減らすと、右端の列から削除します（取り消しで戻せます）。特定の列を消すときは、その列を選んで削除してください。',
							'wp-neco'
						) }
						min={ 1 }
						max={ MAX_COLUMNS }
						value={ count }
						onChange={ ( value?: number ) =>
							value !== undefined && setCount( value )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'スマホでの表示', 'wp-neco' ) }
						value={ a.columnsMobile }
						options={ [
							{
								value: 'stack',
								label: __( '縦に並べる', 'wp-neco' ),
							},
							{
								value: 'scroll',
								label: __( '横にスクロール', 'wp-neco' ),
							},
						] }
						onChange={ ( columnsMobile: string ) =>
							setAttributes( { columnsMobile } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'列の高さを揃え、ボタンを下端に揃える',
							'wp-neco'
						) }
						checked={ a.equalHeight }
						onChange={ ( equalHeight: boolean ) =>
							setAttributes( { equalHeight } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...innerBlocksProps } />
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<div
			{ ...useInnerBlocksProps.save( useBlockProps.save( props( a ) ) ) }
		/>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
