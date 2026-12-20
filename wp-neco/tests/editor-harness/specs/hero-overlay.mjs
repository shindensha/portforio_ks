// 「ページの先頭がヒーローブロックなら重ねる」: the studio header lies over a hero block at the top
// of the content — the bar is see-through with white text, the hero starts at the top of the
// page and its content moves down below the bar; after scrolling the bar gets its color back.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-overhero-' ) );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/header-studio.php' ), dir ], { encoding: 'utf8' } );
check( 'pages build (PHP checks pass)', php.status === 0, php.stdout.slice( -400 ) + php.stderr );
const runtime = readFileSync( path.join( root, 'plugin/build/header-studio-runtime.js' ), 'utf8' );
const file = path.join( dir, 'over-hero.html' );
writeFileSync( file, readFileSync( file, 'utf8' ).replace( '</body>', `<script type="module">${ runtime }</script></body>` ) );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );

for ( const width of [ 1280, 390 ] ) {
	const p = await browser.newPage( { viewport: { width, height: 800 } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( 'file://' + file );
	await p.waitForTimeout( 300 );
	const state = () => p.evaluate( () => {
		const bar = document.querySelector( '.neco-hs__bar' );
		const hero = document.querySelector( '.wp-block-neco-hero' ).getBoundingClientRect();
		const title = document.getElementById( 'hero-title' ).getBoundingClientRect();
		return { bg: getComputedStyle( bar ).backgroundColor, color: getComputedStyle( bar ).color, barBottom: Math.round( bar.getBoundingClientRect().bottom ), heroTop: Math.round( hero.top + window.scrollY ), titleTop: Math.round( title.top ), cls: document.querySelector( '.neco-hs' ).className };
	} );
	const s = await state();
	const label = width > 800 ? 'PC' : 'phone';
	check( `${ label }: header over the hero, see-through with white text`, s.cls.includes( 'is-overlay-block' ) && s.bg === 'rgba(0, 0, 0, 0)' && s.color === 'rgb(255, 255, 255)', JSON.stringify( s ) );
	check( `${ label }: the hero starts at the top of the page`, s.heroTop === 0, JSON.stringify( s ) );
	check( `${ label }: the hero's content is below the bar`, s.titleTop >= s.barBottom, JSON.stringify( s ) );
	await p.mouse.wheel( 0, 900 );
	await p.waitForTimeout( 400 );
	const after = await state();
	check( `${ label }: after scrolling the bar has its color`, after.bg !== 'rgba(0, 0, 0, 0)', JSON.stringify( after ) );
	if ( width > 800 ) {
		await p.evaluate( () => window.scrollTo( 0, 0 ) );
		await p.waitForTimeout( 1000 );
		await p.screenshot( { path: path.join( dir, 'over-hero.png' ) } );
	}
	check( `${ label }: no errors`, errors.length === 0, errors.join( '\n' ) );
	await p.close();
}
console.log( 'screenshot in ' + dir );
await browser.close();
