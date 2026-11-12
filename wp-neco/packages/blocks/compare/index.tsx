/**
 * WP-NECO 比較表 (neco/compare) — plans or products in columns (neco/compare-column). On
 * phones the columns stack, or scroll sideways.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl, ToggleControl } from '@wordpress/components';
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

function Edit( { attributes: a, setAttributes }: any ) {
	const innerBlocksProps = useInnerBlocksProps( useBlockProps( props( a ) ), {
		template: [
			COLUMN( 'ライト', '月額 500円' ),
			COLUMN( 'スタンダード', '月額 1,200円', true ),
			COLUMN( 'プロ', '月額 3,000円' ),
		],
		allowedBlocks: [ 'neco/compare-column' ],
		orientation: 'horizontal',
	} );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '比較表', 'wp-neco' ) }>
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
