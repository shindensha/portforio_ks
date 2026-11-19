// ホットスポット on the public page: the editor's saved markup (with data-index on the
// markers) and the older markup (without it) both get one button per marker from the
// server render (Interactive::hotspot), and the buttons open the explanations from the
// keyboard (Enter), one at a time; Escape closes and returns focus.
import { open, check, IMAGE } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const root = path.resolve( here, '../../..' );

const { browser: eb, page: ep } = await open( [] );
const saved = await ep.evaluate( ( image ) => {
	const h = window.harness;
	return h
		.serialize( [
			h.createBlock( 'neco/hotspot', {
				mediaUrl: image,
				spots: [
					{ x: 20, y: 30, title: 'First', text: 'First explanation' },
					{ x: 70, y: 60, title: 'Second', text: 'Second explanation' },
				],
			} ),
		] )
		.replace( /<!--[\s\S]*?-->/g, '' );
}, IMAGE );
await eb.close();
check( 'saved markers carry data-index (current format)', ( saved.match( /data-index="/g ) || [] ).length === 2, saved );
const old = saved.replace( / data-index="\d+"/g, '' );

const dir = mkdtempSync( path.join( tmpdir(), 'neco-hotspot-' ) );
const render = ( html, name ) => {
	const input = path.join( dir, `${ name }-in.html` );
	const output = path.join( dir, `${ name }-out.html` );
	writeFileSync( input, html );
	const r = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/hotspot.php' ), '--render', input, output ] );
	if ( r.status !== 0 ) {
		throw new Error( String( r.stderr ) );
	}
	return readFileSync( output, 'utf8' );
};
const css = readFileSync( path.join( root, 'plugin/build/blocks/hotspot/style-index.css' ), 'utf8' );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
for ( const [ label, markup ] of [ [ 'current markup', saved ], [ 'older markup', old ] ] ) {
	const file = path.join( dir, `${ label.replace( ' ', '-' ) }.html` );
	writeFileSync(
		file,
		`<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}main{max-width:800px;margin:24px auto}${ css }</style></head><body><main><a href="#" id="before">before</a>${ render( markup, label.replace( ' ', '-' ) ) }</main><script src="file://${ path.join( here, '..', 'dist', 'front-hotspot.js' ) }"></script></body></html>`
	);
	const page = await browser.newPage( { viewport: { width: 1280, height: 900 } } );
	const errors = [];
	page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await page.goto( 'file://' + file );
	await page.waitForFunction( () => document.querySelector( '.wp-block-neco-hotspot' )?.classList.contains( 'is-neco-ready' ), null, { timeout: 5000 } );
	const buttons = page.locator( '.neco-hotspot__button' );
	check( `${ label }: one visible button per marker`, ( await buttons.count() ) === 2 && ( await buttons.nth( 0 ).isVisible() ) && ( await buttons.nth( 1 ).isVisible() ) );
	const visible = ( text ) => page.getByText( text, { exact: true } ).isVisible();
	check( `${ label }: explanations closed at first`, ! ( await visible( 'First explanation' ) ) && ! ( await visible( 'Second explanation' ) ) );
	await page.locator( '#before' ).focus();
	await page.keyboard.press( 'Tab' );
	check( `${ label }: Tab reaches the first marker button`, await page.evaluate( () => document.activeElement?.classList.contains( 'neco-hotspot__button' ) ) );
	await page.keyboard.press( 'Enter' );
	await page.waitForTimeout( 100 );
	check( `${ label }: Enter opens its explanation`, ( await buttons.nth( 0 ).getAttribute( 'aria-expanded' ) ) === 'true' && ( await visible( 'First explanation' ) ) );
	await page.keyboard.press( 'Tab' );
	await page.keyboard.press( 'Tab' );
	const second = await page.evaluate( () => document.activeElement?.getAttribute( 'aria-label' ) );
	if ( second && second.startsWith( '2.' ) ) {
		await page.keyboard.press( 'Enter' );
	} else {
		await buttons.nth( 1 ).focus();
		await page.keyboard.press( 'Enter' );
	}
	await page.waitForTimeout( 100 );
	check( `${ label }: opening the second closes the first`, ( await visible( 'Second explanation' ) ) && ! ( await visible( 'First explanation' ) ) );
	await page.keyboard.press( 'Escape' );
	await page.waitForTimeout( 100 );
	check( `${ label }: Escape closes and returns focus to the button`, ! ( await visible( 'Second explanation' ) ) && ( await page.evaluate( () => document.activeElement?.getAttribute( 'aria-label' ) ) )?.startsWith( '2.' ) );
	check( `${ label }: no page errors`, errors.length === 0, errors.join( '\n' ) );
	await page.close();
}
// Without JavaScript every explanation stays readable.
const nojs = await browser.newContext( { javaScriptEnabled: false } );
const plain = await nojs.newPage();
await plain.goto( 'file://' + path.join( dir, 'current-markup.html' ) );
check( 'no JavaScript: explanations readable, buttons hidden', ( await plain.getByText( 'First explanation', { exact: true } ).isVisible() ) && ! ( await plain.locator( '.neco-hotspot__button' ).first().isVisible() ) );
await browser.close();
