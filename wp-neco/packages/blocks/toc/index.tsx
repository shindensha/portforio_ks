/**
 * WP-NECO 目次 (neco/toc) — editor. The preview lists the headings of the blocks being edited;
 * the public page builds the list from the rendered content (Toc.php), so it always matches.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl, ToggleControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import metadata from './block.json';
import { collectHeadings, numberItems } from './model';
import './style.css';

function Edit( { attributes, setAttributes }: any ) {
	const { title, maxLevel, collapsible, initiallyOpen, numbered } =
		attributes;
	const blocks = useSelect(
		( select: any ) => select( 'core/block-editor' ).getBlocks(),
		[]
	);
	const items = collectHeadings( blocks, maxLevel || 3 );
	const numbers = numberItems( items );
	const top = items.length ? Math.min( ...items.map( ( i ) => i.level ) ) : 2;
	const blockProps = useBlockProps( {
		className: numbered
			? 'is-numbered is-editor-preview'
			: 'is-editor-preview',
	} );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '目次', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '表示する見出し', 'wp-neco' ) }
						value={ String( maxLevel || 3 ) }
						options={ [ 2, 3, 4, 5, 6 ].map( ( n ) => ( {
							value: String( n ),
							label:
								n === 2
									? __( 'H2 だけ', 'wp-neco' )
									: sprintf(
											/* translators: %d: heading level */
											__( 'H2 〜 H%d', 'wp-neco' ),
											n
									  ),
						} ) ) }
						onChange={ ( value: string ) =>
							setAttributes( { maxLevel: Number( value ) } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '開閉できるようにする', 'wp-neco' ) }
						checked={ !! collapsible }
						onChange={ ( value: boolean ) =>
							setAttributes( { collapsible: value } )
						}
					/>
					{ collapsible ? (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __( '最初は開いておく', 'wp-neco' ) }
							checked={ !! initiallyOpen }
							onChange={ ( value: boolean ) =>
								setAttributes( { initiallyOpen: value } )
							}
						/>
					) : null }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '番号を付ける', 'wp-neco' ) }
						checked={ !! numbered }
						onChange={ ( value: boolean ) =>
							setAttributes( { numbered: value } )
						}
					/>
					<p className="description">
						{ __(
							'目次に載せたくない見出しには、「高度な設定 → 追加 CSS クラス」に neco-toc-exclude と入れてください。',
							'wp-neco'
						) }
					</p>
				</PanelBody>
			</InspectorControls>
			<nav { ...blockProps }>
				<RichText
					tagName="p"
					className="neco-toc__title"
					value={ title }
					allowedFormats={ [] }
					placeholder={ __( '目次', 'wp-neco' ) }
					onChange={ ( value: string ) =>
						setAttributes( { title: value } )
					}
				/>
				<div className="neco-toc__body">
					{ items.length ? (
						<ol className="neco-toc__preview">
							{ items.map( ( item, index ) => (
								<li
									key={ index }
									className={ `neco-toc__item is-level-${ item.level }` }
									style={ {
										paddingInlineStart: `${
											( item.level - top ) * 1.25
										}em`,
									} }
								>
									<span>
										{ numbered
											? `${ numbers[ index ] }. `
											: '' }
										{ item.text }
									</span>
								</li>
							) ) }
						</ol>
					) : (
						<p className="neco-toc__empty">
							{ __(
								'見出しを追加すると、ここに目次が表示されます。',
								'wp-neco'
							) }
						</p>
					) }
				</div>
			</nav>
		</>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: () => null,
} );
