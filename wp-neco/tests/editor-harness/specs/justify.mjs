// 均等割り付け: the toolbar button on a paragraph (pressed state, attribute, the paragraph's own
// alignment cleared), the switch on a group (texts inside follow), saved markup unchanged and
// valid, and on the page the right edge of the lines is straight while the last line stays
// left — for Japanese text, with the real stylesheet.
import { open, blocks, check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const css = readFileSync( path.join( root, 'plugin/modules/blocks/assets/justify.css' ), 'utf8' );
const TEXT = 'ウェブサイトの文章は、左揃えのままだと行の終わりの位置がそろわず、右側がガタガタに見えることがあります。均等割り付けにすると、行の右端がまっすぐにそろい、紙の本のように整って見えます。English words, numbers 2026 and「かぎかっこ」も混ざります。';
const { browser, page, errors } = await open( [
	[ 'core/paragraph', { content: TEXT, style: { typography: { textAlign: 'left' } } } ],
	[ 'core/group', { layout: { type: 'constrained' } }, [ [ 'core/paragraph', { content: TEXT } ], [ 'core/paragraph', { content: '中央の段落', style: { typography: { textAlign: 'center' } } } ] ] ],
], { width: 1200 } );
await page.addStyleTag( { content: css + '.wp-block-paragraph,p{max-width:420px;font-size:16px;line-height:1.8}' } );
const select = ( i ) => page.evaluate( ( i ) => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ i ].clientId );
}, i );

await select( 0 );
await page.waitForTimeout( 300 );
const button = page.getByRole( 'button', { name: '均等割り付け（右端をそろえる）' } );
check( 'paragraph: the toolbar has the 均等割り付け button', ( await button.count() ) === 1 );
await button.click();
await page.waitForTimeout( 200 );
let list = await blocks( page );
check( 'paragraph: necoJustify saved and its own left alignment cleared', list[ 0 ].attributes.necoJustify === true && ! list[ 0 ].attributes.style?.typography?.textAlign, JSON.stringify( list[ 0 ].attributes ) );
check( 'paragraph: the button shows as pressed', ( await page.getByRole( 'button', { name: '均等割り付けをやめる' } ).getAttribute( 'aria-pressed' ) ) === 'true' );
check( 'paragraph: justified on the canvas', ( await page.evaluate( () => getComputedStyle( document.querySelector( '.wp-block-paragraph.neco-justify, p.neco-justify' ) ).textAlign ) ) === 'justify' );

await select( 1 );
await page.waitForTimeout( 300 );
await page.getByRole( 'button', { name: '均等割り付け', exact: true } ).click();
await page.getByLabel( '中の文章を均等割り付けにする' ).check();
await page.waitForTimeout( 200 );
list = await blocks( page );
check( 'group: the switch saves necoJustify on the group', list[ 1 ].attributes.necoJustify === true );
check( 'group: its paragraphs follow on the canvas', ( await page.evaluate( () => [ ...document.querySelectorAll( '.neco-justify .wp-block-paragraph' ) ].map( ( p ) => getComputedStyle( p ).textAlign ) ) ).includes( 'justify' ) );

const saved = await page.evaluate( () => {
	const h = window.harness;
	const html = h.serialize( h.select( 'core/block-editor' ).getBlocks() );
	return { html, valid: h.parse( html ).every( ( b ) => b.isValid ) };
} );
check( 'saved: only the attribute is added (no class in the saved HTML), blocks valid', /"necoJustify":true/.test( saved.html ) && ! /neco-justify/.test( saved.html ) && saved.valid );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();

// The page: right edges of all lines but the last line the same; the last line left.
const front = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const p = await front.newPage( { viewport: { width: 800, height: 800 } } );
await p.setContent( `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>.has-text-align-center{text-align:center}${ css } body{font-family:sans-serif} p{width:420px;font-size:16px;line-height:1.8;margin:0 0 24px}</style></head><body><p id="a">${ TEXT }</p><p id="b" class="neco-justify">${ TEXT }</p><div class="neco-justify"><p id="c">${ TEXT }</p><p id="d" class="has-text-align-center">中央</p><p id="e" style="text-align:right">右</p><h2 id="f" class="has-text-align-center">見出し</h2></div></body></html>` );
const edges = ( id ) => p.evaluate( ( id ) => {
	const el = document.getElementById( id );
	const range = document.createRange();
	range.selectNodeContents( el );
	const rects = [ ...range.getClientRects() ];
	const lines = {};
	for ( const r of rects ) {
		const key = Math.round( r.top / 4 );
		lines[ key ] = Math.max( lines[ key ] || 0, r.right );
	}
	const right = Object.keys( lines ).sort( ( x, y ) => x - y ).map( ( k ) => lines[ k ] );
	return { right, box: el.getBoundingClientRect().right };
}, id );
const ragged = await edges( 'a' );
const even = await edges( 'b' );
const spread = ( r ) => Math.max( ...r.slice( 0, -1 ) ) - Math.min( ...r.slice( 0, -1 ) );
check( 'page: without it the right edge is ragged (reproduces the problem)', ragged.right.length > 3 && spread( ragged.right ) > 4, JSON.stringify( ragged ) );
check( 'page: with 均等割り付け every line but the last ends at the same place', even.right.length > 3 && spread( even.right ) <= 1.5 && Math.abs( even.right[ 0 ] - even.box ) <= 1.5, JSON.stringify( even ) );
check( 'page: the last line stays left (shorter than the others)', even.right[ even.right.length - 1 ] < even.box - 20, JSON.stringify( even ) );
const inGroup = await p.evaluate( () => [ 'c', 'd', 'e', 'f' ].map( ( id ) => getComputedStyle( document.getElementById( id ) ).textAlign ) );
check( 'page: in a justified group the text follows; centred / right text and a centred heading keep their own alignment', JSON.stringify( inGroup ) === '["justify","center","right","center"]', JSON.stringify( inGroup ) );
await front.close();
