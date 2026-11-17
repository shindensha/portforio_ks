// スクロールで拡大 (scroll.zoom): while scrolling, a full-width block zooms without making the
// page wider than the screen (no sideways scroll), and an image block zooms inside its frame.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const css = readFileSync( path.join( root, 'plugin/modules/motion/assets/core.css' ), 'utf8' );
const js = readFileSync( path.join( root, 'plugin/build/motion-runtime.js' ), 'utf8' );
const img = 'data:image/svg+xml;utf8,' + encodeURIComponent( '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600"><rect width="1200" height="600" fill="#8ab"/></svg>' );
const px = JSON.stringify( { x: 0, y: 0, r: 0, s: 50, o: 'none' } ).replace( /"/g, '&quot;' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-zoom-' ) );
const file = path.join( dir, 'zoom.html' );
writeFileSync( file, `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}${ css }</style></head><body>
	<div style="height:900px"></div>
	<div id="wide" class="neco-fx neco-fx-m neco-px-zoom" data-neco-px="${ px }" style="width:100%;height:300px;background:#d33">全幅のブロック</div>
	<div style="height:200px"></div>
	<figure id="photo" class="wp-block-image neco-fx neco-fx-m neco-px-zoom" data-neco-px="${ px }" style="margin:0 auto;width:600px"><img src="${ img }" alt="" style="display:block;width:100%;height:auto"></figure>
	<div style="height:1500px"></div>
	<script type="module">${ js }</script></body></html>` );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const page = await browser.newPage( { viewport: { width: 1200, height: 800 } } );
const errors = [];
page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
await page.goto( 'file://' + file );
await page.waitForTimeout( 400 );
const state = () => page.evaluate( () => {
	const wide = document.getElementById( 'wide' ).getBoundingClientRect();
	const fig = document.getElementById( 'photo' ).getBoundingClientRect();
	const im = document.querySelector( '#photo img' ).getBoundingClientRect();
	return { pageW: document.documentElement.scrollWidth, viewW: innerWidth, scrollX: scrollX, wideW: Math.round( wide.width ), figW: Math.round( fig.width ), imgW: Math.round( im.width ), s: document.getElementById( 'wide' ).style.getPropertyValue( '--neco-px-s' ) };
} );
for ( const y of [ 700, 1100, 1500 ] ) {
	await page.evaluate( ( y ) => window.scrollTo( 0, y ), y );
	await page.waitForTimeout( 250 );
	const s = await state();
	check( `scrolled to ${ y }: the block zooms (${ s.s })`, Number( s.s ) > 1, JSON.stringify( s ) );
	check( `scrolled to ${ y }: the page is not wider than the screen`, s.pageW <= s.viewW, JSON.stringify( s ) );
	check( `scrolled to ${ y }: the image block keeps its frame, the image zooms inside`, s.figW === 600 && s.imgW > 600, JSON.stringify( s ) );
}
await page.mouse.wheel( 400, 0 );
await page.waitForTimeout( 200 );
check( 'the page cannot be scrolled sideways', ( await page.evaluate( () => scrollX ) ) === 0 );
check( 'no errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
