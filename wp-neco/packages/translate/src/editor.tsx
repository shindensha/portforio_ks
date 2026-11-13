/**
 * 翻訳（WP-NECO） — loader. Only the sidebar entry is loaded with the editor; the panel itself is
 * loaded when the sidebar is opened (design §12.1: editor tools are loaded on demand).
 */
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import { PluginSidebar, PluginSidebarMoreMenuItem } from '@wordpress/editor';
import { Spinner } from '@wordpress/components';
import { lazy, Suspense } from '@wordpress/element';
import { globe as icon } from '@wordpress/icons';
import './editor.css';

const Panel = lazy(
	() =>
		import(
			/* webpackChunkName: "neco-translate-panel" */ './editor-panel'
		)
);

function Plugin() {
	return (
		<>
			<PluginSidebarMoreMenuItem target="neco-translate" icon={ icon }>
				{ __( '翻訳（WP-NECO）', 'wp-neco' ) }
			</PluginSidebarMoreMenuItem>
			<PluginSidebar
				name="neco-translate"
				title={ __( '翻訳（WP-NECO）', 'wp-neco' ) }
				icon={ icon }
			>
				<Suspense fallback={ <Spinner /> }>
					<Panel />
				</Suspense>
			</PluginSidebar>
		</>
	);
}

registerPlugin( 'neco-translate', { render: Plugin } );
