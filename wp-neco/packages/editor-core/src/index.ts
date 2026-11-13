/**
 * WP-NECO editor core: loaded on every block editor screen.
 */
import apiFetch from '@wordpress/api-fetch';
import { addFilter } from '@wordpress/hooks';
import { createElement } from '@wordpress/element';
import { Dashicon } from '@wordpress/components';
import {
	ensureNecoId,
	generateNecoId,
	isValidNecoId,
	registerNecoId,
} from './neco-id';

import { registerClientEditorPanel } from './client-editor';
import { startUiMode } from './ui-mode';

registerNecoId();
registerClientEditorPanel();
startUiMode();

// Command palette block transforms clone their icons as React elements. Normalize the
// Dashicon names accepted by block.json so selected NECO blocks cannot break the palette.
addFilter(
	'blocks.registerBlockType',
	'neco/command-icons',
	( settings: any, name: string ) => {
		if ( ! name.startsWith( 'neco/' ) ) {
			return settings;
		}
		const icon = settings.icon;
		const source = typeof icon === 'string' ? icon : icon?.src;
		if ( typeof source !== 'string' ) {
			return settings;
		}
		return {
			...settings,
			icon: {
				...( typeof icon === 'object' ? icon : {} ),
				src: createElement( Dashicon, { icon: source as any } ),
			},
		};
	}
);

let registryPromise: Promise< unknown > | null = null;

/** Setting definitions (design §6.1), fetched once per editor session. */
function getRegistry(): Promise< unknown > {
	if ( ! registryPromise ) {
		const request: Promise< unknown > = apiFetch( {
			path: '/neco/v1/settings/registry',
		} ).catch( ( error: unknown ) => {
			registryPromise = null;
			throw error;
		} );
		registryPromise = request;
		return request;
	}
	return registryPromise;
}

// Small public surface for the module editor scripts that arrive in M1.
( window as any ).neco = {
	...( ( window as any ).neco || {} ),
	ensureNecoId,
	generateNecoId,
	isValidNecoId,
	getRegistry,
};
