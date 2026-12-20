// 記事まわり on the public page: share buttons in three looks (colors, outline, round icons), the
// copy button copies the address and says so; 一覧の中の広告 sit between the cards on a full row
// with the PC ad on PC and the phone ad on phones; the NO IMAGE picture loads.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-article-' ) );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/article.php' ), dir ], { encoding: 'utf8' } );
check( 'page builds (PHP checks pass)', php.status === 0, php.stdout.slice( -400 ) + php.stderr );
const file = path.join( dir, 'article.html' );
const view = readFileSync( path.join( root, 'plugin/build/blocks/share-buttons/view.js' ), 'utf8' );
writeFileSync( file, readFileSync( file, 'utf8' ).replace( '</body>', `<script type="module">${ view }</script></body>` ) );

const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const open = async ( width ) => {
	const context = await browser.newContext( { viewport: { width, height: 900 } } );
	await context.grantPermissions( [ 'clipboard-read', 'clipboard-write' ] );
	const p = await context.newPage();
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( 'file://' + file );
	await p.waitForTimeout( 300 );
	return { p, errors, context };
};

{
	const { p, errors, context } = await open( 1100 );
	const looks = await p.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-share-buttons' ) ].map( ( box ) => {
		const x = box.querySelector( '.is-x' );
		const line = box.querySelector( '.is-line' );
		const r = x.getBoundingClientRect();
		const label = x.querySelector( '.neco-share__label' ).getBoundingClientRect();
		return {
			style: box.dataset.shareStyle,
			xBg: getComputedStyle( x ).backgroundColor,
			lineBg: getComputedStyle( line ).backgroundColor,
			lineColor: getComputedStyle( line ).color,
			round: getComputedStyle( x ).borderRadius,
			w: Math.round( r.width ),
			h: Math.round( r.height ),
			labelW: Math.round( label.width ),
			count: box.querySelectorAll( '.neco-share__button' ).length,
		};
	} ) );
	const [ color, outline, icon ] = looks;
	check( 'colors: brand colors, five buttons in one row', color.count === 5 && color.xBg === 'rgb(0, 0, 0)' && color.lineBg === 'rgb(6, 199, 85)' && color.w > 100, JSON.stringify( color ) );
	check( 'outline: transparent with colored text', outline.lineBg === 'rgba(0, 0, 0, 0)' && outline.lineColor === 'rgb(6, 199, 85)', JSON.stringify( outline ) );
	check( 'icons: round, label hidden visually', icon.round === '50%' && Math.abs( icon.w - icon.h ) <= 1 && icon.labelW <= 1, JSON.stringify( icon ) );
	const sameRow = await p.evaluate( () => new Set( [ ...document.querySelectorAll( '.wp-block-neco-share-buttons' )[ 0 ].querySelectorAll( '.neco-share__button' ) ].map( ( b ) => Math.round( b.getBoundingClientRect().top ) ) ).size === 1 );
	check( 'colors: one row on PC', sameRow );
	const links = await p.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-share-buttons' )[ 0 ].querySelectorAll( 'a' ) ].map( ( a ) => a.href ) );
	check( 'links go to the services', links[ 0 ].startsWith( 'https://x.com/intent/post?text=' ) && links[ 1 ].startsWith( 'https://www.facebook.com/sharer/sharer.php?u=' ) && links[ 2 ].startsWith( 'https://b.hatena.ne.jp/add?' ) && links[ 3 ].startsWith( 'https://social-plugins.line.me/lineit/share?url=' ), JSON.stringify( links ) );
	await p.locator( '.wp-block-neco-share-buttons' ).first().locator( '.is-copy' ).click();
	await p.waitForTimeout( 200 );
	const copied = await p.evaluate( async () => ( {
		status: document.querySelector( '.neco-share__status' ).textContent,
		text: await navigator.clipboard.readText(),
	} ) );
	check( 'copy: address copied, status announced', copied.status === 'URL をコピーしました' && copied.text === 'https://example.jp/neko/', JSON.stringify( copied ) );
	await p.waitForTimeout( 2600 );
	check( 'copy: status clears', ( await p.evaluate( () => document.querySelector( '.neco-share__status' ).textContent ) ) === '' );

	const feed = await p.evaluate( () => {
		const list = document.querySelector( '.wp-block-post-template' );
		const items = [ ...list.children ];
		const ad = list.querySelector( '.neco-infeed' );
		const shown = ( el ) => !! el && getComputedStyle( el ).display !== 'none';
		return {
			order: items.map( ( li ) => ( li.classList.contains( 'neco-infeed' ) ? 'AD' : li.className.match( /post-(\d+)/ )[ 1 ] ) ).join( ',' ),
			adW: Math.round( ad.getBoundingClientRect().width ),
			listW: Math.round( list.getBoundingClientRect().width ),
			pc: shown( ad.querySelector( '.neco-infeed__pc' ) ),
			mobile: shown( ad.querySelector( '.neco-infeed__mobile' ) ),
		};
	} );
	check( 'in-feed: after every 3 cards', feed.order === '1,2,3,AD,4,5,6,AD,7', feed.order );
	check( 'in-feed: full row on PC, PC ad only', feed.adW === feed.listW && feed.pc && ! feed.mobile, JSON.stringify( feed ) );
	const img = await p.evaluate( () => {
		const i = document.querySelector( '.neco-noimage' );
		return { ok: i.complete && i.naturalWidth > 0, ratio: Math.round( ( i.naturalWidth / i.naturalHeight ) * 100 ) };
	} );
	check( 'NO IMAGE picture loads (16:9)', img.ok && img.ratio === 178, JSON.stringify( img ) );
	await p.screenshot( { path: path.join( dir, 'article-pc.png' ), fullPage: true } );
	check( 'no page errors (PC)', errors.length === 0, errors.join( '\n' ) );
	await context.close();
}

{
	const { p, errors, context } = await open( 390 );
	const feed = await p.evaluate( () => {
		const ad = document.querySelector( '.neco-infeed' );
		const shown = ( el ) => !! el && getComputedStyle( el ).display !== 'none';
		return { pc: shown( ad.querySelector( '.neco-infeed__pc' ) ), mobile: shown( ad.querySelector( '.neco-infeed__mobile' ) ) };
	} );
	check( 'in-feed: phone ad only on phones', ! feed.pc && feed.mobile, JSON.stringify( feed ) );
	const rows = await p.evaluate( () => {
		const tops = [ ...document.querySelectorAll( '.wp-block-neco-share-buttons' )[ 0 ].querySelectorAll( '.neco-share__button' ) ].map( ( b ) => Math.round( b.getBoundingClientRect().top ) );
		return { rows: new Set( tops ).size, overflow: document.documentElement.scrollWidth > window.innerWidth };
	} );
	check( 'phones: buttons wrap without side scrolling', rows.rows >= 2 && ! rows.overflow, JSON.stringify( rows ) );
	await p.screenshot( { path: path.join( dir, 'article-sp.png' ), fullPage: true } );
	check( 'no page errors (phone)', errors.length === 0, errors.join( '\n' ) );
	await context.close();
}
console.log( 'screenshots: ' + dir );
await browser.close();
