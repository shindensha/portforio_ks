// 追従ボックス (neco/floating-cta). Editor: inserted with 「お申し込みはこちら」 inside, place buttons,
// shown in place on the canvas (not fixed), close button optional, saved markup valid.
// Public page (saved markup + block CSS + view script): hidden at the top, fixed in the corner
// after scrolling, hidden while the footer is in view, closed with ×, stays closed in that tab
// (not in a new one), a bar along the bottom on phones, the bar position, "0" = shown at once,
// and without scripts it is simply shown.
import { open, blocks, check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const { browser, page, errors } = await open( [ [ 'neco/floating-cta' ] ] );
let list = await blocks( page );
const box = list[ 0 ];
const names = ( b ) => [ b.name, ...( b.innerBlocks || [] ).flatMap( names ) ];
check( 'inserted with a short text and the 「お申し込みはこちら」 button inside', JSON.stringify( names( box ) ) === JSON.stringify( [ 'neco/floating-cta', 'core/paragraph', 'core/buttons', 'core/button' ] ) && JSON.stringify( box.innerBlocks ).includes( 'お申し込みはこちら' ), JSON.stringify( names( box ) ) );
check( 'it gets its own id (to stay closed after ×)', /^f[a-z0-9]{4,}$/.test( box.attributes.boxId ), box.attributes.boxId );
await page.evaluate( ( id ) => window.harness.dispatch( 'core/block-editor' ).selectBlock( id ), box.clientId );
await page.waitForTimeout( 300 );
const hint = page.getByRole( 'button', { name: 'わかった' } );
if ( await hint.count() ) {
	await hint.first().click();
}
await page.getByRole( 'button', { name: '左下', exact: true } ).click();
await page.waitForTimeout( 200 );
list = await blocks( page );
check( 'place buttons: 左下 saved', list[ 0 ].attributes.position === 'bottom-left' );
const canvas = await page.evaluate( () => {
	const el = document.querySelector( '.wp-block-neco-floating-cta' );
	const cs = getComputedStyle( el );
	return { cls: el.className, position: cs.position, label: el.querySelector( '.neco-fcta__where' )?.textContent };
} );
check( 'canvas: shown in place (not fixed) with a note where it will be', canvas.position === 'relative' && /is-pos-bottom-left/.test( canvas.cls ) && /左下/.test( canvas.label ), JSON.stringify( canvas ) );
await page.getByLabel( '閉じるボタンを付ける' ).uncheck();
await page.waitForTimeout( 200 );
const save = ( attrs ) => page.evaluate( ( attrs ) => {
	const h = window.harness;
	const b = h.select( 'core/block-editor' ).getBlocks()[ 0 ];
	h.dispatch( 'core/block-editor' ).updateBlockAttributes( b.clientId, attrs );
	const html = h.serialize( h.select( 'core/block-editor' ).getBlocks() );
	return { html, valid: h.parse( html ).every( ( x ) => x.isValid ) };
}, attrs );
let saved = await save( {} );
check( 'without the close button: none saved, markup valid', ! /neco-fcta__close/.test( saved.html ) && saved.valid, saved.html );
const corner = await save( { position: 'bottom-right', closable: true, remember: true, showAfter: 300 } );
const bar = await save( { position: 'bottom-bar', showAfter: 0, closable: true } );
check( 'saved markup valid (corner, bar)', corner.valid && bar.valid );
check( 'saved: place, phone bar, scroll amount, footer, remember id, close button with its name', /is-pos-bottom-right/.test( corner.html ) && /is-sp-bar/.test( corner.html ) && /data-neco-show-after="300"/.test( corner.html ) && /data-neco-hide-footer="1"/.test( corner.html ) && /data-neco-remember="f[a-z0-9]+"/.test( corner.html ) && /<button type="button" class="neco-fcta__close" aria-label="閉じる">/.test( corner.html ) && /aria-label="お申し込み"/.test( corner.html ), corner.html );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();

// Public page.
const css = readFileSync( path.join( root, 'packages/blocks/floating-cta/style.css' ), 'utf8' );
const js = ts.transpileModule( readFileSync( path.join( root, 'packages/blocks/floating-cta/view.ts' ), 'utf8' ), { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } } ).outputText;
const dir = mkdtempSync( path.join( tmpdir(), 'neco-fcta-' ) );
const pageOf = ( markup, name ) => {
	const file = path.join( dir, name + '.html' );
	writeFileSync( file, `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font-family:sans-serif}main{height:3000px;background:linear-gradient(#eef,#fee)}footer{height:400px;background:#333;color:#fff}${ css }</style></head><body><main>本文</main>${ markup }<footer>フッター</footer><script type="module">${ js }</script></body></html>` );
	return 'file://' + file;
};
const cornerUrl = pageOf( corner.html, 'corner' );
const barUrl = pageOf( bar.html, 'bar' );
const front = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const ctx = await front.newContext( { viewport: { width: 1200, height: 800 } } );
const p = await ctx.newPage();
const perrors = [];
p.on( 'pageerror', ( e ) => perrors.push( String( e ) ) );
const state = ( pg ) => pg.evaluate( () => {
	const el = document.querySelector( '.wp-block-neco-floating-cta' );
	const cs = getComputedStyle( el );
	const r = el.getBoundingClientRect();
	return { shown: cs.visibility === 'visible' && cs.display !== 'none' && Number( cs.opacity ) > 0.9, inert: el.hasAttribute( 'inert' ), position: cs.position, left: Math.round( r.left ), right: Math.round( r.right ), bottom: Math.round( r.bottom ), width: Math.round( r.width ) };
} );
const scroll = async ( pg, y ) => {
	await pg.evaluate( ( y ) => window.scrollTo( 0, y ), y );
	await pg.waitForTimeout( 600 );
};
await p.goto( cornerUrl );
await p.waitForTimeout( 400 );
let s = await state( p );
check( 'page top: not shown yet, out of keyboard reach', ! s.shown && s.inert, JSON.stringify( s ) );
await scroll( p, 500 );
s = await state( p );
check( 'after scrolling 300px+: shown, fixed 20px from the bottom-right corner, 320px wide', s.shown && ! s.inert && s.position === 'fixed' && Math.abs( s.right - 1180 ) <= 2 && Math.abs( s.bottom - 780 ) <= 2 && s.width === 320, JSON.stringify( s ) );
await scroll( p, 1500 );
s = await state( p );
check( 'stays on screen while scrolling', s.shown && Math.abs( s.bottom - 780 ) <= 2, JSON.stringify( s ) );
await scroll( p, 99999 );
s = await state( p );
check( 'footer in view: hidden (does not cover the footer)', ! s.shown, JSON.stringify( s ) );
await scroll( p, 1500 );
s = await state( p );
check( 'back from the footer: shown again', s.shown, JSON.stringify( s ) );
await p.click( '.neco-fcta__close' );
await p.waitForTimeout( 600 );
s = await state( p );
check( '× closes it', ! s.shown, JSON.stringify( s ) );
await p.reload();
await p.waitForTimeout( 300 );
await scroll( p, 800 );
s = await state( p );
check( 'stays closed on the next page view in that tab', ! s.shown, JSON.stringify( s ) );
const other = await front.newContext( { viewport: { width: 1200, height: 800 } } );
const q = await other.newPage();
await q.goto( cornerUrl );
await scroll( q, 800 );
check( 'a new visit (new tab / session) shows it again', ( await state( q ) ).shown );
await other.close();

