// シーンスタジオ: a scene on the public page — sticky stage, background images that switch,
// layers at their own positions (left / right), several layers at once, entrance / exit,
// phone positions, and the plain column without the runtime.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const out = path.join( mkdtempSync( path.join( tmpdir(), 'neco-scene-' ) ), 'scene.html' );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/scene-studio.php' ), out ], { encoding: 'utf8' } );
check( 'scene markup builds (PHP checks pass)', php.status === 0, php.stdout + php.stderr );
const css = readFileSync( path.join( root, 'plugin/build/blocks/scene/style-index.css' ), 'utf8' );
const js = readFileSync( path.join( root, 'plugin/build/blocks/scene/view.js' ), 'utf8' );
const page = ( markup ) => `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}${ css }</style></head><body>
<div style="height:400px">前</div>${ markup }<div style="height:1200px">後</div><script type="module">${ js }</script></body></html>`;
const html = page( readFileSync( out, 'utf8' ) );

const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const state = ( p ) =>
	p.evaluate( () => {
		const scene = document.querySelector( '.wp-block-neco-scene' );
		const stage = scene.querySelector( '.neco-ss__stage' ).getBoundingClientRect();
		const layer = ( id ) => {
			const el = scene.querySelectorAll( '.neco-ss__layer' )[ id ];
			const r = el.getBoundingClientRect();
			const cs = getComputedStyle( el );
			return { left: ( r.left - stage.left ) / stage.width, top: ( r.top - stage.top ) / stage.height, width: r.width / stage.width, visible: cs.visibility !== 'hidden' && Number( cs.opacity ) > 0.05, opacity: Number( cs.opacity ) };
		};
		const activeBg = [ ...scene.querySelectorAll( '.neco-scene__bg' ) ].findIndex( ( b ) => b.classList.contains( 'is-active' ) && ! b.classList.contains( 'is-leaving' ) );
		const bgImg = scene.querySelector( '.neco-scene__bg.is-active img' );
		return {
			running: scene.classList.contains( 'is-neco-running' ),
			stageTop: Math.round( stage.top ),
			stageH: Math.round( stage.height ),
			activeBg,
			bgShown: bgImg ? bgImg.getBoundingClientRect().width > 100 && getComputedStyle( bgImg.closest( '.neco-scene__bg' ) ).visibility === 'visible' : false,
			l: [ 0, 1, 2, 3 ].map( layer ),
		};
	} );
// Scroll so that the scene is at p (0…100). The scene box is 2000vh; distance = height - vh.
const seek = async ( p, pct ) => {
	await p.evaluate( ( pct ) => {
		const scene = document.querySelector( '.wp-block-neco-scene' );
		const top = scene.getBoundingClientRect().top + window.scrollY;
		const distance = scene.offsetHeight - window.innerHeight;
		window.scrollTo( 0, top + ( distance * pct ) / 100 );
	}, pct );
	await p.waitForTimeout( 120 );
};

