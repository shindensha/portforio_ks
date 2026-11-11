/**
 * WP-NECO カード (neco/card).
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

function cardProps( attributes: any ) {
	return {
		className: [
			`is-layout-${ attributes.layout }`,
			attributes.stretchedLink ? 'has-stretched-link' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style:
			attributes.mediaRatio !== 'auto'
				? ( {
						'--neco-card-ratio': attributes.mediaRatio.replace(
							'/',
							' / '
						),
				  } as Record< string, string > )
				: undefined,
	};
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

function Edit( { attributes, setAttributes }: any ) {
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
