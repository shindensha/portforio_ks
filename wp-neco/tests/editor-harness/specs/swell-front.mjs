// The third set on the public page: タブ (click, arrow keys, opening from the address and from
// find in page), ふきだし (sides, tail, colors, picture or first letter), the PR notice, the short
// 目次 with 「すべて表示」, the file link card, the left sidebar (and its order on phones), the
// published / updated date icons and the view counter (once per tab, not for crawlers or
// logged-in users).
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-swell-' ) );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/swell-front.php' ), dir ], { encoding: 'utf8' } );
check( 'page builds (PHP checks pass)', php.status === 0, php.stdout.slice( -400 ) + php.stderr );
const file = path.join( dir, 'swell-front.html' );
const view = readFileSync( path.join( root, 'plugin/build/blocks/tabs/view.js' ), 'utf8' );
writeFileSync( file, readFileSync( file, 'utf8' ).replace( '</body>', `<script type="module">${ view }</script></body>` ) );
const loggedIn = path.join( dir, 'logged-in.html' );
writeFileSync( loggedIn, readFileSync( file, 'utf8' ).replace( '<body class="single">', '<body class="single logged-in">' ) );

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const open = async ( width, { url = 'file://' + file, userAgent = UA } = {} ) => {
	const context = await browser.newContext( { viewport: { width, height: 900 }, userAgent } );
	const beacons = [];
	await context.route( 'https://example.jp/wp-json/neco/v1/views', ( route ) => {
		beacons.push( route.request().postData() || '' );
		route.fulfill( { status: 204, body: '' } );
	} );
	const p = await context.newPage();
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( url );
	await p.waitForTimeout( 300 );
	return { p, errors, context, beacons };
};
const visible = ( p ) => p.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-tabs' )[ 0 ].querySelectorAll( '.neco-tabs__panel' ) ].map( ( x ) => ! x.hidden && x.getBoundingClientRect().height > 0 ) );

