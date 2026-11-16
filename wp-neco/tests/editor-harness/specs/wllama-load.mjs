// The bundled translation engine (wllama) loads even when the server sends the file with a type
// the browser refuses for a module (the error "Failed to fetch dynamically imported module"),
// and the bulk translation runs in one tab at a time.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const vendor = path.resolve( here, '../../plugin/modules/translate/vendor/wllama' );
const engine = readFileSync( path.join( vendor, 'wllama.js' ) );
const server = http.createServer( ( req, res ) => {
	const url = new URL( req.url, 'http://x' );
	if ( url.pathname === '/' ) {
		res.writeHead( 200, { 'content-type': 'text/html' } ).end( '<!doctype html><meta charset="utf-8"><script src="/dist/harness.js"></script>' );
	} else if ( url.pathname.startsWith( '/dist/' ) ) {
		res.writeHead( 200, { 'content-type': 'text/javascript' } ).end( readFileSync( path.join( here, url.pathname ) ) );
	} else if ( url.pathname === '/good/wllama.js' ) {
		res.writeHead( 200, { 'content-type': 'text/javascript' } ).end( engine );
	} else if ( url.pathname === '/octet/wllama.mjs' ) {
		// What many servers send for .mjs.
		res.writeHead( 200, { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff' } ).end( engine );
	} else if ( url.pathname === '/blocked/wllama.js' ) {
		res.writeHead( 403, { 'content-type': 'text/html' } ).end( 'Forbidden' );
	} else {
		res.writeHead( 404 ).end();
	}
} );
await new Promise( ( r ) => server.listen( 0, '127.0.0.1', r ) );
const base = `http://127.0.0.1:${ server.address().port }`;
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const page = await browser.newPage();
await page.goto( base + '/' );
await page.waitForFunction( () => window.harness?.loadWllama );
const tryLoad = ( url ) =>
	page.evaluate( async ( u ) => {
		try {
			const m = await window.harness.loadWllama( u );
			return { ok: typeof m.Wllama === 'function' && typeof m.LoggerWithoutDebug !== 'undefined' };
		} catch ( e ) {
			return { ok: false, error: String( e.message || e ) };
		}
	}, url );
let r = await tryLoad( base + '/good/wllama.js' );
check( 'served as JavaScript: loads', r.ok, JSON.stringify( r ) );
const direct = await page.evaluate( async ( u ) => import( u ).then( () => 'loaded', ( e ) => String( e.message ) ), base + '/octet/wllama.mjs' );
check( 'the reported error happens with a wrong file type', /Failed to fetch dynamically imported module/.test( direct ), direct );
r = await tryLoad( base + '/octet/wllama.mjs' );
check( 'wrong file type: still loads (from the fetched text)', r.ok, JSON.stringify( r ) );
r = await tryLoad( base + '/blocked/wllama.js' );
check( 'blocked by the server: a clear message with the status', ! r.ok && /HTTP 403/.test( r.error ) && /WAF/.test( r.error ), JSON.stringify( r ) );

// Bulk translation runs in one tab at a time (same browser): a second tab waits.
const context = await browser.newContext();
const tab1 = await context.newPage();
const tab2 = await context.newPage();
for ( const tab of [ tab1, tab2 ] ) {
	await tab.goto( base + '/' );
	await tab.waitForFunction( () => window.harness?.holdTab );
}
const first = await tab1.evaluate( async () => {
	window.__release = await window.harness.holdTab();
	return typeof window.__release === 'function';
} );
const second = await tab2.evaluate( async () => ( await window.harness.holdTab() ) === null );
check( 'the first tab starts the bulk translation', first );
check( 'a second tab cannot start while the first runs', second );
await tab1.evaluate( () => window.__release() );
const after = await tab2.evaluate( async () => typeof ( await window.harness.holdTab() ) === 'function' );
check( 'after the first tab finishes, another tab can start', after );
await context.close();
await browser.close();
server.close();
