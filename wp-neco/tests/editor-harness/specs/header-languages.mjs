// ヘッダーの言語切り替え: the dropdown in the header bar (mouse and keyboard, closes with a
// click outside and Escape), the plain list style, and on phones the compact language button
// beside the menu button plus the language list in the phone menu.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-hl-' ) );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/header-studio.php' ), dir ], { encoding: 'utf8' } );
check( 'pages build', php.status === 0, php.stdout + php.stderr );
const runtime = readFileSync( path.join( root, 'plugin/build/header-studio-runtime.js' ), 'utf8' );
for ( const name of [ 'langs', 'langs-code', 'langs-dark' ] ) {
	const file = path.join( dir, name + '.html' );
	// langs-dark: a dark sub menu background left with the default dark text, and a theme rule
	// that colours links in the header (the reported case: the language names were invisible).
	const extra = name === 'langs-dark' ? '<style>.neco-hs a, header a { color: #1c1c1c; }</style>' : '';
	writeFileSync( file, readFileSync( file, 'utf8' ).replace( '</head>', `${ extra }</head>` ).replace( '</body>', `<script type="module">${ runtime }</script></body>` ) );
}
const contrast = ( p, sel ) =>
	p.evaluate( ( sel ) => {
		const lum = ( c ) => {
			const [ r, g, b ] = c.match( /\d+(\.\d+)?/g ).slice( 0, 3 ).map( Number ).map( ( v ) => {
				v /= 255;
				return v <= 0.03928 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4;
			} );
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const link = document.querySelector( sel + ' a' );
		const list = document.querySelector( sel );
		const a = lum( getComputedStyle( link ).color );
		const b = lum( getComputedStyle( list ).backgroundColor );
		return ( Math.max( a, b ) + 0.05 ) / ( Math.min( a, b ) + 0.05 );
	}, sel );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const open = async ( name, width ) => {
	const p = await browser.newPage( { viewport: { width, height: 800 } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( 'file://' + path.join( dir, name + '.html' ) );
	await p.waitForTimeout( 300 );
	return { p, errors };
};

{
	const { p, errors } = await open( 'langs', 1280 );
	const summary = p.locator( '.neco-hs__tools .neco-hs__lang summary' );
	check( 'PC: the language button shows the current language', ( await summary.isVisible() ) && ( await summary.textContent() ).includes( '日本語' ) );
	const list = p.locator( '.neco-hs__tools .neco-hs__lang-list' );
	check( 'PC: closed at first', ! ( await list.isVisible() ) );
	await summary.click();
	check( 'PC: a click opens the list of languages', ( await list.isVisible() ) && ( await list.locator( 'a' ).count() ) === 3 );
	const links = await list.locator( 'a' ).evaluateAll( ( a ) => a.map( ( x ) => [ x.textContent.trim(), x.getAttribute( 'href' ), x.getAttribute( 'hreflang' ) ] ) );
	check( 'PC: each language links to its page (untranslated → its home)', JSON.stringify( links ) === JSON.stringify( [ [ '日本語', '/ja/page/', 'ja' ], [ 'English', '/en/page/', 'en-US' ], [ '中文', '/zh/', 'zh-CN' ] ] ), JSON.stringify( links ) );
	const box = await list.boundingBox();
	check( 'PC: the list stays inside the window', box && box.x >= 0 && box.x + box.width <= 1280, JSON.stringify( box ) );
	await p.mouse.click( 300, 600 );
	await p.waitForTimeout( 100 );
	check( 'PC: a click outside closes it', ! ( await list.isVisible() ) );
	await summary.focus();
	await p.keyboard.press( 'Enter' );
	await p.waitForTimeout( 100 );
	check( 'PC: Enter opens it from the keyboard', await list.isVisible() );
	await p.keyboard.press( 'Escape' );
	await p.waitForTimeout( 100 );
	check( 'PC: Escape closes it and focus goes back to the button', ! ( await list.isVisible() ) && ( await p.evaluate( () => document.activeElement?.tagName ) ) === 'SUMMARY' );
	check( 'PC: the phone button is hidden', ! ( await p.locator( '.neco-hs__lang-sp' ).isVisible() ) );
	check( 'PC: the language names are readable on the list (4.5:1 or more)', ( await contrast( p, '.neco-hs__tools .neco-hs__lang-list' ) ) >= 4.5 );
	check( 'PC: no errors', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}
{
	const { p } = await open( 'langs-dark', 1280 );
	await p.locator( '.neco-hs__tools .neco-hs__lang summary' ).click();
	const ratio = await contrast( p, '.neco-hs__tools .neco-hs__lang-list' );
	const colors = await p.evaluate( () => {
		const list = document.querySelector( '.neco-hs__tools .neco-hs__lang-list' );
		return [ getComputedStyle( list ).backgroundColor, getComputedStyle( list.querySelector( 'a' ) ).color ];
	} );
	check( 'dark list background + dark default text + a theme link colour: names still readable', ratio >= 4.5, `${ ratio.toFixed( 2 ) } ${ JSON.stringify( colors ) }` );
	await p.close();
}
{
	const { p } = await open( 'langs-code', 1280 );
	const items = await p.locator( '.neco-hs__tools .neco-hs__langs a' ).allTextContents();
	check( 'list style: JA / EN / ZH side by side', JSON.stringify( items ) === '["JA","EN","ZH"]', JSON.stringify( items ) );
	const current = await p.locator( '.neco-hs__langs a[aria-current]' ).evaluate( ( a ) => getComputedStyle( a ).fontWeight );
	check( 'list style: the current language is bold', Number( current ) >= 700, current );
	await p.close();
}
{
	const { p, errors } = await open( 'langs', 390 );
	const sp = p.locator( '.neco-hs__lang-sp' );
	check( 'phone: a compact language button beside the menu button', ( await sp.isVisible() ) && ( await sp.textContent() ).includes( 'JA' ) );
	const spBox = await sp.boundingBox();
	const toggle = await p.locator( '.neco-hs__toggle' ).boundingBox();
	check( 'phone: it sits left of the menu button, on the same line', spBox && toggle && spBox.x + spBox.width <= toggle.x + 1 && Math.abs( ( spBox.y + spBox.height / 2 ) - ( toggle.y + toggle.height / 2 ) ) < 12, JSON.stringify( { spBox, toggle } ) );
	await sp.locator( 'summary' ).click();
	const list = sp.locator( '.neco-hs__lang-list' );
	const box = await list.boundingBox();
	check( 'phone: the list opens inside the screen', ( await list.isVisible() ) && box.x >= 0 && box.x + box.width <= 390, JSON.stringify( box ) );
	await p.keyboard.press( 'Escape' );
	await p.locator( '.neco-hs__toggle' ).click();
	await p.waitForTimeout( 500 );
	const names = await p.locator( '.neco-hs__panel .neco-hs__plangs a' ).allTextContents();
	check( 'phone menu: the languages are listed by name', JSON.stringify( names ) === '["日本語","English","中文"]', JSON.stringify( names ) );
	check( 'phone: no sideways scroll', await p.evaluate( () => document.documentElement.scrollWidth <= window.innerWidth ) );
	check( 'phone: no errors', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}
await browser.close();
