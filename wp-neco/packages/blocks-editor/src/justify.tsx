/**
 * 「均等割り付け」: the lines of a paragraph (or of every text inside a group / column) are
 * stretched to both edges, so the right edge is straight instead of ragged; the last line
 * stays left. For Japanese the space is spread between the characters (text-justify:
 * inter-character), so words are not stretched apart.
 *
 * - Saved as `necoJustify: true`; the saved HTML is not changed (the server adds the class
 *   "neco-justify" when rendering: Blocks\Module::render_justify).
 * - Toolbar button on text blocks, a switch in the sidebar of groups and columns (the texts
 *   inside follow unless they have their own alignment).
 */
import { __ } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment } from '@wordpress/element';
import { BlockControls, InspectorControls } from '@wordpress/block-editor';
import {
	PanelBody,
	ToggleControl,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { alignJustify } from '@wordpress/icons';

/** Text blocks: a toolbar button. */
export const JUSTIFY_TEXT = [
	'core/paragraph',
	'core/list',
	'core/quote',
	'core/verse',
	'core/details',
];
/** Containers: the texts inside follow. */
export const JUSTIFY_CONTAINERS = [
	'core/group',
	'core/column',
	'core/columns',
	'core/media-text',
	'core/cover',
];

/**
 * Attribute changes for switching justification on / off. A text block's own alignment is
 * cleared when justifying (the two would fight).
 *
 * @param name       Block name.
 * @param attributes Block attributes.
 * @param on         Justify.
 */
export function justifyChanges(
	name: string,
	attributes: Record< string, any >,
	on: boolean
): Record< string, unknown > {
	const changes: Record< string, unknown > = {
		necoJustify: on ? true : undefined,
	};
	if ( on && JUSTIFY_TEXT.includes( name ) ) {
		if (
			attributes.align &&
			[ 'left', 'center', 'right' ].includes( attributes.align )
		) {
			changes.align = undefined;
		}
		const textAlign = attributes.style?.typography?.textAlign;
		if ( textAlign ) {
			const typography = { ...attributes.style.typography };
			delete typography.textAlign;
			const style = { ...attributes.style, typography };
			if ( ! Object.keys( typography ).length ) {
				delete style.typography;
			}
			changes.style = Object.keys( style ).length ? style : undefined;
		}
	}
	return changes;
}

const withControls = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		const text = JUSTIFY_TEXT.includes( props.name );
		const container = JUSTIFY_CONTAINERS.includes( props.name );
		if ( ! props.isSelected || ( ! text && ! container ) ) {
			return <BlockEdit { ...props } />;
		}
		const on = !! props.attributes.necoJustify;
		const toggle = ( next: boolean ) =>
			props.setAttributes(
				justifyChanges( props.name, props.attributes, next )
			);
		return (
			<Fragment>
				<BlockEdit { ...props } />
				{ text && (
					<BlockControls group="other">
						<ToolbarGroup>
							<ToolbarButton
								icon={ alignJustify }
								label={
									on
										? __(
												'均等割り付けをやめる',
												'wp-neco'
										  )
										: __(
												'均等割り付け（右端をそろえる）',
												'wp-neco'
										  )
								}
								isPressed={ on }
								onClick={ () => toggle( ! on ) }
							/>
						</ToolbarGroup>
					</BlockControls>
				) }
				<InspectorControls>
					<PanelBody
						title={ __( '均等割り付け', 'wp-neco' ) }
						initialOpen={ on }
						className="neco-justify-panel"
					>
						<ToggleControl
							__nextHasNoMarginBottom
							label={
								container
									? __(
											'中の文章を均等割り付けにする',
											'wp-neco'
									  )
									: __( '均等割り付けにする', 'wp-neco' )
							}
							help={ __(
								'行の右端をそろえて、文章の右側がガタガタにならないようにします。最後の行は左寄せのままです。日本語は文字と文字の間で調整します。',
								'wp-neco'
							) }
							checked={ on }
							onChange={ toggle }
						/>
					</PanelBody>
				</InspectorControls>
			</Fragment>
		);
	},
	'withNecoJustify'
);

const withCanvasClass = createHigherOrderComponent(
	( BlockListBlock: any ) => ( props: any ) => {
		if (
			! props.attributes?.necoJustify ||
			! (
				JUSTIFY_TEXT.includes( props.name ) ||
				JUSTIFY_CONTAINERS.includes( props.name )
			)
		) {
			return <BlockListBlock { ...props } />;
		}
		return (
			<BlockListBlock
				{ ...props }
				className={ [ props.className, 'neco-justify' ]
					.filter( Boolean )
					.join( ' ' ) }
			/>
		);
	},
	'withNecoJustifyClass'
);

export function registerJustify(): void {
	addFilter(
		'blocks.registerBlockType',
		'neco/justify-attribute',
		( settings: any, name: string ) => {
			if (
				( JUSTIFY_TEXT.includes( name ) ||
					JUSTIFY_CONTAINERS.includes( name ) ) &&
				! settings.attributes?.necoJustify
			) {
				settings.attributes = {
					...settings.attributes,
					necoJustify: { type: 'boolean' },
				};
			}
			return settings;
		}
	);
	addFilter( 'editor.BlockEdit', 'neco/justify-controls', withControls );
	addFilter( 'editor.BlockListBlock', 'neco/justify-class', withCanvasClass );
}
