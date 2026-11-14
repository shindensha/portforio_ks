// Slider made in シーンスタジオ on the page: full width at 1980px (also inside a narrower
// section), arrows / dots / swipe-free controls, autoplay with pause, transitions, layer
// entrances per slide, and reduced motion.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const out = path.join( mkdtempSync( path.join( tmpdir(), 'neco-slider-' ) ), 'slider.html' );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/scene-slider.php' ), out ], { encoding: 'utf8' } );
check( 'slider markup builds (PHP checks pass)', php.status === 0, php.stdout + php.stderr );
const markup = readFileSync( out, 'utf8' );
const css = [ 'scene', 'section' ].map( ( b ) => readFileSync( path.join( root, `plugin/build/blocks/${ b }/style-index.css` ), 'utf8' ) ).join( '\n' );
const js = readFileSync( path.join( root, 'plugin/build/blocks/scene/view.js' ), 'utf8' );
const wp = `:root{--wp--style--global--content-size:85vw} body{margin:0}
.has-global-padding{padding-left:24px;padding-right:24px} .has-global-padding>.alignfull{margin-left:-24px;margin-right:-24px}
.is-layout-constrained>:where(:not(.alignleft):not(.alignright):not(.alignfull)){max-width:var(--wp--style--global--content-size);margin-left:auto!important;margin-right:auto!important}`;
const page = ( body ) => `<!doctype html><html><head><meta charset="utf-8"><style>${ wp }${ css }</style></head><body>${ body }<div style="height:1600px"></div><script type="module">${ js }</script></body></html>`;
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const info = ( p ) =>
	p.evaluate( () => {
		const s = document.querySelector( '.wp-block-neco-scene' );
		const r = s.getBoundingClientRect();
		const slides = [ ...s.querySelectorAll( '.neco-ssl__slide' ) ];
		const active = slides.findIndex( ( x ) => x.classList.contains( 'is-active' ) );
		const layer = slides[ active ].querySelector( '.neco-ss__layer' );
		const stage = slides[ active ].querySelector( '.neco-ss__stage' ).getBoundingClientRect();
		const lr = layer.getBoundingClientRect();
		return {
			left: Math.round( r.left ),
			width: Math.round( r.width ),
			height: Math.round( slides[ active ].getBoundingClientRect().height ),
			running: s.classList.contains( 'is-neco-running' ),
			active,
			hiddenOthers: slides.every( ( x, i ) => i === active || x.getAttribute( 'aria-hidden' ) === 'true' ),
			dots: [ ...s.querySelectorAll( '.neco-ssl__dot' ) ].map( ( d ) => d.getAttribute( 'aria-current' ) ),
			layerX: ( lr.left - stage.left ) / stage.width,
			layerOpacity: Number( getComputedStyle( layer ).opacity ),
			anim: slides[ active ].style.animationName,
			controls: ! s.querySelector( '.neco-ssl__arrow' ).hidden,
		};
	} );

