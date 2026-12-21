// ヘッダースタジオ「PCのドロワーメニュー」: on PC the menu button opens the menu panel as a side
// drawer (left, 420px) with search, phone, contact and note; 「メニューをボタンにまとめる」 hides
// the PC menu; Esc / outside click close it and focus returns; resizing does not close it;
// 「ボタンを追加」 keeps the PC menu and adds the button; phones keep the phone menu.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-hs-drawer-' ) );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/header-studio.php' ), dir ], { encoding: 'utf8' } );
check( 'pages build (PHP checks pass)', php.status === 0, php.stdout.slice( -400 ) + php.stderr );
const runtime = readFileSync( path.join( root, 'plugin/build/header-studio-runtime.js' ), 'utf8' );
for ( const name of [ 'drawer', 'drawer-button', 'default' ] ) {
	const file = path.join( dir, name + '.html' );
	writeFileSync( file, readFileSync( file, 'utf8' ).replace( '</body>', `<script type="module">${ runtime }</script></body>` ) );
}
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const open = async ( name, width = 1280, height = 800 ) => {
	const p = await browser.newPage( { viewport: { width, height } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( 'file://' + path.join( dir, name + '.html' ) );
	await p.waitForTimeout( 300 );
	return { p, errors };
};
const look = ( p ) => p.evaluate( () => {
	const hs = document.querySelector( '.neco-hs' );
	const shown = ( el ) => !! el && getComputedStyle( el ).display !== 'none' && el.getBoundingClientRect().width > 0;
	const inner = document.querySelector( '.neco-hs__panel-inner' );
	const r = inner.getBoundingClientRect();
	return {
		nav: shown( hs.querySelector( '.neco-hs__nav' ) ),
		tools: shown( hs.querySelector( '.neco-hs__tools' ) ),
		toggle: shown( hs.querySelector( '.neco-hs__toggle' ) ),
		open: hs.classList.contains( 'is-panel-open' ),
		hidden: document.getElementById( 'neco-hs-panel' ).hidden,
		left: Math.round( r.left ),
		width: Math.round( r.width ),
		focusIn: document.getElementById( 'neco-hs-panel' ).contains( document.activeElement ),
		focusToggle: document.activeElement === hs.querySelector( '.neco-hs__toggle' ),
	};
} );

// ---------- replace: left drawer ----------
{
	const { p, errors } = await open( 'drawer' );
	let s = await look( p );
	check( 'replace: PC menu and tools hidden, button shown', ! s.nav && ! s.tools && s.toggle, JSON.stringify( s ) );
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 700 );
	s = await look( p );
	check( 'button opens the drawer from the left, 420px wide', s.open && ! s.hidden && s.left === 0 && s.width === 420, JSON.stringify( s ) );
	check( 'focus moves into the drawer', s.focusIn );
	const extra = await p.evaluate( () => ( {
		search: !! document.querySelector( '#neco-hs-panel .neco-hs__psearch' ),
		tel: document.querySelector( '#neco-hs-panel .neco-hs__tel' )?.textContent || '',
		contact: document.querySelector( '#neco-hs-panel .neco-hs__contact' )?.getAttribute( 'href' ) || '',
		note: document.querySelector( '#neco-hs-panel .neco-hs__note' )?.innerHTML || '',
		items: document.querySelectorAll( '#neco-hs-panel .neco-hs__pmenu > li' ).length,
	} ) );
	check( 'drawer has the menu, search, phone, contact and note', extra.items > 0 && extra.search && /お電話でのお問い合わせ.*03-1234-5678/.test( extra.tel ) && extra.contact === '/contact/' && /<br>/.test( extra.note ), JSON.stringify( extra ) );
	await p.setViewportSize( { width: 1400, height: 800 } );
	await p.waitForTimeout( 400 );
	check( 'resizing on PC keeps it open', ( await look( p ) ).open );
	await p.keyboard.press( 'Escape' );
	await p.waitForTimeout( 700 );
	s = await look( p );
	check( 'Esc closes it and focus returns to the button', ! s.open && s.focusToggle, JSON.stringify( s ) );
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 700 );
	await p.mouse.click( 1000, 500 );
	await p.waitForTimeout( 700 );
	check( 'click outside the drawer closes it', ! ( await look( p ) ).open );
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 700 );
	await p.screenshot( { path: path.join( dir, 'drawer.png' ) } );
	console.log( 'screenshot:', path.join( dir, 'drawer.png' ) );
	check( 'no page errors', errors.length === 0, errors.join( '\n' ) );
	await p.close();
}
// ---------- button: menu stays ----------
{
	const { p } = await open( 'drawer-button' );
	let s = await look( p );
	check( 'button mode: PC menu stays and the button is added', s.nav && s.toggle, JSON.stringify( s ) );
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 700 );
	s = await look( p );
	check( 'button mode: drawer opens from the right (400px)', s.open && s.width === 400 && s.left === 1280 - 400, JSON.stringify( s ) );
	await p.close();
}
// ---------- phones unchanged ----------
{
	const { p } = await open( 'drawer', 390, 800 );
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 700 );
	const s = await look( p );
	check( 'phone: the phone menu opens with its own width (not the PC drawer width)', s.open && s.width !== 420, JSON.stringify( s ) );
	await p.close();
}
// ---------- off: PC as before ----------
{
	const { p } = await open( 'default' );
	const s = await look( p );
	check( 'drawer off: PC shows the menu without the button', s.nav && ! s.toggle, JSON.stringify( s ) );
	await p.close();
}
await browser.close();
