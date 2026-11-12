/**
 * WP-NECO 比較表の列 (neco/compare-column).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import metadata from './block.json';

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( {
		className: `neco-compare__column${
			a.highlight ? ' is-highlight' : ''
		}`,
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-compare__body' },
		{ template: [ [ 'core/heading', { level: 3 } ], [ 'core/paragraph' ] ] }
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '列', 'wp-neco' ) }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'この列を強調（おすすめ）', 'wp-neco' ) }
						checked={ a.highlight }
						onChange={ ( highlight: boolean ) =>
							setAttributes( { highlight } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'バッジの文字', 'wp-neco' ) }
						help={ __(
							'例：おすすめ、人気No.1。空なら表示しません。',
							'wp-neco'
						) }
						value={ a.badge }
						onChange={ ( badge: string ) =>
							setAttributes( { badge } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				{ a.badge && (
					<p className="neco-compare__badge">{ a.badge }</p>
				) }
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<div
			{ ...useBlockProps.save( {
				className: `neco-compare__column${
					a.highlight ? ' is-highlight' : ''
				}`,
			} ) }
		>
			{ a.badge && <p className="neco-compare__badge">{ a.badge }</p> }
			<div
				{ ...useInnerBlocksProps.save( {
					className: 'neco-compare__body',
				} ) }
			/>
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
