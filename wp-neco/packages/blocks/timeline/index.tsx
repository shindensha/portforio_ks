/**
 * WP-NECO タイムライン (neco/timeline) — items joined by a line (history, steps). Saved as an
 * ordered list so the order is announced.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl } from '@wordpress/components';
import { colorCss } from '../shared/design';
import { ColorField } from '../shared/controls';
import metadata from './block.json';
import './style.css';

function props( a: any ) {
	return {
		className: [
			`is-layout-${ a.layout }`,
			`is-marker-${ a.markerStyle }`,
		].join( ' ' ),
		style: {
			'--neco-timeline-color': colorCss( a.lineColor, '#0f6b5c' ),
		} as Record< string, string >,
	};
}

const TEMPLATE: any[] = [
	[ 'neco/timeline-item', { date: '2020' } ],
	[ 'neco/timeline-item', { date: '2023' } ],
	[ 'neco/timeline-item', { date: '2026' } ],
];

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( props( a ) );
	const innerBlocksProps = useInnerBlocksProps(
		{ ...blockProps },
		{ template: TEMPLATE, allowedBlocks: [ 'neco/timeline-item' ] }
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'タイムライン', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '並べ方', 'wp-neco' ) }
						help={ __(
							'スマホではどちらも左寄せになります。',
							'wp-neco'
						) }
						value={ a.layout }
						options={ [
							{ value: 'left', label: __( '左に線', 'wp-neco' ) },
							{
								value: 'alternate',
								label: __( '中央に線（左右交互）', 'wp-neco' ),
							},
						] }
						onChange={ ( layout: string ) =>
							setAttributes( { layout } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '目印', 'wp-neco' ) }
						value={ a.markerStyle }
						options={ [
							{ value: 'dot', label: __( '点', 'wp-neco' ) },
							{ value: 'ring', label: __( '輪', 'wp-neco' ) },
							{ value: 'number', label: __( '番号', 'wp-neco' ) },
						] }
						onChange={ ( markerStyle: string ) =>
							setAttributes( { markerStyle } )
						}
					/>
					<ColorField
						label={ __( '線と目印の色', 'wp-neco' ) }
						value={ a.lineColor }
						onChange={ ( lineColor: string ) =>
							setAttributes( { lineColor } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<ol { ...innerBlocksProps } />
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<ol
			{ ...useInnerBlocksProps.save( useBlockProps.save( props( a ) ) ) }
		/>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
