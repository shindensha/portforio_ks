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
	createBlocksFromInnerBlocksTemplate,
	getBlockVariations,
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
	useSelect,
} from '@wordpress/data';
import apiFetch from '@wordpress/api-fetch';
import { getQueryArgs } from '@wordpress/url';
import { addFilter } from '@wordpress/hooks';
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
	requests.push( { path, data: { attributes, ...( body || {} ) } } );
	// 「WP-NECO 埋め込み」 lookups: a site that refuses, and a PDF.
	if ( /\/neco\/v1\/embed\/resolve/.test( path ) ) {
		const url = String( body?.url || '' );
		if ( url.endsWith( '.pdf' ) ) {
			return {
				kind: 'card',
				url,
				title: decodeURIComponent( url.split( '/' ).pop() || '' ),
				description: 'PDF ファイル',
				image: '',
				siteName: new URL( url ).host,
				fileType: 'PDF',
			};
		}
		return { kind: 'link', url, title: '', reason: 'blocked' };
	}
	if ( /\/wp-neco\/v1\/scenes\/?(\?|$)/.test( path ) ) {
		return [
			{ id: 1, title: 'テストのシーン', kind: 'scroll', modified: '' },
			{ id: 2, title: 'テストのスライダー', kind: 'slider', modified: '' },
		];
	}
	if ( /\/wp-neco\/v1\/scenes\/2/.test( path ) ) {
		const h = ( id: string, text: string, x: number ) => ( {
			id,
			type: 'heading',
			text,
			pc: { x, y: 30, w: 40, size: 40 },
			in: null,
			out: null,
		} );
		return {
			id: 2,
			title: 'テストのスライダー',
			data: {
				kind: 'slider',
				slider: { height: '60vh', transition: 'fade' },
				slides: [
					{ id: 's1', bg: { kind: 'color', color: '#a33' }, layers: [ h( 'a', '一枚目', 10 ) ] },
					{ id: 's2', bg: { kind: 'color', color: '#3a3' }, layers: [ h( 'b', '二枚目', 50 ) ] },
				],
			},
		};
	}
	if ( /\/wp-neco\/v1\/scenes\/1/.test( path ) ) {
		return {
			id: 1,
			title: 'テストのシーン',
			data: {
				backgrounds: [ { start: 0, kind: 'color', color: '#223344' } ],
				layers: [
					{
						id: 'a',
						type: 'heading',
						text: '最初から',
						pc: { x: 10, y: 10, w: 40, size: 40 },
						in: null,
						out: null,
					},
					{
						id: 'b',
						type: 'text',
						text: '後半だけ',
						pc: { x: 55, y: 60, w: 40, size: 20 },
						in: { effect: 'fade', at: 60, dur: 10 },
						out: null,
					},
				],
			},
		};
	}
	if ( path.includes( '/block-renderer/' ) ) {
		return {
			rendered: `<div class="harness-ssr" data-attributes="${ encodeURIComponent(
				JSON.stringify( attributes )
			) }">SSR</div>`,
		};
	}
	return [];
} );