{
	const p = await browser.newPage( { viewport: { width: 1980, height: 1000 } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	// Inside a section that is NOT full width (85vw content column).
	await p.setContent( page( `<main class="is-layout-constrained has-global-padding"><section class="wp-block-neco-section"><div class="neco-section__inner">${ markup }</div></section></main>` ) );
	await p.waitForTimeout( 300 );
	let s = await info( p );
	check( '1980px inside a narrower section: slider spans the whole screen', s.left === 0 && s.width === 1980, JSON.stringify( s ) );
	check( 'height from the block (480px)', s.height === 480, JSON.stringify( s ) );
	check( 'runtime runs, controls shown, other slides hidden from readers', s.running && s.controls && s.hiddenOthers && s.active === 0 );
	check( 'layer at its x position (10 %)', Math.abs( s.layerX - 0.1 ) < 0.01, JSON.stringify( s ) );
	await p.locator( '.neco-ssl__arrow.is-next' ).click();
	await p.waitForTimeout( 80 );
	s = await info( p );
	check( '「次」 shows slide 2 with the fade transition', s.active === 1 && s.anim === 'neco-sl-in-fade' && s.dots[ 1 ] === 'true', JSON.stringify( s ) );
	check( 'slide 2 layer at x 55 %', Math.abs( s.layerX - 0.55 ) < 0.01, JSON.stringify( s ) );
	await p.locator( '.neco-ssl__dot' ).nth( 2 ).click();
	await p.waitForTimeout( 80 );
	s = await info( p );
	check( 'a dot jumps to slide 3', s.active === 2 );
	await p.locator( '.neco-ssl__arrow.is-next' ).click();
	await p.waitForTimeout( 80 );
	check( 'loop: after the last comes the first', ( await info( p ) ).active === 0 );
	// Autoplay: move the pointer away and wait one interval (2 s).
	await p.mouse.move( 5, 990 );
	await p.evaluate( () => document.querySelector( '.wp-block-neco-scene' ).dispatchEvent( new PointerEvent( 'pointerleave' ) ) );
	await p.waitForTimeout( 2600 );
	check( 'autoplay moves on after the display time', ( await info( p ) ).active === 1 );
	await p.locator( '.neco-ssl__pause' ).click();
	await p.evaluate( () => document.querySelector( '.wp-block-neco-scene' ).dispatchEvent( new PointerEvent( 'pointerleave' ) ) );
	const before = ( await info( p ) ).active;
	await p.waitForTimeout( 2600 );
	check( '停止 stops autoplay', ( await info( p ) ).active === before && ( await p.locator( '.neco-ssl__pause' ).getAttribute( 'aria-pressed' ) ) === 'true' );
	check( 'no page errors', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}
{
	// Layer entrance inside the slide time: bounce-in over 0–20 % of 2 s.
	const p = await browser.newPage( { viewport: { width: 1280, height: 800 } } );
	await p.setContent( page( markup ) );
	await p.waitForTimeout( 120 );
	const early = ( await info( p ) ).layerOpacity;
	await p.waitForTimeout( 700 );
	const late = ( await info( p ) ).layerOpacity;
	check( 'layer comes in over the slide time (not yet full at first, then shown)', early < 1 && late === 1, `${ early } → ${ late }` );
	await p.close();
}
for ( const transition of [ 'slide', 'flip', 'wipe' ] ) {
	const p = await browser.newPage( { viewport: { width: 1280, height: 800 } } );
	await p.setContent( page( markup.replace( '&quot;transition&quot;:&quot;fade&quot;', `&quot;transition&quot;:&quot;${ transition }&quot;` ) ) );
	await p.waitForTimeout( 150 );
	await p.locator( '.neco-ssl__arrow.is-prev' ).click();
	await p.waitForTimeout( 60 );
	const r = await p.evaluate( () => {
		const slides = [ ...document.querySelectorAll( '.neco-ssl__slide' ) ];
		const inc = slides.find( ( s ) => s.classList.contains( 'is-active' ) );
		const out = slides.find( ( s ) => s.classList.contains( 'is-leaving' ) );
		return { inName: inc.style.animationName, outName: out?.style.animationName, back: inc.classList.contains( 'is-back' ), running: getComputedStyle( inc ).animationName };
	} );
	const expect = { slide: [ 'neco-sl-in-slide', 'neco-sl-out-slide' ], flip: [ 'neco-sl-in-flip', 'neco-sl-out-flip' ], wipe: [ 'neco-sl-in-wipe-back', '' ] }[ transition ];
	check( `transition ${ transition } (going back) uses its keyframes`, r.inName === expect[ 0 ] && ( r.outName ?? '' ) === expect[ 1 ] && r.back && r.running === expect[ 0 ], JSON.stringify( r ) );
	await p.close();
}
{
	const ctx = await browser.newContext( { reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } } );
	const p = await ctx.newPage();
	await p.setContent( page( markup ) );
	await p.waitForTimeout( 200 );
	await p.locator( '.neco-ssl__arrow.is-next' ).click();
	const s = await info( p );
	check( 'reduced motion: no transition animation, no autoplay button', s.active === 1 && s.anim === '' && await p.locator( '.neco-ssl__pause' ).isHidden() && s.layerOpacity === 1, JSON.stringify( s ) );
	await ctx.close();
}
await browser.close();
