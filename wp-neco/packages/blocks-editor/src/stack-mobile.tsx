/**
 * "スマホでは縦に並べる" for the standard 横並び (row) and グリッド (core/group with a flex row
 * or grid layout): on phones (781px and narrower) the boxes stack in one column.
 *
 * - Saved as `necoStackMobile: true`; the saved HTML is not changed (the server adds the class
 *   "neco-stack-sp" when rendering: Blocks\Module::render_stack_mobile).
 * - The editor canvas gets the same class, so the phone preview shows the result.
 */
import { __ } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment } from '@wordpress/element';
import { InspectorControls } from '@wordpress/block-editor';
import { PanelBody, ToggleControl } from '@wordpress/components';

/**
 * Whether the group lays its boxes out side by side (row or grid).
 *
 * @param attributes Block attributes.
 */
export function isSideBySide( attributes: any ): boolean {
	const layout = attributes?.layout ?? {};
	return (
		layout.type === 'grid' ||
		( layout.type === 'flex' && layout.orientation !== 'vertical' )
	);
}

const withControls = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		if (
			props.name !== 'core/group' ||
			! props.isSelected ||
			! isSideBySide( props.attributes )
		) {
			return <BlockEdit { ...props } />;
		}
		return (
			<Fragment>
				<BlockEdit { ...props } />
				<InspectorControls>
					<PanelBody
						title={ __( 'スマホでの並び', 'wp-neco' ) }
						className="neco-stack-mobile-panel"
					>
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __( 'スマホでは縦に並べる', 'wp-neco' ) }
							help={ __(
								'スマホ（幅 781px 以下）では、中のボックスを1列の縦並びにします。PC とタブレットでは今の並びのままです。エディター上部のプレビューを「モバイル」にすると確かめられます。',
								'wp-neco'
							) }
							checked={ !! props.attributes.necoStackMobile }
							onChange={ ( on: boolean ) =>
								props.setAttributes( {
									necoStackMobile: on ? true : undefined,
								} )
							}
						/>
					</PanelBody>
				</InspectorControls>
			</Fragment>
		);
	},
	'withNecoStackMobile'
);

const withCanvasClass = createHigherOrderComponent(
	( BlockListBlock: any ) => ( props: any ) => {
		if (
			props.name !== 'core/group' ||
			! props.attributes?.necoStackMobile ||
			! isSideBySide( props.attributes )
		) {
			return <BlockListBlock { ...props } />;
		}
		return (
			<BlockListBlock
				{ ...props }
				className={ [ props.className, 'neco-stack-sp' ]
					.filter( Boolean )
					.join( ' ' ) }
			/>
		);
	},
	'withNecoStackMobileClass'
);

export function registerStackMobile(): void {
	addFilter(
		'blocks.registerBlockType',
		'neco/stack-mobile-attribute',
		( settings: any, name: string ) => {
			if (
				name !== 'core/group' ||
				settings.attributes?.necoStackMobile
			) {
				return settings;
			}
			return {
				...settings,
				attributes: {
					...settings.attributes,
					necoStackMobile: { type: 'boolean' },
				},
			};
		}
	);
	addFilter( 'editor.BlockEdit', 'neco/stack-mobile-controls', withControls );
	addFilter(
		'editor.BlockListBlock',
		'neco/stack-mobile-class',
		withCanvasClass
	);
}
