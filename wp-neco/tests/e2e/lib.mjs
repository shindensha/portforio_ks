/**
 * Small helpers for end-to-end checks against the local test site with the installed Chrome.
 * Override with NECO_E2E_BASE / NECO_E2E_CHROME.
 */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

export const BASE = process.env.NECO_E2E_BASE || 'http://tst.local';

const CHROME_CANDIDATES = [
	process.env.NECO_E2E_CHROME,
	'C:/Program Files/Google/Chrome/Application/chrome.exe',
	'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium',
	'/usr/bin/chromium-browser',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter( Boolean );

export async function launch( options = {} ) {
	const executablePath = CHROME_CANDIDATES.find( ( path ) => existsSync( path ) );
	if ( ! executablePath ) {
		throw new Error( 'Chrome or Edge was not found. Set NECO_E2E_CHROME.' );
	}
	return chromium.launch( { executablePath, headless: true, ...options } );
}

export function runner( title ) {
	let pass = 0;
	const failures = [];
	return {
		check( label, actual, expected ) {
			const a = JSON.stringify( actual );
			const e = JSON.stringify( expected );
			if ( a === e ) {
				pass++;
			} else {
				failures.push( `${ label }\n      expected: ${ e }\n      actual:   ${ a }` );
			}
		},
		ok( label, condition ) {
			this.check( label, Boolean( condition ), true );
		},
		done() {
			for ( const failure of failures ) {
				console.log( `  FAIL  ${ failure }` );
			}
			console.log( `${ title }: ${ pass } passed, ${ failures.length } failed` );
			process.exitCode = failures.length ? 1 : 0;
		},
	};
}
