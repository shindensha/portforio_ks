// Shared helpers for the editor harness tests.
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname( fileURLToPath( import.meta.url ) );
export const IMAGE =
	'data:image/svg+xml;utf8,' +
	encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#8ab"/></svg>'
	);

export async function open( blocks, { width = 1400, query = '' } = {} ) {
	const executablePath = [
		process.env.NECO_E2E_CHROME,
		'/opt/pw-browsers/chromium',
		'C:/Program Files/Google/Chrome/Application/chrome.exe',
		'/usr/bin/google-chrome',
		'/usr/bin/chromium',
		'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	].find( ( file ) => file && existsSync( file ) );
	const browser = await chromium.launch( { executablePath, headless: true } );
	const page = await browser.newPage( { viewport: { width, height: 1000 } } );
	const errors = [];
	page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	page.on( 'console', ( m ) => m.type() === 'error' && errors.push( m.text() ) );
	await page.goto( 'file://' + path.join( here, 'index.html' ) + query );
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
