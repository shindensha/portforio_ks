/**
 * WP-NECO CSS tools (Code module, design §7.1.8). Loaded only for users who can edit custom
 * CSS (neco_edit_custom_css).
 */
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment } from '@wordpress/element';
import { registerPlugin } from '@wordpress/plugins';
import { dispatch, select } from '@wordpress/data';
import { PageCssPanel } from './page-css';
import { ElementCssPanel, ElementCssPreview } from './element-css';
import './editor.css';

registerPlugin( 'neco-page-css', { render: PageCssPanel } );

addFilter(
	'blocks.registerBlockType',
	'neco/element-css-attribute',
	( settings: any ) =>
		settings.attributes && ! settings.attributes.necoCss
			? {
					...settings,
					attributes: {
						...settings.attributes,
						necoCss: { type: 'string' },
					},
			  }
			: settings
);

const withElementCss = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		const css = props.attributes?.necoCss || '';
		if ( ! props.isSelected && ! css ) {
			return <BlockEdit { ...props } />;
		}
		return (
			<Fragment>
				<BlockEdit { ...props } />
				{ css && (
					<ElementCssPreview
						clientId={ props.clientId }
						css={ css }
					/>
				) }
				{ props.isSelected && (
					<ElementCssPanel
						clientId={ props.clientId }
						attributes={ props.attributes }
						setAttributes={ props.setAttributes }
					/>
				) }
			</Fragment>
		);
	},
	'withNecoElementCss'
);
addFilter( 'editor.BlockEdit', 'neco/element-css', withElementCss, 30 );

/**
 * "CSSに書き込み" from the Studio inspector: appends a declaration to the block's CSS.
 * Detail: { clientId, property, value }.
 */
window.addEventListener( 'neco-write-css', ( event: Event ) => {
	const { clientId, property, value } = ( event as CustomEvent ).detail || {};
	if ( ! clientId || ! /^[a-z-]+$/.test( property || '' ) || ! value ) {
		return;
	}
	const attributes =
		( select( 'core/block-editor' ) as any ).getBlockAttributes(
			clientId
		) || {};
	const current: string = attributes.necoCss || '';
	const line = `${ property }: ${ String( value ).replace(
		/[;{}<>]/g,
		''
	) };`;
	const next = current.includes( '{' )
		? `${ current.trimEnd() }\n& {\n\t${ line }\n}\n`
		: `${ current.trimEnd() }${ current.trim() ? '\n' : '' }${ line }`;
	const neco = ( window as any ).neco;
	( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
		clientId,
		{
			necoCss: next,
			...( neco?.isValidNecoId?.( attributes.necoId )
				? {}
				: { necoId: neco?.generateNecoId?.() } ),
		}
	);
} );
