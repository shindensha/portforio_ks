// Cards flowing sideways while scrolling (motion "横スクロールセクション"): card width, the first
// card lined up with the page text, the row moving with the scroll, and phones (swipe row,
// or the scroll effect when it is switched on for phones).
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const css = [ 'core.css', 'special.css' ].map( ( f ) => readFileSync( path.join( root, 'plugin/modules/motion/assets', f ), 'utf8' ) ).join( '\n' );
const js = readFileSync( path.join( root, 'plugin/build/motion-runtime.js' ), 'utf8' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-hz-' ) );
const page = ( mode, tall = false ) => {
	const media = tall ? '<div class="media" style="height:520px;background:#d33"></div>' : '';
	const cards = [ 1, 2, 3, 4, 5, 6 ].map( ( n ) => `<div class="card" style="padding:16px;border:1px solid #ccd;border-radius:12px;background:#fff">${ media }<h3>事例 ${ n }</h3><p>事例の内容を1〜2文で紹介します。長い文章でもカードの幅で折り返します。</p></div>` ).join( '' );
	const file = path.join( dir, `${ mode }${ tall ? '-tall' : '' }.html` );
	writeFileSync(
		file,
		`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font-family:sans-serif}${ css }
		.is-layout-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr));gap:24px}</style></head><body>
		<div style="height:600px;padding:24px;max-width:760px;margin:0 auto"><p class="text">前の本文</p></div>
		<div class="wp-block-group alignfull is-layout-grid neco-fx neco-sp-horizontal" data-neco-horizontal="${ mode }" style="--neco-hz-w:360px;--neco-hz-w-sp:80vw">${ cards }</div>
		<div style="height:1200px"></div><script type="module">${ js }</script></body></html>`
	);
	return 'file://' + file;
};

const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const state = ( p ) =>
	p.evaluate( () => {
		const el = document.querySelector( '.neco-sp-horizontal' );
		const cards = [ ...document.querySelectorAll( '.card' ) ].map( ( c ) => c.getBoundingClientRect() );
		return {
			ready: el.classList.contains( 'is-neco-sp-ready' ),
			inTrack: !! document.querySelector( '.neco-hz__track > .card' ),
			width: Math.round( cards[ 0 ].width ),
			first: Math.round( cards[ 0 ].left ),
			last: Math.round( cards[ 5 ].right ),
			x: Number( el.style.getPropertyValue( '--neco-hz-x' ) || 0 ),
			display: getComputedStyle( el ).display,
			overflow: getComputedStyle( el ).overflowX,
			scrollable: el.scrollWidth > el.clientWidth,
			text: Math.round( document.querySelector( '.text' ).getBoundingClientRect().left ),
		};
	} );
const scrollTo = async ( p, ratio ) => {
	await p.evaluate( ( r ) => {
		const el = document.querySelector( '.neco-sp-horizontal' );
		const top = el.getBoundingClientRect().top + window.scrollY;
		window.scrollTo( 0, top + ( el.offsetHeight - window.innerHeight ) * r );
	}, ratio );
	await p.waitForTimeout( 250 );
};

{
	const p = await browser.newPage( { viewport: { width: 1280, height: 800 } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( page( 'desktop' ) );
	await p.waitForTimeout( 400 );
	let s = await state( p );
	check( 'PC: cards are moved into a sideways row', s.ready && s.inTrack );
	check( 'PC: every card is 360px wide', s.width === 360, String( s.width ) );
	await scrollTo( p, 0 );
	s = await state( p );
	check( 'PC: the first card starts where the text starts', Math.abs( s.first - s.text ) <= 2, JSON.stringify( s ) );
	await scrollTo( p, 0.5 );
	const mid = await state( p );
	check( 'PC: scrolling down moves the row sideways', mid.x > 100 && mid.first < s.first, JSON.stringify( mid ) );
	await scrollTo( p, 1 );
	const end = await state( p );
	check( 'PC: at the end the last card is on screen', end.last <= 1280 && end.last > 900, JSON.stringify( end ) );
	check( 'no errors (PC)', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}
{
	const p = await browser.newPage( { viewport: { width: 390, height: 760 } } );
	await p.goto( page( 'desktop' ) );
	await p.waitForTimeout( 400 );
	const s = await state( p );
	check( 'phone: a row of cards to swipe (no scroll effect)', ! s.ready && s.display === 'flex' && s.overflow === 'auto' && s.scrollable, JSON.stringify( s ) );
	check( 'phone: cards are 80% of the screen wide', s.width === 312, String( s.width ) );
	await p.close();
}
{
	const p = await browser.newPage( { viewport: { width: 390, height: 760 } } );
	await p.goto( page( 'all' ) );
	await p.waitForTimeout( 400 );
	const s = await state( p );
	check( 'phone with "スマホでも": the scroll effect runs with 80% cards', s.ready && s.width === 312, JSON.stringify( s ) );
	await p.close();
}
{
	// Cards taller than the screen (big images on a short window): scaled to fit, nothing cut.
	const p = await browser.newPage( { viewport: { width: 1280, height: 500 } } );
	await p.goto( page( 'desktop', true ) );
	await p.waitForTimeout( 400 );
	for ( const r of [ 0, 0.5, 1 ] ) {
		await scrollTo( p, r );
		const box = await p.evaluate( () => {
			const c = [ ...document.querySelectorAll( '.card' ) ].map( ( e ) => e.getBoundingClientRect() );
			return { top: Math.min( ...c.map( ( x ) => x.top ) ), bottom: Math.max( ...c.map( ( x ) => x.bottom ) ), first: c[ 0 ].left, last: c[ 5 ].right, text: document.querySelector( '.text' ).getBoundingClientRect().left, fit: document.querySelector( '.neco-sp-horizontal' ).style.getPropertyValue( '--neco-hz-fit' ) };
		} );
		check( `tall cards (scroll ${ r }): the whole card is on screen`, box.top >= 0 && box.bottom <= 500 && Number( box.fit ) < 1, JSON.stringify( box ) );
		if ( r === 0 ) {
			check( 'tall cards: the first card still starts where the text starts', Math.abs( box.first - box.text ) <= 2, JSON.stringify( box ) );
		}
		if ( r === 1 ) {
			check( 'tall cards: at the end the last card is on screen', box.last <= 1280 && box.last > 900, JSON.stringify( box ) );
		}
	}
	await p.close();
}
{
	// The published page as on the site: a fixed header (header studio), images of different
	// sizes with "枠の中の画像をそろえる", a short window. Nothing goes under the header, the
	// frames stay equal in the moving row, and all six cards come into view before the page
	// moves on.
	const more = [ 'plugin/modules/layout/assets/header-studio.css', 'plugin/modules/blocks/assets/box-media.css' ].map( ( f ) => readFileSync( path.join( root, f ), 'utf8' ) ).join( '\n' );
	const hs = readFileSync( path.join( root, 'plugin/build/header-studio-runtime.js' ), 'utf8' );
	const svg = ( w, h ) => 'data:image/svg+xml;utf8,' + encodeURIComponent( `<svg xmlns="http://www.w3.org/2000/svg" width="${ w }" height="${ h }"><rect width="${ w }" height="${ h }" fill="#8ab"/></svg>` );
	const sizes = [ [ 1200, 800 ], [ 600, 900 ], [ 1000, 1000 ], [ 1600, 700 ], [ 700, 1000 ], [ 1200, 900 ] ];
	const cards = sizes.map( ( [ w, h ], i ) => `<div class="card" style="padding:16px;border:1px solid #ccd;border-radius:12px;background:#fff"><figure class="wp-block-image" style="margin:0"><img width="${ w }" height="${ h }" src="${ svg( w, h ) }" alt="" style="max-width:100%;height:auto"/></figure><h3>事例 ${ i + 1 }</h3><p>事例の内容を1〜2文で紹介します。</p></div>` ).join( '' );
	const file = path.join( dir, 'site.html' );
	writeFileSync( file, `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}${ css }${ more }.is-layout-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr));gap:24px}</style></head><body>
		<header class="neco-hs is-scroll-sticky" data-neco-hs='{"mode":"sticky"}' style="--hs-bar-h:72px"><div class="neco-hs__bar" style="background:#222;color:#fff"><div class="neco-hs__inner">ヘッダー</div></div></header>
		<div style="height:300px;padding:24px;max-width:760px;margin:0 auto"><p class="text">前の本文</p></div>
		<div class="wp-block-group alignfull is-layout-grid neco-fx neco-sp-horizontal has-box-media" data-neco-horizontal="desktop" style="--neco-hz-w:360px;--neco-box-ratio:4 / 3;--neco-box-fit:contain">${ cards }</div>
		<div style="height:1500px"></div><script type="module">${ hs }</script><script type="module">${ js }</script></body></html>` );
	const p = await browser.newPage( { viewport: { width: 1280, height: 520 } } );
	await p.goto( 'file://' + file );
	await p.waitForTimeout( 500 );
	const look = () => p.evaluate( () => {
		const bar = document.querySelector( '.neco-hs__bar' ).getBoundingClientRect();
		const c = [ ...document.querySelectorAll( '.card' ) ].map( ( e ) => e.getBoundingClientRect() );
		const r = [ ...document.querySelectorAll( '.card img' ) ].map( ( i ) => { const b = i.getBoundingClientRect(); return Math.round( ( b.height / b.width ) * 100 ) / 100; } );
		return { bar: Math.round( bar.bottom ), top: Math.round( Math.min( ...c.map( ( x ) => x.top ) ) ), bottom: Math.round( Math.max( ...c.map( ( x ) => x.bottom ) ) ), last: Math.round( c[ 5 ].right ), ratios: r };
	} );
	const pin = await p.evaluate( () => {
		const el = document.querySelector( '.neco-sp-horizontal' );
		const sticky = el.querySelector( '.neco-hz__sticky' );
		return { start: el.getBoundingClientRect().top + window.scrollY - parseFloat( getComputedStyle( sticky ).top ), length: el.offsetHeight - sticky.offsetHeight };
	} );
	for ( const r of [ 0.1, 0.5, 0.999 ] ) {
		await p.evaluate( ( y ) => window.scrollTo( 0, y ), pin.start + pin.length * r );
		await p.waitForTimeout( 200 );
		const s = await look();
		check( `site (scroll ${ r }): cards below the fixed header and on screen`, s.top >= s.bar && s.bottom <= 520, JSON.stringify( s ) );
		check( `site (scroll ${ r }): equal 4:3 frames in the moving row`, s.ratios.every( ( x ) => Math.abs( x - 0.75 ) <= 0.01 ), JSON.stringify( s.ratios ) );
		if ( r === 0.999 ) {
			check( 'site: the sixth card is on screen before the page moves on', s.last <= 1280 && s.last > 800, JSON.stringify( s ) );
		}
	}
	await p.close();
}
await browser.close();