{
	const { p, errors, context, beacons } = await open( 1100 );
	/* ---- tabs ---- */
	check( 'tabs: first panel shown, others hidden', JSON.stringify( await visible( p ) ) === '[true,false,false]', JSON.stringify( await visible( p ) ) );
	const tabs = p.locator( '.wp-block-neco-tabs' ).first().getByRole( 'tab' );
	await tabs.nth( 1 ).click();
	check( 'tabs: click shows the second panel', JSON.stringify( await visible( p ) ) === '[false,true,false]' && ( await tabs.nth( 1 ).getAttribute( 'aria-selected' ) ) === 'true' && ( await tabs.nth( 0 ).getAttribute( 'tabindex' ) ) === '-1' );
	await p.keyboard.press( 'ArrowRight' );
	check( 'tabs: → moves to the next tab and focuses it', JSON.stringify( await visible( p ) ) === '[false,false,true]' && await tabs.nth( 2 ).evaluate( ( el ) => el === document.activeElement ) );
	await p.keyboard.press( 'ArrowRight' );
	check( 'tabs: → on the last goes round to the first', JSON.stringify( await visible( p ) ) === '[true,false,false]' );
	await p.keyboard.press( 'End' );
	check( 'tabs: End', JSON.stringify( await visible( p ) ) === '[false,false,true]' );
	await p.keyboard.press( 'Home' );
	check( 'tabs: Home', JSON.stringify( await visible( p ) ) === '[true,false,false]' );
	const look = await p.evaluate( () => {
		const sel = document.querySelector( '.wp-block-neco-tabs [aria-selected="true"]' );
		const pill = document.querySelectorAll( '.wp-block-neco-tabs' )[ 1 ];
		const pillTabs = [ ...pill.querySelectorAll( '[role="tab"]' ) ].map( ( t ) => Math.round( t.getBoundingClientRect().width ) );
		return { line: getComputedStyle( sel ).borderBottomWidth, pillBg: getComputedStyle( pill.querySelector( '[aria-selected="true"]' ) ).backgroundColor, pillTabs, pillW: Math.round( pill.querySelector( '.neco-tabs__list' ).getBoundingClientRect().width ) };
	} );
	check( 'tabs: underline under the chosen tab; pills share the width', look.line === '3px' && look.pillBg === 'rgb(15, 107, 92)' && Math.abs( look.pillTabs[ 0 ] - look.pillTabs[ 1 ] ) <= 1 && look.pillTabs[ 0 ] * 2 >= look.pillW - 8, JSON.stringify( look ) );
	const found = await p.evaluate( () => new Promise( ( resolve ) => {
		const panel = document.querySelectorAll( '.wp-block-neco-tabs .neco-tabs__panel' )[ 2 ];
		panel.dispatchEvent( new Event( 'beforematch' ) );
		setTimeout( () => resolve( ! panel.hidden ), 50 );
	} ) );
	check( 'tabs: a find-in-page match opens its tab', found && JSON.stringify( await visible( p ) ) === '[false,false,true]' );

	/* ---- balloons ---- */
	const balloons = await p.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-balloon' ) ].map( ( b ) => {
		const icon = b.querySelector( '.neco-balloon__icon' ).getBoundingClientRect();
		const bubble = b.querySelector( '.neco-balloon__bubble' );
		const br = bubble.getBoundingClientRect();
		const tail = getComputedStyle( bubble, '::before' );
		const img = b.querySelector( 'img' );
		return {
			iconLeft: icon.left < br.left,
			iconW: Math.round( icon.width ),
			bg: getComputedStyle( bubble ).backgroundColor,
			border: getComputedStyle( bubble ).borderTopColor,
			tail: tail.content !== 'none' ? Math.round( parseFloat( tail.width ) ) : 0,
			tailLeft: tail.left,
			radius: getComputedStyle( b.querySelector( '.neco-balloon__icon' ) ).borderRadius,
			img: img ? img.naturalWidth > 0 : null,
			initial: b.querySelector( '.neco-balloon__initial' )?.textContent || '',
			name: b.querySelector( '.neco-balloon__name' )?.textContent || '',
		};
	} ) );
	const [ neko, inu, gone, right ] = balloons;
	check( 'balloon: icon on the left with picture and name, tail', neko.iconLeft && neko.img === true && neko.name === 'ねこ先生' && neko.tail === 12 && neko.radius === '50%' && neko.iconW === 64, JSON.stringify( neko ) );
	check( 'balloon: right side, square icon with first letter', ! inu.iconLeft && inu.initial === 'い' && inu.radius === '8px', JSON.stringify( inu ) );
	check( 'balloon: thinking bubble (round dots), white with a border', ! gone.iconLeft && gone.tail === 10 && gone.border !== 'rgba(0, 0, 0, 0)' && gone.name === '<消えた人>', JSON.stringify( gone ) );
	check( 'balloon: colors differ (yellow, blue, green)', new Set( [ neko.bg, inu.bg, right.bg ] ).size === 3 && ! right.iconLeft, JSON.stringify( balloons.map( ( b ) => b.bg ) ) );

	/* ---- PR, table of contents, file card, dates, sidebar ---- */
	const pr = await p.evaluate( () => {
		const box = document.querySelector( '.neco-pr' );
		const label = box.querySelector( '.neco-pr__label' );
		return { first: box === document.querySelector( 'main' ).children[ 1 ], border: getComputedStyle( box ).borderTopStyle, labelBg: getComputedStyle( label ).backgroundColor, labelColor: getComputedStyle( label ).color, text: box.textContent };
	} );
	check( 'PR notice: box with a dark label', pr.border === 'solid' && pr.labelBg === 'rgb(30, 30, 30)' && pr.labelColor === 'rgb(255, 255, 255)' && pr.text.startsWith( 'PR当ページのリンクには広告が含まれています' ), JSON.stringify( pr ) );
	const tocShown = () => p.evaluate( () => [ ...document.querySelectorAll( '.neco-toc__list > li' ) ].filter( ( li ) => li.getBoundingClientRect().height > 0 ).length );
	check( 'toc: 3 of 6 top items at first', ( await tocShown() ) === 3 );
	const more = p.getByRole( 'button', { name: 'すべて表示（全 6 項目）' } );
	check( 'toc: the button says how many', ( await more.count() ) === 1 );
	await more.click();
	await p.waitForTimeout( 100 );
	const after = { shown: await tocShown(), hidden: await p.evaluate( () => document.querySelector( '.neco-toc__more' ).hidden ), focus: await p.evaluate( () => document.activeElement?.textContent ) };
	check( 'toc: all shown, button gone, focus on the 4th item', after.shown === 6 && after.hidden && after.focus === '爪とぎ', JSON.stringify( after ) );
	const file = await p.evaluate( () => {
		const badge = document.querySelector( '.neco-embed__file' );
		return { text: badge.textContent, border: getComputedStyle( badge ).borderTopStyle, w: badge.getBoundingClientRect().width };
	} );
	check( 'file card: PDF label', file.text === 'PDF' && file.border === 'solid' && file.w > 20, JSON.stringify( file ) );
	const dates = await p.evaluate( () => [ ...document.querySelectorAll( '.wp-block-post-date' ) ].map( ( d ) => {
		const icon = getComputedStyle( d, '::before' );
		return { w: parseFloat( icon.width ), mask: ( icon.maskImage || icon.webkitMaskImage || '' ).slice( 0, 20 ) };
	} ) );
	check( 'dates: an icon before each date', dates.length === 2 && dates.every( ( d ) => d.w > 10 && d.mask.startsWith( 'url(' ) ) && dates[ 0 ].mask !== '', JSON.stringify( dates ) );
	const cols = await p.evaluate( () => ( { main: document.getElementById( 'main-col' ).getBoundingClientRect().left, side: document.getElementById( 'side-col' ).getBoundingClientRect().left } ) );
	check( 'sidebar left: the sidebar is on the left on PC', cols.side < cols.main, JSON.stringify( cols ) );

	/* ---- view counter ---- */
	await p.waitForTimeout( 200 );
	check( 'views: one count sent for this post', beacons.length === 1 && beacons[ 0 ].includes( 'id=42' ), JSON.stringify( beacons ) );
	await p.reload();
	await p.waitForTimeout( 400 );
	check( 'views: reloading in the same tab does not count again', beacons.length === 1, JSON.stringify( beacons ) );
	await p.screenshot( { path: path.join( dir, 'swell-front-pc.png' ), fullPage: true } );
	check( 'no errors', errors.length === 0, errors.join( '\n' ) );
	await context.close();
}

