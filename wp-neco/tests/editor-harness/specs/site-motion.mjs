// サイトの動き (public page): the custom cursor stays on the pointer over links and images (no
// jump), changes over links only as chosen, and can replace the system cursor (text fields
// keep theirs); the loading screens adapted from Skills draw and move.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-sm-' ) );
const page = ( name, settings ) => {
	const file = path.join( dir, `${ name }.html` );
	const r = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/site-motion-page.php' ), JSON.stringify( settings ), file, path.join( root, 'plugin/modules/motion/assets/cursor.js' ) ], { encoding: 'utf8' } );
	if ( r.status !== 0 ) {
		throw new Error( r.stderr + r.stdout );
	}
	return 'file://' + file;
};
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const center = ( p, sel ) => p.evaluate( ( s ) => {
	const r = document.querySelector( s ).getBoundingClientRect();
	return { x: Math.round( r.left + r.width / 2 ), y: Math.round( r.top + r.height / 2 ) };
}, sel );
const cursorState = ( p ) => p.evaluate( () => {
	const box = ( s ) => {
		const e = document.querySelector( s );
		if ( ! e ) {
			return null;
		}
		const r = e.getBoundingClientRect();
		return { x: Math.round( r.left + r.width / 2 ), y: Math.round( r.top + r.height / 2 ), w: Math.round( r.width ) };
	};
	const c = document.querySelector( '.neco-cursor' );
	return { dot: box( '.neco-cursor__dot' ), ring: box( '.neco-cursor__ring' ), on: c.classList.contains( 'is-on' ), link: c.classList.contains( 'is-link' ), shown: getComputedStyle( c ).opacity !== '0' };
} );
const systemCursor = ( p, sel ) => p.evaluate( ( s ) => getComputedStyle( document.querySelector( s ) ).cursor, sel );

{
	const p = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( page( 'grow', { cursor: 'dot-ring', cursorHover: 'grow', hideSystem: true, cursorSize: 32 } ) );
	await p.waitForTimeout( 300 );
	for ( const sel of [ '#link', '#photo', '#btn' ] ) {
		const c = await center( p, sel );
		await p.mouse.move( c.x - 60, c.y - 40 );
		await p.mouse.move( c.x, c.y, { steps: 6 } );
		await p.waitForTimeout( 700 );
		const s = await cursorState( p );
		check( `${ sel }: the cursor stays on the pointer (no jump)`, s.on && Math.abs( s.dot.x - c.x ) <= 2 && Math.abs( s.dot.y - c.y ) <= 2 && Math.abs( s.ring.x - c.x ) <= 3 && Math.abs( s.ring.y - c.y ) <= 3, JSON.stringify( { c, s } ) );
		check( `${ sel }: a little larger over it ("少し大きく")`, s.link && s.ring.w > 32 && s.ring.w < 48, JSON.stringify( s ) );
		check( `${ sel }: the system cursor is replaced`, ( await systemCursor( p, sel ) ) === 'none' );
	}
	check( 'body: the system cursor is replaced', ( await systemCursor( p, 'body' ) ) === 'none' );
	const f = await center( p, '#field' );
	await p.mouse.move( f.x, f.y, { steps: 4 } );
	await p.waitForTimeout( 300 );
	check( 'text field: the system cursor (caret) comes back, the custom one steps aside', ( await systemCursor( p, '#field' ) ) === 'auto' && ! ( await cursorState( p ) ).shown );
	check( 'no errors (cursor)', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}
{
	const p = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await p.goto( page( 'plain', { cursor: 'ring', cursorSize: 32 } ) );
	await p.waitForTimeout( 300 );
	const c = await center( p, '#link' );
	await p.mouse.move( c.x - 50, c.y );
	await p.mouse.move( c.x, c.y, { steps: 5 } );
	await p.waitForTimeout( 700 );
	const s = await cursorState( p );
	check( 'default: over a link the cursor keeps its size and place', s.ring.w === 32 && Math.abs( s.ring.x - c.x ) <= 3, JSON.stringify( s ) );
	check( 'default: the system cursor stays (not replaced)', ( await systemCursor( p, 'body' ) ) !== 'none' );
	await p.close();
}
// 桜の花・花びら: drawn shapes on the pointer, also over links.
for ( const shape of [ 'sakura', 'petal' ] ) {
	const p = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	await p.goto( page( shape, { cursor: shape, cursorSize: 40, cursorHover: 'fill', hideSystem: true } ) );
	await p.waitForTimeout( 300 );
	const c = await center( p, '#btn' );
	await p.mouse.move( c.x - 80, c.y );
	await p.mouse.move( c.x, c.y, { steps: 5 } );
	await p.waitForTimeout( 600 );
	const s = await p.evaluate( () => {
		const e = document.querySelector( '.neco-cursor__shape' );
		const r = e.getBoundingClientRect();
		const cs = getComputedStyle( e );
		return { x: Math.round( r.left + r.width / 2 ), y: Math.round( r.top + r.height / 2 ), mask: cs.maskImage || cs.webkitMaskImage, rotate: cs.rotate, ring: !! document.querySelector( '.neco-cursor__ring' ) };
	} );
	check( `${ shape }: the shape sits on the pointer`, Math.abs( s.x - c.x ) <= 2 && Math.abs( s.y - c.y ) <= 2 && ! s.ring, JSON.stringify( { c, s } ) );
	check( `${ shape }: drawn with its mask, turns over a link`, s.mask.startsWith( 'url("data:image/svg+xml' ) && s.rotate === '72deg', JSON.stringify( s ) );
	await p.close();
}
// Loading screens adapted from Skills: each draws something that moves.
for ( const loader of [ 'bounce', 'orbit', 'stroke', 'skeleton', 'spring' ] ) {
	const p = await browser.newPage( { viewport: { width: 1000, height: 600 } } );
	// Kept on screen for the check: the limit is long and the page never says "loaded" early.
	const url = page( 'loader-' + loader, { loader, loaderOnce: false, loaderMax: 5000 } );
	await p.route( '**/*', ( r ) => r.continue() );
	await p.goto( url, { waitUntil: 'commit' } );
	const s = await p.evaluate( () => {
		const l = document.querySelector( '.neco-loader' );
		if ( ! l ) {
			return null;
		}
		// Show a copy, whatever the timing of the real one.
		const copy = l.cloneNode( true );
		copy.classList.remove( 'is-done' );
		copy.style.display = 'grid';
		copy.style.opacity = '1';
		copy.style.visibility = 'visible';
		document.body.appendChild( copy );
		const inner = copy.firstElementChild;
		const parts = [ inner, ...inner.querySelectorAll( '*' ) ];
		const r = inner.getBoundingClientRect();
		return { w: Math.round( r.width ), h: Math.round( r.height ), anims: parts.map( ( e ) => getComputedStyle( e ).animationName ).filter( ( n ) => n && n !== 'none' ) };
	} );
	check( `loader ${ loader }: drawn and animated`, s && s.w > 20 && s.h > 10 && s.anims.length > 0, JSON.stringify( s ) );
	await p.close();
}
await browser.close();
