/**
 * WP-NECO レイヤー (neco/layer): children are placed by percentage; the document order stays the
 * reading and focus order, and the stacking order changes only through z.
 */
import { __ } from '@wordpress/i18n';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { Button, PanelBody } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import metadata from './block.json';
import { useFields } from '../shared/controls';
import { num } from '../shared/design';
import './style.css';
import './editor.css';

export function layerProps( a: any ) {
	const style: Record< string, string > = {
		'--neco-layer-min-h': `${ num( a.minHeight, 480, 0, 3000 ) }px`,
	};
	if ( a.aspectRatio ) {
		style[ '--neco-layer-ratio' ] = a.aspectRatio.replace( '/', ' / ' );
	}
	if ( a.mobileMinHeight ) {
		style[ '--neco-layer-min-hm' ] = `${ num(
			a.mobileMinHeight,
			0,
			0,
			3000
		) }px`;
	}
	return {
		className: [
			`is-mobile-${ a.mobileMode }`,
			a.aspectRatio ? 'has-ratio' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style,
	};
}

const TEMPLATE: any[] = [
	[
		'neco/layer-item',
		{ x: 4, y: 8, w: 56, z: 1 },
		[ [ 'core/image', {} ] ],
	],
	[
		'neco/layer-item',
		{ x: 48, y: 40, w: 44, z: 2 },
		[
			[
				'core/heading',
				{ level: 2, placeholder: __( '重ねる見出し', 'wp-neco' ) },
			],
			[ 'core/paragraph', { placeholder: __( '文章', 'wp-neco' ) } ],
		],
	],
];

function Edit( { attributes: a, setAttributes, clientId }: any ) {
	const blockProps = useBlockProps( layerProps( a ) );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		allowedBlocks: [ 'neco/layer-item' ],
		template: TEMPLATE,
		renderAppender: false,
	} );
	const { range, select } = useFields( a, setAttributes );
	const count = useSelect(
		( s: any ) => s( 'core/block-editor' ).getBlockCount( clientId ),
		[ clientId ]
	);
	const { insertBlock } = useDispatch( 'core/block-editor' ) as any;
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'レイヤー', 'wp-neco' ) }>
					{ select( 'aspectRatio', __( '縦横比', 'wp-neco' ), [
						{
							value: '',
							label: __(
								'指定しない（最小の高さを使う）',
								'wp-neco'
							),
						},
						{ value: '16/9', label: '16:9' },
						{ value: '21/9', label: '21:9' },
						{ value: '4/3', label: '4:3' },
						{ value: '1/1', label: '1:1' },
						{ value: '3/4', label: '3:4' },
					] ) }
					{ range(
						'minHeight',
						__( '最小の高さ（px）', 'wp-neco' ),
						0,
						3000,
						480
					) }
					{ select( 'mobileMode', __( 'スマホでの表示', 'wp-neco' ), [
						{
							value: 'stack',
							label: __( '並び順に縦に並べる', 'wp-neco' ),
						},
						{
							value: 'keep',
							label: __( 'PC と同じ重なりのまま縮小', 'wp-neco' ),
						},
					] ) }
					{ a.mobileMode === 'keep' &&
						range(
							'mobileMinHeight',
							__(
								'スマホの最小の高さ（px、0 で PC と同じ）',
								'wp-neco'
							),
							0,
							3000,
							0
						) }
					<Button
						variant="secondary"
						onClick={ () =>
							insertBlock(
								createBlock(
									'neco/layer-item',
									{ x: 20, y: 20, w: 40, z: count + 1 },
									[ createBlock( 'core/paragraph' ) ]
								),
								count,
								clientId
							)
						}
					>
						{ __( '項目を追加', 'wp-neco' ) }
					</Button>
				</PanelBody>
			</InspectorControls>
			<div { ...innerBlocksProps } />
		</>
	);
}

registerBlockType(
	metadata as any,
	{
		edit: Edit,
		save: ( { attributes }: any ) => (
			<div
				{ ...useInnerBlocksProps.save(
					useBlockProps.save( layerProps( attributes ) )
				) }
			/>
		),
	} as any
);
