/**
 * Language-specific navigation (design §7.8.5 "言語別ナビ"): choose the menu shown for each
 * Polylang language on a Navigation block. Pages in a language without a choice show the
 * block's own menu.
 */
import { __, sprintf } from '@wordpress/i18n';
import { InspectorControls } from '@wordpress/block-editor';
import { PanelBody, SelectControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { addFilter } from '@wordpress/hooks';

export function LanguageNavPanel( { attributes, setAttributes }: any ) {
	const languages: Array< { slug: string; name: string } > =
		( window as any ).necoLayout?.languages || [];
	const menus = useSelect(
		( select: any ) =>
			select( 'core' ).getEntityRecords( 'postType', 'wp_navigation', {
				per_page: -1,
				status: 'publish',
			} ) || [],
		[]
	);
	if ( ! languages.length ) {
		return null;
	}
	const refs: Record< string, number > = attributes.necoLanguageRefs || {};
	return (
		<InspectorControls>
			<PanelBody
				title={ __( '言語別のメニュー（WP-NECO）', 'wp-neco' ) }
				initialOpen={ false }
			>
				<p className="components-base-control__help">
					{ __(
						'言語ごとに表示するメニューを選びます。選ばない言語では、このブロックのメニューを表示します。',
						'wp-neco'
					) }
				</p>
				{ languages.map( ( lang ) => (
					<SelectControl
						key={ lang.slug }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ sprintf(
							/* translators: %s: language name */
							__( '%s のメニュー', 'wp-neco' ),
							lang.name
						) }
						value={ String( refs[ lang.slug ] || '' ) }
						options={ [
							{
								value: '',
								label: __(
									'このブロックのメニュー',
									'wp-neco'
								),
							},
							...menus.map( ( m: any ) => ( {
								value: String( m.id ),
								label: m.title?.rendered || `#${ m.id }`,
							} ) ),
						] }
						onChange={ ( v: string ) => {
							const next = { ...refs };
							if ( v ) {
								next[ lang.slug ] = Number( v );
							} else {
								delete next[ lang.slug ];
							}
							setAttributes( { necoLanguageRefs: next } );
						} }
					/>
				) ) }
			</PanelBody>
		</InspectorControls>
	);
}

// The attribute must exist in the editor too, or it is dropped when the block is saved.
addFilter(
	'blocks.registerBlockType',
	'neco/navigation-language-refs',
	( settings: any, name: string ) =>
		name === 'core/navigation'
			? {
					...settings,
					attributes: {
						...settings.attributes,
						necoLanguageRefs: { type: 'object', default: {} },
					},
			  }
			: settings
);
