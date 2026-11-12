/**
 * WP-NECO editor core: loaded on every block editor screen.
 */
import apiFetch from '@wordpress/api-fetch';
import {
	ensureNecoId,
	generateNecoId,
	isValidNecoId,
	registerNecoId,
} from './neco-id';

import { registerClientEditorPanel } from './client-editor';

registerNecoId();
registerClientEditorPanel();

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
