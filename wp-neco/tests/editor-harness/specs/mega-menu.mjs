// メガメニュー on the public page (Interactivity API): the button opens and closes the panel
// (click menus and hover menus), Escape and a click outside close it, and the panel is closed
// at first. Saved markup comes from the editor itself.
import { open, check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const root = path.resolve( here, '../../..' );

const { browser: eb, page: ep } = await open( [] );
const markup = await ep.evaluate( () => {
	const h = window.harness;
	const menu = ( label, trigger, panelId ) => h.createBlock( 'neco/mega-menu', { label, trigger, panelId }, [ h.createBlock( 'core/paragraph', { content: label + 'のパネル' } ) ] );
	return h.serialize( [ menu( 'サービス', 'click', 'neco-mega-a' ), menu( '会社案内', 'hover', 'neco-mega-b' ) ] ).replace( /<!--[\s\S]*?-->/g, '' );
} );
// Button look: defaults add nothing to the saved markup (blocks saved before stay valid);
// choices add their classes; the saved markup parses back as valid.
const looks = await ep.evaluate( () => {
	const h = window.harness;
	const plain = h.serialize( [ h.createBlock( 'neco/mega-menu', { label: 'A', trigger: 'click', panelId: 'p1' }, [] ) ] );
	const styled = h.serialize( [ h.createBlock( 'neco/mega-menu', { label: 'B', trigger: 'click', panelId: 'neco-mega-c', buttonStyle: 'pill', buttonIcon: 'plus', buttonSize: 'l' }, [] ) ] );
	const back = h.parse( styled )[ 0 ];
	return { plain, styled, valid: back.isValid, attrs: back.attributes };
} );
check( 'defaults: the saved markup is as before (no new classes)', /class="wp-block-neco-mega-menu is-width-full is-trigger-click"/.test( looks.plain ) && ! /is-btn-|is-icon-|is-size-/.test( looks.plain ), looks.plain );
check( 'button look: classes saved and the block is valid', /is-btn-pill is-icon-plus is-size-l/.test( looks.styled ) && looks.valid && looks.attrs.buttonStyle === 'pill', looks.styled );
const styledMarkup = looks.styled.replace( /<!--[\s\S]*?-->/g, '' );
await eb.close();
const dir = mkdtempSync( path.join( tmpdir(), 'neco-mega-' ) );
const file = path.join( dir, 'mega.html' );
writeFileSync(
	file,
	`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}header{display:flex;gap:24px;padding:12px 24px;position:relative;background:#eee}${ readFileSync( path.join( root, 'plugin/build/blocks/mega-menu/style-index.css' ), 'utf8' ) }</style></head><body><header class="neco-header">${ markup }${ styledMarkup }</header><main style="height:800px;padding:24px"><p id="outside">本文</p></main><script src="file://${ path.join( here, '..', 'dist', 'front-mega.js' ) }"></script></body></html>`
);
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const page = await browser.newPage( { viewport: { width: 1280, height: 800 } } );
const errors = [];
page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
await page.goto( 'file://' + file );
await page.waitForTimeout( 500 );
const shown = ( id ) => page.evaluate( ( id ) => getComputedStyle( document.getElementById( id ) ).display !== 'none', id );
const expanded = ( i ) => page.evaluate( ( i ) => document.querySelectorAll( '.neco-mega__toggle' )[ i ].getAttribute( 'aria-expanded' ), i );
check( 'closed at first', ! ( await shown( 'neco-mega-a' ) ) && ! ( await shown( 'neco-mega-b' ) ) );

// Click menu: open, then close with the same button (focus stays on the button).
const a = page.locator( '.neco-mega__toggle' ).nth( 0 );
await a.click();
await page.waitForTimeout( 150 );
check( 'click menu: the button opens the panel', ( await shown( 'neco-mega-a' ) ) && ( await expanded( 0 ) ) === 'true' );
await a.click();
await page.waitForTimeout( 150 );
check( 'click menu: the same button closes it (pointer and focus still on the button)', ! ( await shown( 'neco-mega-a' ) ) && ( await expanded( 0 ) ) === 'false', JSON.stringify( { shown: await shown( 'neco-mega-a' ), cls: await page.evaluate( () => document.querySelector( '.wp-block-neco-mega-menu' ).className ) } ) );
await a.click();
await page.waitForTimeout( 150 );
await page.keyboard.press( 'Escape' );
await page.waitForTimeout( 150 );
check( 'Escape closes it', ! ( await shown( 'neco-mega-a' ) ) );
await a.click();
await page.waitForTimeout( 150 );
await page.mouse.click( 640, 700 );
await page.waitForTimeout( 150 );
check( 'a click outside closes it', ! ( await shown( 'neco-mega-a' ) ) );

// Hover menu: opens on hover, closes when the pointer leaves; the button still toggles.
const b = page.locator( '.neco-mega__toggle' ).nth( 1 );
await b.hover();
await page.waitForTimeout( 150 );
check( 'hover menu: opens on hover', await shown( 'neco-mega-b' ) );
await page.mouse.move( 640, 600 );
await page.waitForTimeout( 400 );
check( 'hover menu: closes when the pointer leaves', ! ( await shown( 'neco-mega-b' ) ) );
await b.hover();
await page.waitForTimeout( 400 );
await b.click();
await page.waitForTimeout( 150 );
check( 'hover menu: a click while open closes it', ! ( await shown( 'neco-mega-b' ) ), String( await shown( 'neco-mega-b' ) ) );
await b.click();
await page.waitForTimeout( 150 );
check( 'hover menu: a click opens it again', await shown( 'neco-mega-b' ) );
// The styled button: a round filled button, larger, with a plus that turns into × when open.
const look = () => page.evaluate( () => {
	const t = document.querySelectorAll( '.neco-mega__toggle' )[ 2 ];
	const cs = getComputedStyle( t );
	const caret = getComputedStyle( t.querySelector( '.neco-mega__caret' ) );
	return { radius: parseFloat( cs.borderTopLeftRadius ), bg: cs.backgroundColor, size: parseFloat( cs.fontSize ), rotate: caret.rotate, plain: parseFloat( getComputedStyle( document.querySelectorAll( '.neco-mega__toggle' )[ 0 ] ).fontSize ) };
} );
let l = await look();
check( 'styled: round, filled and larger', l.radius > 100 && l.bg !== 'rgba(0, 0, 0, 0)' && l.size > l.plain, JSON.stringify( l ) );
await page.locator( '.neco-mega__toggle' ).nth( 2 ).click();
await page.waitForTimeout( 350 );
l = await look();
check( 'styled: the plus turns (×) while open, and the panel opens', l.rotate === '45deg' && ( await shown( 'neco-mega-c' ) ), JSON.stringify( l ) );
check( 'no errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
