// デュアルプレビュー「PC＋スマホ」: a long page is shown to the end in the side phone preview
// (the standard block preview stops at 2000px), and the preview scrolls.
import { open, check } from '../lib.mjs';

const box = ( n ) => [ 'core/group', { className: 'is-style-neco-card' }, [ [ 'core/heading', { content: `ボックス ${ n }` } ], ...Array.from( { length: 12 }, ( _, i ) => [ 'core/paragraph', { content: `ボックス ${ n } の本文 ${ i + 1 }。スマホの幅では折り返して長くなります。` } ] ) ] ];
const { browser, page, errors } = await open( [ box( 1 ), box( 2 ), box( 3 ) ], { query: '?dual', http: true } );
await page.waitForSelector( '.neco-dual iframe' );
await page.waitForTimeout( 1200 );
const frame = await ( await page.$( '.neco-dual iframe' ) ).contentFrame();
await frame.waitForSelector( 'h2' );
const inner = await frame.evaluate( () => ( { height: document.body.scrollHeight, boxes: document.querySelectorAll( 'h2' ).length } ) );
const outer = await page.evaluate( () => {
	const iframe = document.querySelector( '.neco-dual iframe' );
	const host = document.querySelector( '.neco-dual-host' );
	return { iframe: Math.round( iframe.getBoundingClientRect().height ), shown: Math.round( document.querySelector( '.neco-dual .block-editor-block-preview__content' ).getBoundingClientRect().height ), hostScroll: host.scrollHeight, hostView: host.clientHeight };
} );
check( 'the page is longer than 2000px in the phone preview', inner.height > 2000 && inner.boxes === 3, JSON.stringify( inner ) );
check( 'the preview shows the whole page (not cut at 2000px)', outer.iframe >= inner.height - 2 && outer.shown >= ( inner.height - 2 ) * 0.9, JSON.stringify( { inner, outer } ) );
check( 'the preview area scrolls', outer.hostScroll > outer.hostView, JSON.stringify( outer ) );
// The last box comes into view when the preview is scrolled down.
const last = await page.evaluate( () => {
	const host = document.querySelector( '.neco-dual-host' );
	host.scrollTop = host.scrollHeight;
	const frameBox = document.querySelector( '.neco-dual__frame' ).getBoundingClientRect();
	const hostBox = host.getBoundingClientRect();
	return { frameBottom: Math.round( frameBox.bottom ), hostBottom: Math.round( hostBox.bottom ) };
} );
check( 'scrolled to the end, the bottom of the phone frame is visible', last.frameBottom <= last.hostBottom + 1, JSON.stringify( last ) );
// (Resources the harness page itself does not have, such as a favicon, are not errors here.)
const real = errors.filter( ( e ) => ! e.startsWith( 'Failed to load resource' ) );
check( 'no errors', real.length === 0, real.join( '\n' ) );
await browser.close();
