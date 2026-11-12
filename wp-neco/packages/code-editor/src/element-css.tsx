/**
 * "このブロックのCSS" in the block's advanced settings (design §7.1.8). "&" means the block
 * itself; plain declarations apply to the block. The canvas shows the CSS while editing.
 */
import { __ } from '@wordpress/i18n';
import { InspectorControls } from '@wordpress/block-editor';
import { Notice, PanelBody } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { CodeField, type Editor } from './code-field';
import { Helpers } from './helpers';
import { problems, scope } from './check';
import { HOSTS } from './page-css';
import { canvasDoc, previewStyle } from './canvas';

export function ElementCssPreview( {
	clientId,
	css,
}: {
	clientId: string;
	css: string;
} ) {
	const ok = css && ! problems( css, HOSTS ).length;
	useEffect( () => {
		previewStyle(
			`neco-element-css-${ clientId }`,
			ok ? scope( css, `#block-${ clientId }` ) : ''
		);
	}, [ clientId, css, ok ] );
	useEffect(
		() => () => previewStyle( `neco-element-css-${ clientId }`, '' ),
		[ clientId ]
	);
	return null;
}

export function ElementCssPanel( {
	clientId,
	attributes,
	setAttributes,
}: {
	clientId: string;
	attributes: Record< string, any >;
	setAttributes: ( attrs: Record< string, unknown > ) => void;
} ) {
	const [ editor, setEditor ] = useState< Editor | null >( null );
	const css: string = attributes.necoCss || '';
	const issues = problems( css, HOSTS );
	const set = ( value: string ) => {
		const neco = ( window as any ).neco;
		const changes: Record< string, unknown > = {
			necoCss: value.trim() ? value : undefined,
		};
		// The CSS is printed for the block's stable class.
		if ( value.trim() && ! neco?.isValidNecoId?.( attributes.necoId ) ) {
			changes.necoId = neco?.generateNecoId?.();
		}
		setAttributes( changes );
	};
	return (
		<InspectorControls group="advanced">
			<PanelBody
				title={ __( 'このブロックのCSS（WP-NECO）', 'wp-neco' ) }
				initialOpen={ Boolean( css ) }
				className="neco-element-css"
			>
				<p className="description">
					{ __(
						'「&」がこのブロックを表します。セレクターを書かずに宣言だけを書くと、このブロックに適用されます。',
						'wp-neco'
					) }
				</p>
				<Helpers
					editor={ editor }
					element={ () =>
						canvasDoc().getElementById( `block-${ clientId }` )
					}
				/>
				<CodeField
					label={ __( 'このブロックのCSS', 'wp-neco' ) }
					value={ css }
					onChange={ set }
					onReady={ setEditor }
					minHeight={ 120 }
				/>
				{ issues.length > 0 && (
					<Notice status="error" isDismissible={ false }>
						<ul>
							{ issues.map( ( issue ) => (
								<li key={ issue }>{ issue }</li>
							) ) }
						</ul>
					</Notice>
				) }
			</PanelBody>
		</InspectorControls>
	);
}
