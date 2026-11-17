// ギャラリー (rebuilt): images are whole by default (no cutting), the slider shows exactly the
// chosen number per view, its height can be set, "contain" / "cover" inside a frame, justified
// rows share one height and keep proportions, and galleries saved before the rebuild open as
// valid blocks (a chosen ratio keeps cutting).
import { open, check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const root = path.resolve( here, '../../..' );
const svg = ( w, h, c ) => 'data:image/svg+xml;utf8,' + encodeURIComponent( `<svg xmlns="http://www.w3.org/2000/svg" width="${ w }" height="${ h }"><rect width="${ w }" height="${ h }" fill="${ c }"/></svg>` );
const sizes = [ [ 1200, 800, '#d33' ], [ 600, 900, '#3a3' ], [ 1000, 1000, '#33d' ], [ 1600, 700, '#aa3' ], [ 700, 1050, '#a3a' ], [ 900, 600, '#3aa' ] ];
const images = sizes.map( ( [ w, h, c ], i ) => ( { id: i + 1, url: svg( w, h, c ), alt: '', caption: '', width: w, height: h } ) );

const { browser: eb, page: ep, errors: eerr } = await open( [] );
const made = await ep.evaluate( ( images ) => {
	const h = window.harness;
	const g = ( attrs ) => h.serialize( [ h.createBlock( 'neco/gallery', { images, lightbox: false, ...attrs } ) ] ).replace( /<!--[\s\S]*?-->/g, '' );
	return {
		grid: g( { layout: 'grid', columns: 3 } ),
		gridCover: g( { layout: 'grid', columns: 3, ratio: '1/1', fit: 'cover' } ),
		gridContain: g( { layout: 'grid', columns: 3, ratio: '1/1', fit: 'contain', frameBg: '#eeeeee' } ),
		slider1: g( { layout: 'slider', columns: 1 } ),
		slider2h: g( { layout: 'slider', columns: 2, height: 360 } ),
		sliderPeek: g( { layout: 'slider', columns: 2, peek: true } ),
		justified: g( { layout: 'justified', rowHeight: 200 } ),
	};
}, images );
// Galleries saved before the rebuild.
const old = readFileSync( path.join( root, 'tests/fixtures/gallery-v1.html' ), 'utf8' );
const migrated = await ep.evaluate( ( html ) => window.harness.parse( html ).map( ( b ) => ( { valid: b.isValid, fit: b.attributes.fit, peek: b.attributes.peek, ratio: b.attributes.ratio, layout: b.attributes.layout } ) ), old );
check( 'galleries saved before the rebuild open as valid blocks', migrated.length === 3 && migrated.every( ( b ) => b.valid ), JSON.stringify( migrated ) );
check( 'old gallery with a ratio keeps cutting (fit: cover); others show whole images', migrated[ 1 ].fit === 'cover' && migrated[ 0 ].fit === 'contain' && migrated[ 2 ].fit === 'contain' && migrated[ 2 ].peek === false, JSON.stringify( migrated ) );
check( 'no editor errors', eerr.length === 0, eerr.join( '\n' ) );
await eb.close();

const css = readFileSync( path.join( root, 'plugin/build/blocks/gallery/style-index.css' ), 'utf8' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-gallery-' ) );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const page = await browser.newPage( { viewport: { width: 1200, height: 900 } } );
const show = async ( markup, width = 1200 ) => {
	await page.setViewportSize( { width, height: 900 } );
	const file = path.join( dir, 'g.html' );
	writeFileSync( file, `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}main{max-width:1000px;margin:0 auto;padding:0 20px}${ css }</style></head><body><main>${ markup }</main></body></html>` );
	await page.goto( 'file://' + file );
	await page.waitForTimeout( 150 );
	return page.evaluate( () => {
		const list = document.querySelector( '.neco-gallery__list' ).getBoundingClientRect();
		return [ ...document.querySelectorAll( '.neco-gallery__item' ) ].map( ( li ) => {
			const img = li.querySelector( 'img' );
			const r = img.getBoundingClientRect();
			const cs = getComputedStyle( img );
			return { x: Math.round( r.left - list.left ), y: Math.round( r.top - list.top ), w: Math.round( r.width ), h: Math.round( r.height ), fit: cs.objectFit, nat: img.naturalWidth / img.naturalHeight, bg: cs.backgroundColor, listW: Math.round( list.width ), visible: r.right <= list.right + 1 && r.left >= list.left - 1 };
		} );
	} );
};
const keeps = ( x ) => Math.abs( x.w / x.h - x.nat ) < 0.03;

let r = await show( made.grid );
check( 'grid (default): every image whole, in its own proportions', r.every( keeps ) && r.every( ( x ) => x.fit !== 'cover' ), JSON.stringify( r ) );
check( 'grid: three columns, rows start together', new Set( r.slice( 0, 3 ).map( ( x ) => x.y ) ).size === 1 && r[ 3 ].y > r[ 0 ].y, JSON.stringify( r.map( ( x ) => [ x.x, x.y ] ) ) );

r = await show( made.gridCover );
check( 'grid 1:1 + 枠いっぱい: equal square frames, cut to fill', r.every( ( x ) => Math.abs( x.w - x.h ) <= 2 && x.fit === 'cover' ), JSON.stringify( r ) );
r = await show( made.gridContain );
check( 'grid 1:1 + 全体を見せる: equal square frames, whole image with the margin color', r.every( ( x ) => Math.abs( x.w - x.h ) <= 2 && x.fit === 'contain' && x.bg === 'rgb(238, 238, 238)' ), JSON.stringify( r ) );

r = await show( made.slider1 );
check( 'slider, 1 per view: exactly one image on screen (no 1.5)', r.filter( ( x ) => x.visible ).length === 1 && r[ 1 ].x >= r[ 0 ].listW, JSON.stringify( r.map( ( x ) => [ x.x, x.w, x.visible ] ) ) );
check( 'slider without height: whole images, never taller than 75% of the screen', r.every( keeps ) && r.every( ( x ) => x.h <= 900 * 0.75 + 1 ), JSON.stringify( r.map( ( x ) => [ x.w, x.h ] ) ) );

r = await show( made.slider2h );
check( 'slider, height 360px: every slide 360px high, two per view, whole images (contain)', r.every( ( x ) => x.h === 360 && x.fit === 'contain' ) && r.filter( ( x ) => x.visible ).length === 2, JSON.stringify( r.map( ( x ) => [ x.x, x.w, x.h, x.fit ] ) ) );
r = await show( made.slider2h, 390 );
check( 'slider on a phone: the height stays within 75% of the screen width', r.every( ( x ) => x.h <= 390 * 0.75 + 1 ), JSON.stringify( r.map( ( x ) => x.h ) ) );

r = await show( made.sliderPeek );
check( 'slider with 「次の画像を少し見せる」: a part of the third image shows', r[ 2 ].x < r[ 0 ].listW && ! r[ 2 ].visible, JSON.stringify( r.map( ( x ) => [ x.x, x.w ] ) ) );

r = await show( made.justified );
const rows = {};
for ( const x of r ) {
	( rows[ x.y ] ||= [] ).push( x );
}
const full = Object.values( rows ).slice( 0, -1 );
check( 'justified: whole images in their own proportions', r.every( keeps ), JSON.stringify( r ) );
check( 'justified: images of a row share one height', full.length >= 1 && full.every( ( row ) => Math.max( ...row.map( ( x ) => x.h ) ) - Math.min( ...row.map( ( x ) => x.h ) ) <= 2 ), JSON.stringify( rows ) );
check( 'justified: full rows fill the width', full.every( ( row ) => Math.abs( Math.max( ...row.map( ( x ) => x.x + x.w ) ) - row[ 0 ].listW ) <= 3 ), JSON.stringify( rows ) );

// Old markup on the page (not yet saved again): a chosen ratio keeps cutting as before.
const oldGrid = old.split( '<!-- /wp:neco/gallery -->' )[ 1 ].replace( /<!--[\s\S]*?-->/g, '' );
r = await show( oldGrid );
check( 'old gallery with 4:3 on the page: still 4:3 frames', r.every( ( x ) => Math.abs( x.w / x.h - 4 / 3 ) < 0.03 && x.fit === 'cover' ), JSON.stringify( r ) );
await browser.close();
