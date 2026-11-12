/**
 * WP-NECO ステップの項目 (neco/step) — one step: a title and any blocks.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	RichText,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import metadata from './block.json';

function StepEdit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps();
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-step__body' },
		{
			template: [
				[
					'core/paragraph',
					{ placeholder: __( 'この手順の説明', 'wp-neco' ) },
				],
			],
		}
	);
	return (
		<section { ...blockProps }>
			<RichText
				tagName="h3"
				className="neco-step__title"
				value={ a.title }
				placeholder={ __( '手順の見出し', 'wp-neco' ) }
				onChange={ ( title: string ) => setAttributes( { title } ) }
			/>
			<div { ...innerBlocksProps } />
		</section>
	);
}

function StepSave( { attributes: a }: any ) {
	return (
		<section { ...useBlockProps.save() }>
			<RichText.Content
				tagName="h3"
				className="neco-step__title"
				value={ a.title }
			/>
			<div
				{ ...useInnerBlocksProps.save( {
					className: 'neco-step__body',
				} ) }
			/>
		</section>
	);
}

registerBlockType( metadata as any, { edit: StepEdit, save: StepSave } );