// Every block accepts the WP-NECO attributes (editor-core does this in WordPress).
addFilter( 'blocks.registerBlockType', 'harness/neco-attributes', ( settings: any ) => ( {
	...settings,
	attributes: {
		...settings.attributes,
		necoId: { type: 'string' },
		necoFx: { type: 'object' },
		necoSize: { type: 'object' },
	},
} ) );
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
			getDeviceType: () => 'Desktop',
			getEntityRecord: () => undefined,
			canUser: () => true,
		},
	} )
);
// Stand-in for 'core/editor' (the side phone preview reads the post id and the device).
register(
	createReduxStore( 'core/editor', {
		reducer: ( state = {} ) => state,
		selectors: {
			getCurrentPostId: () => 0,
			getDeviceType: () => 'Desktop',
		},
		actions: { setDeviceType: () => ( { type: 'NOOP' } ) },
	} )
);
// "?dual": the side phone preview (デュアルプレビュー「PC＋スマホ」) is shown.
const dualPreview = /[?&]dual\b/.test( window.location.search );
if ( dualPreview ) {
	try {
		window.localStorage.setItem( 'neco-dual-preview', 'dual' );
	} catch {
		// file:// without storage.
	}
}
/* eslint-disable import/first */
// Extensions of core blocks (attributes are added when the core blocks are registered).
require( '../../../packages/blocks-editor/src/box-media.tsx' ).registerBoxMedia();
require( '../../../plugin/modules/blocks/assets/box-media.css' );
require( '../../../packages/blocks-editor/src/stack-mobile.tsx' ).registerStackMobile();
require( '../../../packages/blocks-editor/src/justify.tsx' ).registerJustify();
require( '../../../plugin/modules/blocks/assets/stack-mobile.css' );
registerCoreStubs();
require( '../../../packages/blocks/slider/index.tsx' );
require( '../../../packages/blocks/hotspot/index.tsx' );
require( '../../../packages/blocks/compare/index.tsx' );
require( '../../../packages/blocks/compare-column/index.tsx' );
require( '../../../packages/blocks/chart/index.tsx' );
require( '../../../packages/blocks/post-cards/index.tsx' );
require( '../../../packages/blocks/table/index.tsx' );
require( '../../../packages/blocks/scene/index.tsx' );
require( '../../../packages/blocks/gallery/index.tsx' );
require( '../../../packages/blocks/container/index.tsx' );
require( '../../../packages/blocks/card/index.tsx' );
require( '../../../packages/blocks/steps/index.tsx' );
require( '../../../packages/blocks/step/index.tsx' );
require( '../../../packages/blocks/mega-menu/index.tsx' );
require( '../../../packages/blocks/shaped-cover/index.tsx' );
require( '../../../packages/blocks/heading/index.tsx' );
require( '../../../packages/blocks/hero/index.tsx' );
require( '../../../packages/blocks/hero-slide/index.tsx' );
require( '../../../packages/blocks/floating-cta/index.tsx' );
require( '../../../packages/blocks/toc/index.tsx' );
require( '../../../packages/blocks/share-buttons/index.tsx' );
require( '../../../packages/blocks/balloon/index.tsx' );
require( '../../../packages/blocks/tabs/index.tsx' );
require( '../../../packages/blocks/tab/index.tsx' );
require( '../../../packages/blocks/smart-embed/index.tsx' );
require( '../../../packages/blocks/caption-box/index.tsx' );
require( '../../../packages/blocks/author-box/index.tsx' );

// Drag adjustment (size handles) and the design bar tools 「余白」「形」, as in the editor.
( window as any ).neco = {
	isValidNecoId: ( v: unknown ) =>
		typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test( v ),
	generateNecoId: () => 'h' + Math.random().toString( 36 ).slice( 2, 9 ),
};
const { ensureEditingContext } = require( '../../../packages/editor-core/src/editing-context' );
ensureEditingContext();
require( '../../../packages/studio-editor/src/editor.css' );
const { startDragAdjust } = require( '../../../packages/studio-editor/src/drag/index.tsx' );
startDragAdjust();
const { BUILT_IN_TOOLS } = require( '../../../packages/studio-editor/src/design-bar/tools.tsx' );
const { steadyRect } = require( '../../../packages/studio-editor/src/design-bar/steady-rect.ts' );
( window as any ).steadyRect = steadyRect;
const { DualPreview } = require( '../../../packages/studio-editor/src/dual-preview.tsx' );
const { loadWllama } = require( '../../../packages/translate/src/engine.ts' );
const { holdTab } = require( '../../../packages/translate/src/bulk.tsx' );
const { ScrollSection } = require( '../../../packages/motion-editor/src/sections/scroll.tsx' );
const { computeOutput } = require( '../../../packages/motion-editor/src/fx.ts' );
// Same canvas preview of effects as the motion editor (classes / styles on the block).
addFilter(
	'editor.BlockListBlock',
	'harness/motion-preview',
	( BlockListBlock: any ) => ( props: any ) => {
		const fx = props.attributes?.necoFx;
		const out = fx ? computeOutput( fx, props.name ) : null;
		if ( ! out || ! out.classes.length ) {
			return <BlockListBlock { ...props } />;
		}
		return (
			<BlockListBlock
				{ ...props }
				className={ [ props.className, ...out.classes ]
					.filter( Boolean )
					.join( ' ' ) }
				wrapperProps={ {
					...( props.wrapperProps || {} ),
					style: {
						...( props.wrapperProps?.style || {} ),
						...out.style,
					},
				} }
			/>
		);
	}
);

