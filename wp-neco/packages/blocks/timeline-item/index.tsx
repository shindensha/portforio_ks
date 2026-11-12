/**
 * WP-NECO タイムラインの項目 (neco/timeline-item).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	RichText,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import metadata from './block.json';

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( { className: 'neco-timeline__item' } );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-timeline__body' },
		{
			template: [
				[
					'core/heading',
					{ level: 3, placeholder: __( '出来事', 'wp-neco' ) },
				],
				[ 'core/paragraph', { placeholder: __( '説明', 'wp-neco' ) } ],
			],
		}
	);
	return (
		<li { ...blockProps }>
			<RichText
				tagName="p"
				className="neco-timeline__date"
				value={ a.date }
				allowedFormats={ [] }
				placeholder={ __( '日付・年', 'wp-neco' ) }
				onChange={ ( date: string ) => setAttributes( { date } ) }
			/>
			<div { ...innerBlocksProps } />
		</li>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<li { ...useBlockProps.save( { className: 'neco-timeline__item' } ) }>
			{ a.date && (
				<RichText.Content
					tagName="p"
					className="neco-timeline__date"
					value={ a.date }
				/>
			) }
			<div
				{ ...useInnerBlocksProps.save( {
					className: 'neco-timeline__body',
				} ) }
			/>
		</li>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