{
	const { p, errors, context } = await open( 390, { url: 'file://' + file + '#deep-link' } );
	check( 'tabs: opened from the address (#id inside the 2nd tab)', JSON.stringify( await visible( p ) ) === '[false,true,false]' );
	const cols = await p.evaluate( () => ( { main: document.getElementById( 'main-col' ).getBoundingClientRect().top, side: document.getElementById( 'side-col' ).getBoundingClientRect().top } ) );
	check( 'sidebar left: on phones the content comes first', cols.main < cols.side, JSON.stringify( cols ) );
	const icon = await p.evaluate( () => Math.round( document.querySelector( '.neco-balloon__icon' ).getBoundingClientRect().width ) );
	check( 'balloon: smaller icon on phones', icon === 48, String( icon ) );
	await p.screenshot( { path: path.join( dir, 'swell-front-sp.png' ), fullPage: true } );
	check( 'phone: no errors', errors.length === 0, errors.join( '\n' ) );
	await context.close();
}

{
	const a = await open( 1100, { url: 'file://' + loggedIn } );
	await a.p.waitForTimeout( 300 );
	check( 'views: logged-in users are not counted', a.beacons.length === 0, JSON.stringify( a.beacons ) );
	await a.context.close();
	const b = await open( 1100, { userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' } );
	await b.p.waitForTimeout( 300 );
	check( 'views: crawlers are not counted', b.beacons.length === 0, JSON.stringify( b.beacons ) );
	await b.context.close();
}
console.log( 'screenshots in ' + dir );
await browser.close();
