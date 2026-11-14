/**
 * Test page for シーンスタジオ: the real studio app with the REST API answered locally.
 * window.studioRequests records what the studio sends.
 */
import apiFetch from '@wordpress/api-fetch';

const IMG = ( color: string ) =>
	'data:image/svg+xml;utf8,' +
	encodeURIComponent(
		`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="${ color }"/></svg>`
	);
const fixture = {
	id: 1,
	title: 'テストのシーン',
	data: {
		v: 1,
		length: 300,
		lengthMobile: 0,
		stageHeight: '100svh',
		bgTransition: 'fade',
		bgDuration: 800,
		backgrounds: [ { start: 0, kind: 'image', url: IMG( '#d33' ) } ],
		layers: [
			{
				id: 'title',
				type: 'heading',
				text: 'タイトル',
				level: 2,
				pc: { x: 10, y: 20, w: 40, size: 56 },
				in: { effect: 'fade-up', at: 0, dur: 10 },
				out: null,
				color: '#ffffff',
			},
			{
				id: 'late',
				type: 'text',
				text: 'あとから出る文章',
				pc: { x: 10, y: 60, w: 40, size: 20 },
				in: { effect: 'fade', at: 70, dur: 10 },
				out: null,
				color: '#ffffff',
			},
		],
	},
};
// ?kind=slider opens a slider instead of a scroll scene.
if ( window.location.search.includes( 'kind=slider' ) ) {
	const heading = ( id: string, text: string, x: number ) => ( {
		id,
		type: 'heading',
		text,
		level: 2,
		pc: { x, y: 30, w: 40, size: 48 },
		in: { effect: 'fade-up', at: 0, dur: 15 },
		out: null,
		color: '#ffffff',
	} );
	( fixture as any ).title = 'テストのスライダー';
	( fixture as any ).data = {
		kind: 'slider',
		slider: { transition: 'fade', speed: 800, interval: 6000, autoplay: true, loop: true, arrows: true, dots: true, height: '60vh', heightMobile: '' },
		slides: [
			{ id: 's1', bg: { start: 0, kind: 'image', url: IMG( '#d33' ) }, layers: [ heading( 'a', '一枚目', 10 ) ] },
			{ id: 's2', bg: { start: 0, kind: 'color', color: '#3a3' }, layers: [ heading( 'b', '二枚目', 50 ) ] },
		],
	};
}
const requests: any[] = [];
( window as any ).studioRequests = requests;
( window as any ).studioImage = IMG;
apiFetch.setFetchHandler( async ( options: any ) => {
	const path = String( options.path || '' );
	let body: any = options.data;
	if ( ! body && typeof options.body === 'string' ) {
		body = JSON.parse( options.body );
	}
	requests.push( { path, method: options.method || 'GET', body } );
	if ( /\/wp-neco\/v1\/scenes\/1/.test( path ) ) {
		if ( ( options.method || 'GET' ) === 'GET' ) {
			return fixture;
		}
		return { ...fixture, title: body.title, data: body.data };
	}
	return [];
} );
( window as any ).necoSceneStudio = {
	scene: 1,
	listUrl: '#list',
	palette: [],
};
require( '../../../packages/scene-studio/src/index.tsx' );
