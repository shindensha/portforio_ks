// Shared helpers for the editor harness tests.
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname( fileURLToPath( import.meta.url ) );
export const IMAGE =
	'data:image/svg+xml;utf8,' +
	encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#8ab"/></svg>'
	);

/**
 * Serves the harness over http (for features that need a same-origin iframe, such as the
 * block preview); file:// is used otherwise.
 */
function serve() {
	const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
	const server = http.createServer( ( req, res ) => {
		const file = path.join( here, decodeURIComponent( new URL( req.url, 'http://x' ).pathname ) );
		if ( ! file.startsWith( here ) || ! existsSync( file ) ) {
			res.writeHead( 404 ).end();
			return;
		}
		res.writeHead( 200, { 'content-type': types[ path.extname( file ) ] || 'application/octet-stream' } ).end( readFileSync( file ) );
	} );
	return new Promise( ( resolve ) => server.listen( 0, '127.0.0.1', () => resolve( server ) ) );
}

export async function open( blocks, { width = 1400, query = '', http: overHttp = false } = {} ) {
	const executablePath = [
		process.env.NECO_E2E_CHROME,
		'/opt/pw-browsers/chromium',
		'C:/Program Files/Google/Chrome/Application/chrome.exe',
		'/usr/bin/google-chrome',
		'/usr/bin/chromium',
		'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	].find( ( file ) => file && existsSync( file ) );
	const browser = await chromium.launch( { executablePath, headless: true } );
	let base = 'file://' + path.join( here, 'index.html' );
	if ( overHttp ) {
		const server = await serve();
		base = `http://127.0.0.1:${ server.address().port }/index.html`;
		browser.on( 'disconnected', () => server.close() );
	}
	const page = await browser.newPage( { viewport: { width, height: 1000 } } );
	const errors = [];
	page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	page.on( 'console', ( m ) => m.type() === 'error' && errors.push( m.text() ) );
	await page.goto( base + query );
	await page.waitForFunction( () => window.harness );
	await page.evaluate( ( list ) => {
		const h = window.harness;
		const build = ( [ name, attrs, inner ] ) =>
			h.createBlock( name, attrs || {}, ( inner || [] ).map( build ) );
		h.mount( list.map( build ) );
	}, blocks );
	await page.waitForTimeout( 300 );
	return { browser, page, errors };
}

export const blocks = ( page ) =>
	page.evaluate( () => window.harness.select( 'core/block-editor' ).getBlocks() );

let failures = 0;
export function check( name, ok, detail = '' ) {
	console.log( `${ ok ? 'ok  ' : 'FAIL' } ${ name }${ ok ? '' : ' ' + detail }` );
	if ( ! ok ) {
		failures++;
		process.exitCode = 1;
	}
}
export const failed = () => failures;
