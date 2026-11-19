// コンテナで横に3つ並べる: 「枠を追加」 keeps the boxes side by side (2 → 3 → 4 columns,
// then wraps), the quick 「3列」 button, the 「横に3つ」 block variation, and on the public
// page three boxes across on PC and stacked on phones.
import { open, blocks, check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const { browser, page, errors } = await open( [ [ 'neco/container', {} ] ] );
const first = async () => ( await blocks( page ) )[ 0 ];
const select = ( i ) =>
	page.evaluate( ( i ) => {
		const h = window.harness;
		h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ i ].clientId );
	}, i );
// Boxes of the n-th container on the canvas: how many rows they make.
const rows = ( n = 0 ) =>
	page.evaluate( ( n ) => {
		const c = document.querySelectorAll( '.wp-block-neco-container' )[ n ];
		const tops = [ ...c.querySelectorAll( ':scope > .wp-block-group' ) ].map( ( b ) => Math.round( b.getBoundingClientRect().top ) );
		return { boxes: tops.length, rows: new Set( tops ).size };
	}, n );

await select( 0 );
await page.waitForTimeout( 300 );
check( 'a new container: 2 boxes side by side', JSON.stringify( await rows() ) === JSON.stringify( { boxes: 2, rows: 1 } ) );
await page.getByRole( 'button', { name: '枠を追加' } ).first().click();
await page.waitForTimeout( 300 );
let b = await first();
check( '「枠を追加」: the third box goes next to the others (3 columns)', b.innerBlocks.length === 3 && b.attributes.ratios.base.join() === '1,1,1', JSON.stringify( b.attributes.ratios ) );
check( 'three boxes in one row on the canvas', JSON.stringify( await rows() ) === JSON.stringify( { boxes: 3, rows: 1 } ), JSON.stringify( await rows() ) );
check( 'phones still stack the boxes (mobile 1 column kept)', JSON.stringify( b.attributes.ratios.mobile ) === '[1]' );
check( 'the 「3列」 quick button shows as chosen', ( await page.getByRole( 'button', { name: '3列' } ).getAttribute( 'aria-pressed' ) ) === 'true' );
await page.getByRole( 'button', { name: '枠を追加' } ).first().click();
await page.getByRole( 'button', { name: '枠を追加' } ).first().click();
await page.waitForTimeout( 300 );
b = await first();
check( 'up to 4 side by side, then the next box wraps to a new row', b.innerBlocks.length === 5 && b.attributes.ratios.base.length === 4 && ( await rows() ).rows === 2, JSON.stringify( { n: b.innerBlocks.length, r: b.attributes.ratios, rows: await rows() } ) );

// Quick layout buttons.
await page.getByRole( 'button', { name: '3列' } ).click();
await page.waitForTimeout( 200 );
b = await first();
check( '「3列」 sets three equal columns', b.attributes.ratios.base.join() === '1,1,1' );
await page.getByRole( 'button', { name: '1:2:1' } ).click();
await page.waitForTimeout( 200 );
b = await first();
check( '「1:2:1」 sets a wide middle column', b.attributes.ratios.base.join() === '1,2,1' );
const widths = await page.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-container' )[ 0 ].querySelectorAll( ':scope > .wp-block-group' ) ].slice( 0, 3 ).map( ( x ) => Math.round( x.getBoundingClientRect().width ) ) );
check( 'the middle box is about twice as wide', widths[ 1 ] > widths[ 0 ] * 1.7 && Math.abs( widths[ 0 ] - widths[ 2 ] ) <= 2, JSON.stringify( widths ) );

// The 「横に3つ」 variation from the inserter.
const variation = await page.evaluate( () => {
	const h = window.harness;
	const v = h.variations( 'neco/container' ).find( ( x ) => x.name === 'three' );
	const block = h.createBlock( 'neco/container', v.attributes, h.fromTemplate( v.innerBlocks ) );
	h.dispatch( 'core/block-editor' ).insertBlocks( [ block ] );
	return { title: v.title, scope: v.scope };
} );
await page.waitForTimeout( 300 );
const three = ( await blocks( page ) )[ 1 ];
check( '「WP-NECO コンテナ（横に3つ）」 is in the inserter', variation.title.includes( '横に3つ' ) && variation.scope.includes( 'inserter' ) );
check( 'the variation makes 3 boxes with content in one row', three.innerBlocks.length === 3 && three.innerBlocks.every( ( g ) => g.innerBlocks.length === 1 ) && ( await rows( 1 ) ).rows === 1 );
const saved = await page.evaluate( () => {
	const h = window.harness;
	const block = h.select( 'core/block-editor' ).getBlocks()[ 1 ];
	const html = h.serialize( [ block ] );
	const back = h.parse( html )[ 0 ];
	return { html: html.replace( /<!--[\s\S]*?-->/g, '' ), valid: back.isValid, active: h.variations( 'neco/container' ).find( ( v ) => v.name === 'three' ).isActive( back.attributes ) };
} );
check( 'saved and parsed back without validation errors', saved.valid );
check( 'the variation is recognised after saving (block name shows 横に3つ)', saved.active );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();

// Public page: three across on PC and tablet, stacked on phones.
const css = readFileSync( path.join( root, 'plugin/build/blocks/container/style-index.css' ), 'utf8' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-c3-' ) );
const file = path.join( dir, 'three.html' );
// The container's own saved wrapper (with its column variables); the harness stand-in for
// core/group saves no markup, so the boxes are written as core saves them.
const group = ( text ) => `<div class="wp-block-group is-layout-constrained"><p>${ text }</p></div>`;
const publicHtml = saved.html.replace( /(<div class="wp-block-neco-container[^>]*>)[\s\S]*(<\/div>\s*)$/, `$1${ group( '一つ目の枠。少し長めの文章が入っても折り返して収まります。' ) }${ group( '二つ目' ) }${ group( '三つ目' ) }$2` );
check( 'public markup keeps the saved column variables', /--neco-cols-base:minmax\(0, 1fr\) minmax\(0, 1fr\) minmax\(0, 1fr\)/.test( publicHtml ) && ( publicHtml.match( /wp-block-group/g ) || [] ).length === 3 );
writeFileSync( file, `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}main{max-width:1100px;margin:0 auto;padding:0 16px}.wp-block-group{background:#eef;padding:12px}${ css }</style></head><body><main>${ publicHtml }</main></body></html>` );
const front = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
for ( const [ width, expect ] of [ [ 1280, 1 ], [ 900, 1 ], [ 390, 3 ] ] ) {
	const p = await front.newPage( { viewport: { width, height: 900 } } );
	await p.goto( 'file://' + file );
	const r = await p.evaluate( () => {
		const tops = [ ...document.querySelectorAll( '.wp-block-neco-container > .wp-block-group' ) ].map( ( b ) => Math.round( b.getBoundingClientRect().top ) );
		return { rows: new Set( tops ).size, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
	} );
	check( `public ${ width }px: ${ expect === 1 ? 'three boxes in one row' : 'boxes stacked' }, no sideways scroll`, r.rows === expect && ! r.overflow, JSON.stringify( r ) );
	await p.close();
}
await front.close();
