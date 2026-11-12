/**
 * WP-NECO design studio (design S2): mounts the screen.
 */
import { createRoot } from '@wordpress/element';
import domReady from '@wordpress/dom-ready';
import { App } from './app';
import './studio.css';

domReady( () => {
	const root = document.getElementById( 'neco-design-studio' );
	if ( root ) {
		createRoot( root ).render( <App /> );
	}
} );
