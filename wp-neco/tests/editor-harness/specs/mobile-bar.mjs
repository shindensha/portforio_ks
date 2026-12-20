// スマホ下部の固定バー: shown at the bottom on phones only, the page and the page-top button keep
// room for it; 検索 opens a search field (Esc closes), 目次 jumps to the table of contents,
// トップへ scrolls up, メニュー opens the studio header's menu.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-mbar-' ) );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/header-studio.php' ), dir ], { encoding: 'utf8' } );
check( 'pages build (PHP checks pass)', php.status === 0, php.stdout.slice( -400 ) + php.stderr );
const runtime = readFileSync( path.join( root, 'plugin/build/header-studio-runtime.js' ), 'utf8' );
const file = path.join( dir, 'mobile-bar.html' );
writeFileSync( file, readFileSync( file, 'utf8' ).replace( '</body>', `<script type="module">${ runtime }</script></body>` ) );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const open = async ( width, height = 800 ) => {
	const p = await browser.newPage( { viewport: { width, height } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( 'file://' + file );
	await p.waitForTimeout( 300 );
	return { p, errors };
};

{
	const { p } = await open( 1280 );
	check( 'PC: bar hidden', await p.evaluate( () => getComputedStyle( document.querySelector( '.neco-mbar' ) ).display === 'none' ) );
	check( 'PC: no extra room at the bottom', await p.evaluate( () => getComputedStyle( document.body ).paddingBottom === '0px' ) );
	await p.close();
}

{
	const { p, errors } = await open( 390, 760 );
	const s = await p.evaluate( () => {
		const bar = document.querySelector( '.neco-mbar' );
		const r = bar.getBoundingClientRect();
		return {
			display: getComputedStyle( bar ).display,
			bottom: Math.round( r.bottom ),
			height: Math.round( document.querySelector( '.neco-mbar__list' ).getBoundingClientRect().height ),
			buttons: [ ...bar.querySelectorAll( '.neco-mbar__item' ) ].filter( ( li ) => ! li.hidden ).map( ( li ) => li.textContent.trim() ),
			padding: getComputedStyle( document.body ).paddingBottom,
			topLift: getComputedStyle( document.querySelector( '.neco-hf__top' ) ).marginBottom,
			current: bar.querySelector( '[aria-current="page"]' )?.textContent.trim() || '',
		};
	} );
	check( 'phone: fixed at the bottom, 60px', s.display === 'block' && s.bottom === 760 && s.height === 60, JSON.stringify( s ) );
	check( 'phone: five buttons with labels', s.buttons.join( ',' ) === 'ホーム,検索,目次,トップへ,メニュー', JSON.stringify( s.buttons ) );
	check( 'phone: page and page-top button keep room', s.padding === '60px' && s.topLift === '60px', JSON.stringify( s ) );

	await p.click( '[data-mbar="search"]' );
	await p.waitForTimeout( 150 );
	const search = await p.evaluate( () => {
		const form = document.querySelector( '.neco-mbar__search' );
		const r = form.getBoundingClientRect();
		const bar = document.querySelector( '.neco-mbar__list' ).getBoundingClientRect();
		return { open: ! form.hidden, above: Math.round( r.bottom ) === Math.round( bar.top ), focus: document.activeElement?.name === 's', expanded: document.querySelector( '[data-mbar="search"]' ).getAttribute( 'aria-expanded' ) };
	} );
	check( 'search: field opens above the bar with focus', search.open && search.above && search.focus && search.expanded === 'true', JSON.stringify( search ) );
	await p.screenshot( { path: path.join( dir, 'mobile-bar-search.png' ) } );
	await p.keyboard.press( 'Escape' );
	await p.waitForTimeout( 100 );
	check( 'search: Esc closes, focus back on the button', await p.evaluate( () => document.querySelector( '.neco-mbar__search' ).hidden && document.activeElement?.dataset.mbar === 'search' ) );

	await p.click( '[data-mbar="toc"]' );
	await p.waitForTimeout( 900 );
	const toc = await p.evaluate( () => Math.round( document.querySelector( '.wp-block-neco-toc' ).getBoundingClientRect().top ) );
	check( 'toc: jumps to the table of contents', Math.abs( toc ) < 4 && ( await p.evaluate( () => window.scrollY ) ) > 300, String( toc ) );
	await p.click( '[data-mbar="top"]' );
	await p.waitForTimeout( 900 );
	check( 'top: back to the top', ( await p.evaluate( () => window.scrollY ) ) === 0 );

	await p.click( '[data-mbar="menu"]' );
	await p.waitForTimeout( 700 );
	const menu = await p.evaluate( () => ( {
		open: document.querySelector( '.neco-hs' ).classList.contains( 'is-panel-open' ),
		expanded: document.querySelector( '[data-mbar="menu"]' ).getAttribute( 'aria-expanded' ),
		barHidden: getComputedStyle( document.querySelector( '.neco-mbar' ) ).visibility === 'hidden',
	} ) );
	check( 'menu: opens the header menu, bar steps aside', menu.open && menu.expanded === 'true' && menu.barHidden, JSON.stringify( menu ) );
	await p.screenshot( { path: path.join( dir, 'mobile-bar-menu.png' ) } );
	await p.keyboard.press( 'Escape' );
	await p.waitForTimeout( 700 );
	check( 'menu: closing brings the bar back', await p.evaluate( () => document.querySelector( '[data-mbar="menu"]' ).getAttribute( 'aria-expanded' ) === 'false' && getComputedStyle( document.querySelector( '.neco-mbar' ) ).visibility === 'visible' ) );
	await p.screenshot( { path: path.join( dir, 'mobile-bar.png' ) } );
	check( 'no page errors', errors.length === 0, errors.join( '\n' ) );
	await p.close();
}

{
	// Without a table of contents the 目次 button is left out and the others fill the bar.
	writeFileSync( file, readFileSync( file, 'utf8' ).replace( /<nav class="wp-block-neco-toc"[\s\S]*?<\/nav>/, '' ) );
	const { p } = await open( 390 );
	const s = await p.evaluate( () => ( {
		toc: document.querySelector( '.neco-mbar__item.is-toc' ).hidden,
		n: getComputedStyle( document.querySelector( '.neco-mbar__list' ) ).gridTemplateColumns.split( ' ' ).length,
	} ) );
	check( 'no table of contents: 目次 hidden, four columns', s.toc && s.n === 4, JSON.stringify( s ) );
	await p.close();
}
console.log( 'screenshots: ' + dir );
await browser.close();
