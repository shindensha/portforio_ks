/**
 * WP-NECO タブの中身 (neco/tab) — editor. The title is edited in the tab bar of the parent.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InnerBlocks,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { PanelBody, TextControl } from '@wordpress/components';
import metadata from './block.json';

const TEMPLATE: any[] = [
	[ 'core/paragraph', { placeholder: __( 'タブの中身を入力', 'wp-neco' ) } ],
];

function Edit( { attributes, setAttributes }: any ) {
	const blockProps = useBlockProps( { className: 'neco-tabs__panel' } );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		template: TEMPLATE,
		templateLock: false,
	} );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'タブ', 'wp-neco' ) }>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'タブの見出し', 'wp-neco' ) }
						value={ attributes.title }
						onChange={ ( title: string ) =>
							setAttributes( { title } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...innerBlocksProps } />
		</>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: () => <InnerBlocks.Content />,
} );
