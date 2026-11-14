/**
 * シーンスタジオ (WP-NECO → シーンスタジオ): the list of scenes, or the editor of one.
 */
import { createRoot } from '@wordpress/element';
import domReady from '@wordpress/dom-ready';
import { SceneList, Studio } from './studio';
import './scene-look.css';
import './studio.css';

domReady( () => {
	const root = document.getElementById( 'neco-scene-studio' );
	if ( ! root ) {
		return;
	}
	const config = ( window as any ).necoSceneStudio || {};
	createRoot( root ).render(
		config.scene ? (
			<Studio id={ Number( config.scene ) } listUrl={ config.listUrl } />
		) : (
			<SceneList editUrl={ config.editUrl } />
		)
	);
} );
