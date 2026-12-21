// Entrances below the fold (the checks of tests/e2e/blocks.mjs and m3.mjs, without
// WordPress): with the real motion runtime and CSS, a heading and a paragraph that start
// below the first screen wait hidden ("is-neco-pending": visibility hidden at their place),
// are not readable before scrolling, and become fully visible after being scrolled into view
// — also while another script (an ad) fails to load.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const css = [ 'core.css', 'reveal.css' ].map( ( f ) => readFileSync( path.join( root, 'plugin/modules/motion/assets', f ), 'utf8' ) ).join( '\n' );
const runtime = readFileSync( path.join( root, 'plugin/build/motion-runtime.js' ), 'utf8' );
const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}${ css }</style></head><body>
<p>最初の画面</p><div style="height:1600px"></div>
<h2 id="h" class="wp-block-neco-heading neco-fx neco-fx-m neco-rv" data-neco-rv="fade-up"><span class="neco-heading__text">下の見出し</span></h2>
<div style="height:400px"></div>
<p id="p" class="neco-b-m3motion01 neco-fx neco-fx-m neco-rv" data-neco-rv="fade-up">広告が失敗しても読める本文</p>
<div style="height:800px"></div>
<script src="https://ads.invalid/neco-audit-slow.js"></script>
</body></html>`;

const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const page = await browser.newPage( { viewport: { width: 1280, height: 900 } } );
await page.route( '**/neco-audit-slow.js', ( route ) => route.abort() );
await page.setContent( html, { waitUntil: 'load' } );
await page.evaluate( ( code ) => {
	const s = document.createElement( 'script' );
	s.type = 'module';
	s.src = URL.createObjectURL( new Blob( [ code ], { type: 'text/javascript' } ) );
	document.body.appendChild( s );
}, runtime );
await page.waitForFunction( () => document.getElementById( 'h' ).classList.contains( 'is-neco-pending' ) || document.getElementById( 'h' ).classList.contains( 'is-neco-armed' ), null, { timeout: 5000 } );

// Same predicate as tests/e2e/blocks.mjs.
const waiting = ( el ) => {
	const text = el.querySelector( '.neco-heading__text' );
	const own = getComputedStyle( el );
	const inner = getComputedStyle( text );
	return {
		state: [ 'is-neco-pending', 'is-neco-armed' ].filter( ( c ) => el.classList.contains( c ) ),
		hidden: own.visibility === 'hidden' || inner.visibility === 'hidden' || inner.opacity === '0',
		done: el.classList.contains( 'is-neco-done' ),
	};
};
const heading = page.locator( '#h' );
const before = await heading.evaluate( waiting );
check( 'heading below the fold waits hidden (pending or armed)', before.state.length === 1 && before.hidden && ! before.done, JSON.stringify( before ) );
check( 'the waiting state is "pending" with visibility hidden (what WordPress showed)', before.state[ 0 ] === 'is-neco-pending' && ( await heading.evaluate( ( el ) => getComputedStyle( el ).visibility ) ) === 'hidden' );
const article = page.locator( '#p' );
check( 'the paragraph below the fold is not visible before scrolling (old m3 check failed here)', ! ( await article.isVisible() ) );

await heading.scrollIntoViewIfNeeded();
await page.waitForFunction( () => document.getElementById( 'h' ).classList.contains( 'is-neco-done' ), null, { timeout: 8000 } );
check( 'heading after scrolling: visible, opacity 1, no waiting class', await heading.evaluate( ( el ) => [ getComputedStyle( el.querySelector( '.neco-heading__text' ) ).opacity, getComputedStyle( el ).visibility, el.classList.contains( 'is-neco-pending' ) ].join() ) === '1,visible,false' );

// Same steps as tests/e2e/m3.mjs: scroll the paragraph into view and wait for it.
await article.scrollIntoViewIfNeeded();
await page.waitForFunction( () => { const cs = getComputedStyle( document.getElementById( 'p' ) ); return cs.visibility === 'visible' && Number( cs.opacity ) > 0.99; }, null, { timeout: 8000 } );
check( 'paragraph readable after scrolling while the ad script failed', ( await article.isVisible() ) && ( await article.evaluate( ( el ) => { const cs = getComputedStyle( el ); return cs.visibility === 'visible' && Number( cs.opacity ) > 0.99; } ) ) );
await browser.close();
