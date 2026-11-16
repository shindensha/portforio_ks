// Entrance animations: a block with an entrance is never shown before the motion runtime
// takes it over (no "visible → hidden → comes in"), even when the runtime arrives late; it
// still comes in, blocks without an entrance show at once, and without the runtime the
// blocks show after the fallback time. Reduced motion is never held back.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const code = `namespace WPNeco\\Core { abstract class Module {} }
namespace { define('ABSPATH','/'); function is_admin(){ return false; } require 'plugin/src/Modules/Motion/Module.php'; WPNeco\\Modules\\Motion\\Module::print_wait(); }`;
const php = spawnSync( 'php', [ '-r', code ], { cwd: root, encoding: 'utf8' } );
check( 'head snippet prints', php.status === 0 && php.stdout.includes( 'neco-motion-wait' ), php.stderr );
const head = php.stdout;
const css = [ 'core.css', 'reveal.css' ].map( ( f ) => readFileSync( path.join( root, 'plugin/modules/motion/assets', f ), 'utf8' ) ).join( '\n' );
const runtime = readFileSync( path.join( root, 'plugin/build/motion-runtime.js' ), 'utf8' );

const page = ( delay ) => `<!doctype html><html><head><meta charset="utf-8">${ head }<style>body{margin:0;font-family:sans-serif}${ css }</style>
<script>
// Record the opacity of the blocks on every frame from the start.
window.trace = [];
(function loop(){ var a = document.getElementById('a'), b = document.getElementById('b');
  if (a) { window.trace.push({ t: performance.now(), a: +getComputedStyle(a).opacity, v: getComputedStyle(a).visibility, b: +getComputedStyle(b).opacity, wait: document.documentElement.classList.contains('neco-motion-wait') }); }
  requestAnimationFrame(loop); })();
</script></head><body>
<h2 id="a" class="neco-fx neco-fx-m neco-rv" data-neco-rv="fade-up" data-neco-reduced="fade-only">登場する見出し</h2>
<p id="b">動きのない段落</p>
<script>window.RUNTIME_DELAY = ${ delay };</script>
</body></html>`;

const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const loadRuntimeLater = async ( p, delay ) => {
	await p.evaluate( ( [ code, ms ] ) => {
		setTimeout( () => {
			const s = document.createElement( 'script' );
			s.type = 'module';
			s.src = URL.createObjectURL( new Blob( [ code ], { type: 'text/javascript' } ) );
			document.body.appendChild( s );
		}, ms );
	}, [ runtime, delay ] );
};

{
	const p = await browser.newPage( { viewport: { width: 1000, height: 700 } } );
	await p.setContent( page( 700 ) );
	await loadRuntimeLater( p, 700 );
	await p.waitForTimeout( 2600 );
	const trace = await p.evaluate( () => window.trace );
	const beforeRuntime = trace.filter( ( f ) => f.wait );
	const shownEarly = beforeRuntime.some( ( f ) => f.a > 0.01 && f.v !== 'hidden' );
	check( 'the entrance block is hidden from the first paint until the runtime runs', beforeRuntime.length > 5 && ! shownEarly, JSON.stringify( beforeRuntime.slice( 0, 3 ) ) );
	check( 'other blocks show at once', trace.length > 0 && trace[ 0 ].b === 1 );
	const after = trace.filter( ( f ) => ! f.wait );
	// After the runtime: opacity only goes up (0 → 1), it never jumps to 1 and back.
	let dropped = false;
	for ( let i = 1; i < after.length; i++ ) {
		if ( after[ i ].a < after[ i - 1 ].a - 0.02 ) {
			dropped = true;
		}
	}
	check( 'then it comes in (opacity only rises to 1)', ! dropped && after.length && after[ after.length - 1 ].a === 1, JSON.stringify( after.slice( -2 ) ) );
	check( 'it really animates (between values seen)', after.some( ( f ) => f.a > 0.05 && f.a < 0.95 ), JSON.stringify( after.slice( 0, 12 ).map( ( f ) => [ Math.round( f.t ), f.a, f.v ] ) ) );
	await p.close();
}
{
	// The runtime never comes: blocks show after the fallback time.
	const p = await browser.newPage();
	await p.setContent( page( 0 ) );
	await p.waitForTimeout( 1000 );
	const early = await p.evaluate( () => +getComputedStyle( document.getElementById( 'a' ) ).opacity );
	await p.waitForTimeout( 3500 );
	const late = await p.evaluate( () => ( { a: +getComputedStyle( document.getElementById( 'a' ) ).opacity, wait: document.documentElement.classList.contains( 'neco-motion-wait' ) } ) );
	check( 'without the runtime the block shows after 4 seconds', early === 0 && late.a === 1 && ! late.wait, JSON.stringify( { early, late } ) );
	await p.close();
}
{
	const ctx = await browser.newContext( { reducedMotion: 'reduce' } );
	const p = await ctx.newPage();
	await p.setContent( page( 0 ) );
	await p.waitForTimeout( 200 );
	const r = await p.evaluate( () => ( { a: +getComputedStyle( document.getElementById( 'a' ) ).opacity, wait: document.documentElement.classList.contains( 'neco-motion-wait' ) } ) );
	check( 'reduced motion: never held back', r.a === 1 && ! r.wait, JSON.stringify( r ) );
	await ctx.close();
}
await browser.close();