const phone = await front.newContext( { viewport: { width: 390, height: 800 }, isMobile: true } );
const m = await phone.newPage();
await m.goto( cornerUrl );
await scroll( m, 600 );
s = await state( m );
check( 'phone: a bar along the bottom, full width', s.shown && s.left === 0 && s.right === 390 && s.bottom === 800, JSON.stringify( s ) );
const overflow = await m.evaluate( () => document.documentElement.scrollWidth > window.innerWidth );
check( 'phone: nothing sticks out sideways', ! overflow );
await phone.close();

// Same box id as above (closed in that tab): a fresh visit.
const fresh = await ( await front.newContext( { viewport: { width: 1200, height: 800 } } ) ).newPage();
await fresh.goto( barUrl );
await fresh.waitForTimeout( 400 );
s = await state( fresh );
check( 'bar position with "0": shown from the start, full width at the bottom', s.shown && s.left === 0 && s.right === 1200 && s.bottom === 800, JSON.stringify( s ) );

const nojs = await front.newContext( { viewport: { width: 1200, height: 800 }, javaScriptEnabled: false } );
const n = await nojs.newPage();
await n.goto( cornerUrl );
s = await state( n );
check( 'without scripts: simply shown in the corner', s.shown && s.position === 'fixed', JSON.stringify( s ) );
await nojs.close();
check( 'no page errors', perrors.length === 0, perrors.join( ' | ' ) );
await front.close();
