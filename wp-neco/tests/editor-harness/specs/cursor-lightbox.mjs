// カスタムカーソルとライトボックス: a lightbox opens as a modal <dialog> in the browser's
// top layer, above any z-index. With the system cursor replaced, the custom cursor must still
// be drawn at the pointer over the open lightbox (checked on a real screenshot), follow the
// pointer there, and keep working after the lightbox closes.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-cl-' ) );
const page = ( name, settings, script = 'plugin/modules/motion/assets/cursor.js' ) => {
	const file = path.join( dir, `${ name }.html` );
	const r = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/site-motion-page.php' ), JSON.stringify( settings ), file, path.join( root, script ) ], { encoding: 'utf8' } );
	if ( r.status !== 0 ) {
		throw new Error( r.stderr + r.stdout );
	}
	return 'file://' + file;
};
const RED = '#ff0000';

// Share of pure-red pixels in a box around a point, read from a real screenshot.
async function redAround( p, x, y, half = 24 ) {
	const png = await p.screenshot( { clip: { x: x - half, y: y - half, width: half * 2, height: half * 2 } } );
	return p.evaluate( async ( b64 ) => {
		const img = await createImageBitmap( await ( await fetch( 'data:image/png;base64,' + b64 ) ).blob() );
		const c = new OffscreenCanvas( img.width, img.height );
		const g = c.getContext( '2d' );
		g.drawImage( img, 0, 0 );
		const d = g.getImageData( 0, 0, img.width, img.height ).data;
		let red = 0;
		for ( let i = 0; i < d.length; i += 4 ) {
			if ( d[ i ] > 200 && d[ i + 1 ] < 60 && d[ i + 2 ] < 60 ) {
				red++;
			}
		}
		return red;
	}, png.toString( 'base64' ) );
}

const openLightbox = ( p ) =>
	p.evaluate( () => {
		const d = document.createElement( 'dialog' );
		d.className = 'neco-lightbox';
		d.style.cssText = 'width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#111;color:#fff';
		d.innerHTML = '<button type="button" id="close" style="position:absolute;top:16px;right:16px">閉じる</button><img alt="" style="display:block;margin:80px auto;width:300px;height:200px;background:#8ab">';
		document.body.appendChild( d );
		d.showModal();
		d.querySelector( '#close' ).addEventListener( 'click', () => d.close() );
	} );

async function run( label, script, expectVisible ) {
	const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
	for ( const [ shape, settings ] of [
		[ 'dot-ring', { cursor: 'dot-ring', cursorColor: RED, hideSystem: true, cursorSize: 32 } ],
		[ 'sakura', { cursor: 'sakura', cursorColor: RED, hideSystem: true, cursorSize: 40 } ],
	] ) {
		const p = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
		const errors = [];
		p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
		await p.goto( page( `${ label }-${ shape }`, settings, script ) );
		await p.waitForTimeout( 300 );
		await p.mouse.move( 300, 300 );
		await p.mouse.move( 500, 400, { steps: 5 } );
		await p.waitForTimeout( 400 );
		const onPage = await redAround( p, 500, 400 );
		await openLightbox( p );
		await p.waitForTimeout( 100 );
		await p.mouse.move( 600, 350, { steps: 5 } );
		await p.waitForTimeout( 400 );
		const overLightbox = await redAround( p, 600, 350 );
		if ( ! expectVisible ) {
			check( `${ label } ${ shape }: reproduces the bug (cursor hidden under the lightbox)`, onPage > 10 && overLightbox === 0, JSON.stringify( { onPage, overLightbox } ) );
			await p.close();
			continue;
		}
		check( `${ shape }: cursor drawn on the page`, onPage > 10, String( onPage ) );
		check( `${ shape }: cursor drawn at the pointer over the open lightbox`, overLightbox > 10, String( overLightbox ) );
		check( `${ shape }: system cursor still replaced inside the lightbox`, ( await p.evaluate( () => getComputedStyle( document.querySelector( 'dialog img' ) ).cursor ) ) === 'none' );
		await p.mouse.move( 300, 200, { steps: 5 } );
		await p.waitForTimeout( 400 );
		check( `${ shape }: follows the pointer inside the lightbox`, ( await redAround( p, 300, 200 ) ) > 10 && ( await redAround( p, 600, 350 ) ) === 0 );
		// Clicks go through to the lightbox (the cursor never takes the pointer).
		const close = await p.evaluate( () => {
			const r = document.querySelector( '#close' ).getBoundingClientRect();
			return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
		} );
		await p.mouse.move( close.x, close.y, { steps: 3 } );
		await p.mouse.click( close.x, close.y );
		await p.waitForTimeout( 200 );
		check( `${ shape }: the lightbox closes with a click through the cursor`, ( await p.locator( 'dialog[open]' ).count() ) === 0 );
		await p.mouse.move( 450, 450, { steps: 5 } );
		await p.waitForTimeout( 400 );
		check( `${ shape }: cursor still drawn after the lightbox closed`, ( await redAround( p, 450, 450 ) ) > 10 );
		// A second lightbox opened later is also covered.
		await openLightbox( p );
		await p.mouse.move( 520, 300, { steps: 5 } );
		await p.waitForTimeout( 400 );
		check( `${ shape }: cursor drawn over a lightbox opened again`, ( await redAround( p, 520, 300 ) ) > 10 );
		check( `${ shape }: no page errors`, errors.length === 0, errors.join( ' | ' ) );
		await p.close();
	}
	await browser.close();
}

await run( 'fixed', 'plugin/modules/motion/assets/cursor.js', true );
if ( process.env.NECO_OLD_CURSOR ) {
	await run( 'old', process.env.NECO_OLD_CURSOR, false );
}
