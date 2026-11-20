// 「ページ内の画像の効果」 on a public-like page (rendered by the real motion renderer with the page
// setting hover zoom + lightbox): images zoom on hover and open in the lightbox; a gallery's
// lightbox pages through its images; an image linking to a page keeps its link; an image with
// neco-no-page-fx is left alone.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const file = path.join( mkdtempSync( path.join( tmpdir(), 'neco-page-images-' ) ), 'page.html' );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/page-images.php' ), file ], { encoding: 'utf8' } );
check( 'page builds', php.status === 0, php.stdout + php.stderr );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const p = await browser.newPage( { viewport: { width: 1100, height: 900 } } );
const errors = [];
p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
await p.goto( 'file://' + file );
await p.waitForTimeout( 400 );

const scale = ( sel ) => p.evaluate( ( sel ) => {
	const s = getComputedStyle( document.querySelector( sel ) ).scale;
	return s === 'none' ? 1 : Number( s.split( ' ' )[ 0 ] );
}, sel );
await p.hover( '#single img' );
await p.waitForTimeout( 800 );
check( 'image: zooms on hover', ( await scale( '#single img' ) ) > 1.02, String( await scale( '#single img' ) ) );
await p.mouse.move( 5, 5 );
await p.waitForTimeout( 800 );
check( 'image: back to normal after hover', Math.abs( ( await scale( '#single img' ) ) - 1 ) < 0.01 );

await p.click( '#single img' );
await p.waitForTimeout( 400 );
const open = () => p.evaluate( () => {
	const d = document.querySelector( 'dialog.neco-lightbox[open]' );
	return d ? { src: d.querySelector( 'img' )?.getAttribute( 'alt' ) || d.querySelector( 'img' )?.src.slice( -40 ), text: d.textContent } : null;
} );
let box = await open();
check( 'image: click opens the lightbox with that image', !! box && /一枚目/.test( box.src + box.text ), JSON.stringify( box ) );
await p.keyboard.press( 'Escape' );
await p.waitForTimeout( 300 );
check( 'lightbox closes with Esc', null === ( await open() ) );

await p.click( '#g1 img' );
await p.waitForTimeout( 400 );
box = await open();
check( 'gallery: click opens the lightbox on that image (B)', !! box && /B/.test( box.src + box.text ), JSON.stringify( box ) );
await p.click( 'dialog.neco-lightbox .is-next' );
await p.waitForTimeout( 400 );
box = await open();
check( 'gallery: "次の画像" moves to the next image of the gallery (C)', !! box && /C/.test( box.src + box.text ), JSON.stringify( box ) );
await p.keyboard.press( 'Escape' );
await p.waitForTimeout( 300 );
const dialogs = await p.evaluate( () => document.querySelectorAll( 'dialog.neco-lightbox' ).length );
check( 'gallery: one lightbox per click (the images have none of their own)', dialogs <= 2, String( dialogs ) );
await p.hover( '#g2 img' );
await p.waitForTimeout( 800 );
check( 'gallery images zoom on hover too', ( await scale( '#g2 img' ) ) > 1.02 );

const state = await p.evaluate( () => ( {
	linked: document.querySelector( '#linked' ).className,
	linkedHref: document.querySelector( '#linked a' ).getAttribute( 'href' ),
	skipped: document.querySelector( '#skipped' ).className,
} ) );
check( 'image linking to a page: zooms, no lightbox (link kept)', /neco-hv-zoom/.test( state.linked ) && ! /neco-ck-lightbox/.test( state.linked ) && state.linkedHref === 'https://example.test/contact/', JSON.stringify( state ) );
check( 'image with neco-no-page-fx: no effects', ! /neco-fx/.test( state.skipped ), state.skipped );
check( 'no page errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