/** The design bar tool named in ?tool=… for the selected block (test stand-in for the bar). */
function ToolPanel() {
	const tool = new URLSearchParams( window.location.search ).get( 'tool' );
	const block = useSelect(
		( s: any ) => s( 'core/block-editor' ).getSelectedBlock(),
		[]
	);
	if ( tool === 'scroll' && block ) {
		// Motion panel 「スクロール」 section (sticky toggle).
		return (
			<div className="harness-tool">
				<ScrollSection
					clientId={ block.clientId }
					blockName={ block.name }
					fx={ block.attributes.necoFx }
					onChange={ ( necoFx: any ) =>
						dispatch( 'core/block-editor' ).updateBlockAttributes(
							block.clientId,
							{ necoFx }
						)
					}
				/>
			</div>
		);
	}
	const def = BUILT_IN_TOOLS.find( ( t: any ) => t.name === tool );
	if ( ! def || ! block ) {
		return null;
	}
	const ctx = {
		clientId: block.clientId,
		blockName: block.name,
		attributes: block.attributes,
		setAttributes: ( changes: any ) =>
			dispatch( 'core/block-editor' ).updateBlockAttributes(
				block.clientId,
				changes
			),
		device: 'base',
		editState: 'normal',
	};
	return <div className="harness-tool">{ def.render( ctx ) }</div>;
}

function Editor( { initial }: { initial: any[] } ) {
	const [ blocks, setBlocks ] = useState( initial );
	return (
		<SlotFillProvider>
			<BlockEditorProvider
				value={ blocks }
				onInput={ setBlocks }
				onChange={ setBlocks }
				settings={ {
					hasFixedToolbar: true,
					__experimentalFeatures: {
						spacing: {
							spacingSizes: {
								theme: [
									{ slug: 's', name: 'S', size: '16px' },
									{ slug: 'm', name: 'M', size: '24px' },
									{ slug: 'l', name: 'L', size: '40px' },
								],
							},
						},
					},
				} }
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
						<ToolPanel />
						<BlockInspector />
					</aside>
				</div>
				<Popover.Slot />
				{ dualPreview && <DualPreview /> }
			</BlockEditorProvider>
		</SlotFillProvider>
	);
}

( window as any ).harness = {
	plain: require( '../../../packages/studio-editor/src/design-bar/plain' ),
	translate: require( '../../../packages/translate/src/content' ),
	getBlockType: require( '@wordpress/blocks' ).getBlockType,
	makeEnv: ( ...args: any[] ) =>
		require( '../../../packages/studio-editor/src/design-bar/quick-fix-tool' ).makeEnv(
			...args
		),
	select,
	dispatch,
	createBlock,
	fromTemplate: createBlocksFromInnerBlocksTemplate,
	variations: getBlockVariations,
	parse,
	serialize,
	requests,
	loadWllama,
	holdTab,
	mount( blocks: any[] ) {
		const root = document.getElementById( 'root' ) as HTMLElement;
		createRoot( root ).render( <Editor initial={ blocks } /> );
	},
};
