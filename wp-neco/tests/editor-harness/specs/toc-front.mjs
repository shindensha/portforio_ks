// 目次 on a public-like page (built by the real Toc.php with a 100px fixed header and a
// 120px offset): numbered nested list, jumping to a heading keeps it below the header,
// the box closes and opens, and every link points at a heading that exists.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const file = path.join( mkdtempSync( path.join( tmpdir(), 'neco-toc-' ) ), 'page.html' );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/toc.php' ), file ], { encoding: 'utf8' } );
check( 'page builds', php.status === 0, php.stdout + php.stderr );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const p = await browser.newPage( { viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' } );
const errors = [];
p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
await p.goto( 'file://' + file );

const links = await p.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-toc a' ) ].map( ( a ) => ( {
	text: a.textContent,
	target: !! document.getElementById( decodeURIComponent( a.hash.slice( 1 ) ) ),
	depth: a.closest( '.neco-toc__sub' ) ? 2 : 1,
} ) ) );
check( 'five entries in page order', links.map( ( l ) => l.text ).join( '/' ) === 'ねこの種類/長毛種/短毛種/ごはん/まとめ', JSON.stringify( links ) );
check( 'every link has its heading', links.every( ( l ) => l.target ) );
check( 'H3 entries are nested under their H2', links.map( ( l ) => l.depth ).join( '' ) === '12211' );
const counters = await p.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-toc .neco-toc__item' ) ].map( ( li ) => getComputedStyle( li ).counterIncrement ).join( '|' ) );
check( 'numbered: each entry counts (numbers checked on the screenshot)', /neco-toc 1/.test( counters ) && counters.split( '|' ).length === 5, counters );

await p.click( '.wp-block-neco-toc a >> text=ごはん' );
await p.waitForTimeout( 300 );
const top = await p.evaluate( () => [ ...document.querySelectorAll( 'h2' ) ].find( ( h ) => h.textContent === 'ごはん' ).getBoundingClientRect().top );
check( 'jump keeps the heading below the fixed header (offset 120px)', top >= 100 && top <= 140, String( top ) );

const visible = () => p.evaluate( () => {
	const list = document.querySelector( '.wp-block-neco-toc .neco-toc__list' );
	return !! list && list.checkVisibility() && list.closest( 'details' ).open;
} );
await p.evaluate( () => window.scrollTo( 0, 0 ) );
check( 'open at first', await visible() );
await p.click( '.wp-block-neco-toc summary' );
check( 'title click closes it', ! ( await visible() ) );
await p.keyboard.press( 'Enter' );
check( 'Enter on the title opens it again', await visible() );
const shot = path.join( path.dirname( file ), 'toc.png' );
await p.locator( '.wp-block-neco-toc' ).screenshot( { path: shot } );
console.log( 'screenshot:', shot );
check( 'no page errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
