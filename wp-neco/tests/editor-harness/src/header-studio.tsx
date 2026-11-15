/**
 * Test page for ヘッダー・フッタースタジオ: the real studio app with the REST API answered
 * locally. window.hsRequests records what the studio sends; the preview frame is a small test
 * page (hs-preview.html) that records the messages it gets.
 */
import apiFetch from '@wordpress/api-fetch';
import defaults from '../../../plugin/data/header-studio-defaults.json';
import presets from '../../../plugin/data/header-studio-presets.json';
import shapes from '../../../plugin/data/shapes.json';

const requests: any[] = [];
( window as any ).hsRequests = requests;
const base = window.location.href.replace( /[^/]*$/, '' );
( window as any ).necoHeaderStudio = {
	settings: defaults,
	defaults,
	presets: presets.presets,
	pages: [
		{ label: 'トップページ', url: base + 'hs-preview.html' },
		{ label: '固定ページ：会社概要', url: base + 'hs-preview.html?page=about' },
	],
	preview: 'neco_hs_preview',
	shapes: shapes.shapes,
	languages: [
		{ slug: 'ja', name: '日本語' },
		{ slug: 'en', name: 'English' },
	],
	palette: [
		{ color: '#0e4ea3', name: '青' },
		{ color: '#111111', name: '黒' },
	],
};
apiFetch.setFetchHandler( async ( options: any ) => {
	const path = String( options.path || '' );
	let body: any = options.data;
	if ( ! body && typeof options.body === 'string' ) {
		body = JSON.parse( options.body );
	}
	requests.push( { path, method: options.method || 'GET', body } );
	if ( path.startsWith( '/wp/v2/search' ) ) {
		return [
			{ id: 7, title: '会社概要', url: window.location.origin + '/company/', subtype: 'page' },
			{ id: 8, title: '採用情報', url: window.location.origin + '/recruit/', subtype: 'page' },
		];
	}
	if ( path.split( '?' )[ 0 ] === '/wp-neco/v1/header-studio' && options.method === 'POST' ) {
		return body.settings;
	}
	throw { code: 'not_found', message: path };
} );
// Confirm dialogs are answered "yes" unless a test says otherwise.
( window as any ).confirmAnswer = true;
window.confirm = () => ( window as any ).confirmAnswer;
require( '../../../packages/header-studio/src/index.tsx' );
