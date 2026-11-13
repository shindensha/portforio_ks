/**
 * Test page: a real block editor (BlockEditorProvider + BlockList + BlockInspector) with the
 * WP-NECO blocks under test. Playwright drives it through the DOM; window.harness exposes the
 * data stores for assertions.
 */
import { createRoot, useState } from '@wordpress/element';
import {
	BlockEditorProvider,
	BlockInspector,
	BlockList,
	BlockToolbar,
	BlockTools,
	ObserveTyping,
	WritingFlow,
} from '@wordpress/block-editor';
import { Popover, SlotFillProvider } from '@wordpress/components';
import {
	createBlock,
	getCategories,
	parse,
	serialize,
	setCategories,
} from '@wordpress/blocks';
import {
	createReduxStore,
	dispatch,
	register,
	select,
} from '@wordpress/data';
import apiFetch from '@wordpress/api-fetch';
import { getQueryArgs } from '@wordpress/url';
import { registerCoreStubs } from './core-stubs';

const requests: any[] = [];
// Server-side render and REST calls answered locally; requests are recorded for assertions.
apiFetch.setFetchHandler( async ( options: any ) => {
	const path = String( options.path || options.url || '' );
	// ServerSideRender sends attributes in the query string (GET) or the body (POST).
	let body: any = options.data;
	if ( ! body && typeof options.body === 'string' ) {
		try {
			body = JSON.parse( options.body );
		} catch {
			body = undefined;
		}
	}
	const attributes =
		body?.attributes || ( getQueryArgs( path ) as any ).attributes || {};
	requests.push( { path, data: { attributes } } );
	if ( path.includes( '/block-renderer/' ) ) {
		return {
			rendered: `<div class="harness-ssr" data-attributes="${ encodeURIComponent(
				JSON.stringify( attributes )
			) }">SSR</div>`,
		};
	}
	return [];
} );

setCategories( [
	...getCategories(),
	{ slug: 'neco-media', title: 'WP-NECO メディア' },
	{ slug: 'neco-data', title: 'WP-NECO データ' },
] );
// A small stand-in for the 'core' data store (taxonomy lists etc. are empty here).
register(
	createReduxStore( 'core', {
		reducer: ( state = {} ) => state,
		selectors: {
			getEntityRecords: () => [],
			getEntityRecord: () => undefined,
			canUser: () => true,
		},
	} )
);
registerCoreStubs();
/* eslint-disable import/first */
require( '../../../packages/blocks/slider/index.tsx' );
require( '../../../packages/blocks/hotspot/index.tsx' );
require( '../../../packages/blocks/compare/index.tsx' );
require( '../../../packages/blocks/compare-column/index.tsx' );
require( '../../../packages/blocks/chart/index.tsx' );
require( '../../../packages/blocks/post-cards/index.tsx' );
require( '../../../packages/blocks/table/index.tsx' );

function Editor( { initial }: { initial: any[] } ) {
	const [ blocks, setBlocks ] = useState( initial );
	return (
		<SlotFillProvider>
			<BlockEditorProvider
				value={ blocks }
				onInput={ setBlocks }
				onChange={ setBlocks }
				settings={ { hasFixedToolbar: true } }
				useSubRegistry={ false }
			>
				<div className="harness">
					<div className="harness-canvas editor-styles-wrapper">
						<div className="harness-toolbar">
							<BlockToolbar hideDragHandle />
						</div>
						<BlockTools>
							<WritingFlow>
								<ObserveTyping>
									<BlockList />
								</ObserveTyping>
							</WritingFlow>
						</BlockTools>
					</div>
					<aside className="harness-sidebar">
						<BlockInspector />
					</aside>
				</div>
				<Popover.Slot />
			</BlockEditorProvider>
		</SlotFillProvider>
	);
}

( window as any ).harness = {
	select,
	dispatch,
	createBlock,
	parse,
	serialize,
	requests,
	mount( blocks: any[] ) {
		const root = document.getElementById( 'root' ) as HTMLElement;
		createRoot( root ).render( <Editor initial={ blocks } /> );
	},
};
