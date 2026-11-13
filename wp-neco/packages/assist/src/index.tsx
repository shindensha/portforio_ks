/**
 * AIアシスト — loader. Only the sidebar entry is loaded with the editor; the panel itself is
 * loaded when the sidebar is opened (design §12.1: editor tools are loaded on demand).
 */
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import { PluginSidebar, PluginSidebarMoreMenuItem } from '@wordpress/editor';
import { Spinner } from '@wordpress/components';
import { lazy, Suspense } from '@wordpress/element';
import { comment as icon } from '@wordpress/icons';
import './editor.css';

const Panel = lazy(
	() => import( /* webpackChunkName: "neco-assist-panel" */ './panel' )
);

function Plugin() {
	return (
		<>
			<PluginSidebarMoreMenuItem target="neco-assist" icon={ icon }>
				{ __( 'AIアシスト', 'wp-neco' ) }
			</PluginSidebarMoreMenuItem>
			<PluginSidebar
				name="neco-assist"
				title={ __( 'AIアシスト', 'wp-neco' ) }
				icon={ icon }
			>
				<Suspense fallback={ <Spinner /> }>
					<Panel />
				</Suspense>
			</PluginSidebar>
		</>
	);
}

registerPlugin( 'neco-assist', { render: Plugin } );
