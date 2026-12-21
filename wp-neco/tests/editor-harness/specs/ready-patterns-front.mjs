// すぐ使えるブロック on a public-like page (motion classes from the real motion output, the
// block / motion CSS and runtime): below the fold the moving parts wait hidden, after scrolling
// to them every one ends fully visible; on phones nothing sticks out sideways and rows of
// columns stack.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-ready-' ) );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/ready-pattern-page.php' ), dir ], { encoding: 'utf8' } );
check( 'pages build', php.status === 0, php.stdout + php.stderr );
const files = readdirSync( dir ).filter( ( f ) => f.endsWith( '.html' ) ).sort();
check( 'one page per pattern (40+)', files.length >= 40, String( files.length ) );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
for ( const file of files ) {
	const name = file.replace( '.html', '' );
	for ( const width of [ 1280, 390 ] ) {
		const p = await browser.newPage( { viewport: { width, height: 800 } } );
		const errors = [];
		p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
		await p.goto( 'file://' + path.join( dir, file ) );
		await p.waitForTimeout( 300 );
		const waiting = await p.evaluate( () => [ ...document.querySelectorAll( 'main .neco-rv' ) ].filter( ( el ) => {
			const cs = getComputedStyle( el );
			return cs.visibility === 'hidden' || Number( cs.opacity ) < 0.05;
		} ).length );
		const total = await p.evaluate( () => document.querySelectorAll( 'main .neco-rv' ).length );
		// Scroll through the pattern step by step, then wait for the entrances to finish.
		const height = await p.evaluate( () => document.querySelector( 'main' ).getBoundingClientRect().height );
		for ( let y = 0; y <= height + 400; y += 300 ) {
			await p.evaluate( ( y ) => window.scrollTo( 0, 1100 - 400 + y ), y );
			await p.waitForTimeout( 120 );
		}
		await p.waitForTimeout( 1800 );
		const hidden = await p.evaluate( () => [ ...document.querySelectorAll( 'main .neco-rv' ) ].filter( ( el ) => {
			const cs = getComputedStyle( el );
			return cs.visibility === 'hidden' || Number( cs.opacity ) < 0.99;
		} ).map( ( el ) => el.className ) );
		if ( width === 1280 ) {
			// Text never takes the palette's "border" colour (the has-border-color name clash).
			const pale = await p.evaluate( () => {
				const border = getComputedStyle( document.documentElement ).getPropertyValue( '--wp--preset--color--border' ).trim();
				const probe = document.createElement( 'span' );
				probe.style.color = border;
				document.body.appendChild( probe );
				const rgb = getComputedStyle( probe ).color;
				probe.remove();
				return [ ...document.querySelectorAll( 'main h1, main h2, main h3, main p, main li' ) ].filter( ( el ) => el.textContent.trim() && getComputedStyle( el ).color === rgb ).length;
			} );
			check( `${ name }: no text drawn in the pale border colour`, pale === 0, String( pale ) );
			check( `${ name }: moving parts wait hidden below the fold (${ total })`, total > 0 && waiting > 0, `${ waiting }/${ total }` );
		}
		check( `${ name } ${ width }px: after scrolling every moving part is fully shown`, hidden.length === 0, hidden.join( ' | ' ) );
		if ( width === 390 ) {
			const r = await p.evaluate( () => {
				const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
				const rows = [ ...document.querySelectorAll( 'main .wp-block-columns:not(.is-not-stacked-on-mobile)' ) ].map( ( c ) => {
					const tops = [ ...c.children ].map( ( k ) => Math.round( k.getBoundingClientRect().top ) );
					return new Set( tops ).size === tops.length;
				} );
				return { overflow, stacked: rows.every( Boolean ) };
			} );
			check( `${ name } 390px: no sideways scroll, columns stacked`, ! r.overflow && r.stacked, JSON.stringify( r ) );
		}
		check( `${ name } ${ width }px: no errors`, errors.length === 0, errors.join( ' | ' ) );
		await p.close();
	}
}
await browser.close();