{
	const p = await browser.newPage( { viewport: { width: 1280, height: 720 } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.setContent( html );
	await p.waitForTimeout( 200 );
	await seek( p, 10 );
	let s = await state( p );
	check( 'scene runs and the stage sticks to the top', s.running && Math.abs( s.stageTop ) <= 1 && s.stageH === 720, JSON.stringify( s ) );
	check( 'background image is shown', s.bgShown && s.activeBg === 0, JSON.stringify( s ) );
	check( 'heading sits at x 10 % / y 20 %', Math.abs( s.l[ 0 ].left - 0.1 ) < 0.01 && Math.abs( s.l[ 0 ].top - 0.2 ) < 0.01, JSON.stringify( s.l[ 0 ] ) );
	check( 'image layer waits (not shown before 40 %)', ! s.l[ 1 ].visible, JSON.stringify( s.l[ 1 ] ) );
	check( 'text without an entrance is shown from the start', s.l[ 2 ].visible );
	await seek( p, 55 );
	s = await state( p );
	check( 'image layer on the right half: x 60 %, width 30 %', Math.abs( s.l[ 1 ].left - 0.6 ) < 0.01 && Math.abs( s.l[ 1 ].width - 0.3 ) < 0.01, JSON.stringify( s.l[ 1 ] ) );
	check( 'several layers are shown at once (heading, image, text, button)', s.l.every( ( l ) => l.visible ), JSON.stringify( s.l.map( ( l ) => l.visible ) ) );
	check( 'second background image after 50 %', s.activeBg === 1, JSON.stringify( s ) );
	await seek( p, 95 );
	s = await state( p );
	check( 'image layer has left after its exit (70–80 %)', ! s.l[ 1 ].visible, JSON.stringify( s.l[ 1 ] ) );
	check( 'gradient background without a usable value still switches (3rd)', s.activeBg === 2, JSON.stringify( s ) );
	await seek( p, 45 );
	s = await state( p );
	check( 'scrolling back plays the entrance in reverse (half-way at 45 %)', s.l[ 1 ].opacity > 0.2 && s.l[ 1 ].opacity < 0.99, JSON.stringify( s.l[ 1 ] ) );
	check( 'no page errors', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}
{
	const p = await browser.newPage( { viewport: { width: 390, height: 780 } } );
	await p.setContent( html );
	await seek( p, 55 );
	const s = await state( p );
	check( 'phone: image uses its phone position (x 5 %, width 90 %)', Math.abs( s.l[ 1 ].left - 0.05 ) < 0.01 && Math.abs( s.l[ 1 ].width - 0.9 ) < 0.01, JSON.stringify( s.l[ 1 ] ) );
	check( 'phone: heading keeps the PC position when no phone value', Math.abs( s.l[ 0 ].left - 0.1 ) < 0.01 );
	await p.close();
}
{
	const ctx = await browser.newContext( { reducedMotion: 'reduce', viewport: { width: 1280, height: 720 } } );
	const p = await ctx.newPage();
	await p.setContent( html );
	await p.waitForTimeout( 200 );
	const r = await p.evaluate( () => {
		const scene = document.querySelector( '.wp-block-neco-scene' );
		const layers = [ ...scene.querySelectorAll( '.neco-ss__layer' ) ];
		const tops = layers.map( ( l ) => l.getBoundingClientRect().top );
		return { running: scene.classList.contains( 'is-neco-running' ), allShown: layers.every( ( l ) => getComputedStyle( l ).visibility !== 'hidden' && getComputedStyle( l ).opacity === '1' ), column: tops.every( ( t, i ) => ! i || t > tops[ i - 1 ] ) };
	} );
	check( 'reduced motion: no scene, every layer shown as a column', ! r.running && r.allShown && r.column, JSON.stringify( r ) );
	await ctx.close();
}
await browser.close();

// The scroll scene block still switches its backgrounds (shared code moved to shared/scene-bg).
{
	const r = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/render-scroll-scene.php' ) ], { encoding: 'utf8' } );
	const sCss = readFileSync( path.join( root, 'plugin/build/blocks/scroll-scene/style-index.css' ), 'utf8' );
	const sJs = readFileSync( path.join( root, 'plugin/build/blocks/scroll-scene/view.js' ), 'utf8' );
	const b2 = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
	const p = await b2.newPage( { viewport: { width: 1280, height: 720 } } );
	await p.setContent( `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}${ sCss }</style></head><body><div style="height:300px"></div>${ r.stdout }<div style="height:1200px"></div><script type="module">${ sJs }</script></body></html>` );
	await p.waitForTimeout( 200 );
	const at = async ( pct ) => {
		await p.evaluate( ( pct ) => {
			const s = document.querySelector( '.wp-block-neco-scroll-scene' );
			const top = s.getBoundingClientRect().top + window.scrollY;
			window.scrollTo( 0, top + ( ( s.offsetHeight - window.innerHeight ) * pct ) / 100 );
		}, pct );
		await p.waitForTimeout( 150 );
		return p.evaluate( () => {
			const s = document.querySelector( '.wp-block-neco-scroll-scene' );
			const bgs = [ ...s.querySelectorAll( '.neco-scene__bg' ) ];
			return { running: s.classList.contains( 'is-neco-running' ), active: bgs.findIndex( ( b ) => b.classList.contains( 'is-active' ) && ! b.classList.contains( 'is-leaving' ) ), kids: [ ...s.querySelectorAll( '.neco-scene__stage > :not(.neco-scene__bgs)' ) ].filter( ( k ) => k.getBoundingClientRect().height > 0 ).length };
		} );
	};
	let s = await at( 20 );
	check( 'scroll scene: runs with the first background and all three blocks', s.running && s.active === 0 && s.kids === 3, JSON.stringify( s ) );
	s = await at( 70 );
	check( 'scroll scene: second background after 50 %', s.active === 1, JSON.stringify( s ) );
	await b2.close();
}
