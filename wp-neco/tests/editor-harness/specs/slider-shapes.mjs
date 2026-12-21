// スライダーの見せ方: "次がちらっと見える" (the next slide peeks in at the right) and
// "中央に大きく・左右が見える" (the current slide in the middle with its neighbours on both
// sides, dimmed) — saved from the editor, rendered by the server code and run by the real
// slider script on a public page; sliders saved before keep exactly the same markup.
import { open, check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const root = path.resolve( here, '../../..' );
const { browser: eb, page: ep } = await open( [] );
const saved = await ep.evaluate( () => {
	const h = window.harness;
	const slide = ( n, color ) => h.createBlock( 'core/group', { className: 'neco-slide' }, [ h.createBlock( 'core/paragraph', { content: `スライド${ n }` } ) ] );
	const make = ( attrs ) => h.createBlock( 'neco/slider', { label: 'テスト', ...attrs }, [ 1, 2, 3, 4, 5, 6, 7 ].map( ( n ) => slide( n ) ) );
	const out = {};
	for ( const [ key, attrs ] of Object.entries( {
		normal: {},
		peek: { shape: 'peek', peek: 20 },
		center: { shape: 'center', centerWidth: 70 },
		wide: { shape: 'center', centerWidth: 40, centerWidthMobile: 60 },
	} ) ) {
		const html = h.serialize( [ make( attrs ) ] );
		const back = h.parse( html )[ 0 ];
		out[ key ] = { html: html.replace( /<!--[\s\S]*?-->/g, '' ), valid: back.isValid, attrs: back.attributes };
	}
	return out;
} );
await eb.close();
check( 'a slider with the default shape saves no shape class or variable (saved sliders unchanged)', ! /is-shape|--neco-slider-peek|--neco-slider-center/.test( saved.normal.html ) && saved.normal.valid, saved.normal.html.slice( 0, 300 ) );
check( 'peek: class and width variables saved, block valid', /is-shape-peek/.test( saved.peek.html ) && /--neco-slider-peek:20%/.test( saved.peek.html ) && saved.peek.valid );
check( 'center: class, dimming and width saved, block valid', /is-shape-center/.test( saved.center.html ) && /is-dim-sides/.test( saved.center.html ) && /--neco-slider-center:70%/.test( saved.center.html ) && saved.center.valid );

// The harness's group stand-in saves no markup: write the slides as core saves them.
const withSlides = ( html ) => html.replace( /(<div class="neco-slider__track"[^>]*>)[\s\S]*?(<\/div>\s*<\/div>\s*)$/, ( m, open, close ) => open + [ 1, 2, 3, 4, 5, 6, 7 ].map( ( n ) => `<div class="wp-block-group neco-slide" style="height:180px;background:hsl(${ n * 45 } 60% 75%)"><p>スライド${ n }</p></div>` ).join( '' ) + close );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-slider-' ) );
const render = ( key ) => {
	const input = path.join( dir, key + '-in.html' );
	const output = path.join( dir, key + '-out.html' );
	writeFileSync( input, withSlides( saved[ key ].html ) );
	const r = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/interactive-render.php' ), 'slider', input, output ], { encoding: 'utf8' } );
	if ( r.status !== 0 ) {
		throw new Error( r.stderr + r.stdout );
	}
	return readFileSync( output, 'utf8' );
};
const css = readFileSync( path.join( root, 'plugin/build/blocks/slider/style-index.css' ), 'utf8' );
const page = path.join( dir, 'page.html' );
writeFileSync( page, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;font-family:sans-serif}main{max-width:1000px;margin:0 auto;padding:0 20px}section{margin:40px 0}${ css }</style></head><body><main>${ [ 'normal', 'peek', 'center', 'wide' ].map( ( k ) => `<section id="${ k }">${ render( k ) }</section>` ).join( '' ) }</main><script src="file://${ path.join( here, '..', 'dist', 'front-slider.js' ) }"></script></body></html>` );

const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
for ( const width of [ 1280, 390 ] ) {
	const p = await browser.newPage( { viewport: { width, height: 900 } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( 'file://' + page );
	await p.waitForFunction( () => document.querySelectorAll( '.wp-block-neco-slider.is-neco-ready' ).length === 4, null, { timeout: 5000 } );
	const geometry = ( id ) =>
		p.evaluate( ( id ) => {
			const track = document.querySelector( `#${ id } .neco-slider__track` );
			const t = track.getBoundingClientRect();
			return {
				track: { left: t.left, right: t.right, width: t.width, center: t.left + t.width / 2 },
				slides: [ ...track.children ].map( ( s ) => {
					const r = s.getBoundingClientRect();
					return { left: r.left, right: r.right, width: r.width, center: r.left + r.width / 2, current: s.classList.contains( 'is-current' ), opacity: Number( getComputedStyle( s ).opacity ) };
				} ),
			};
		}, id );
	const visible = ( g ) => g.slides.filter( ( s ) => s.right > g.track.left + 2 && s.left < g.track.right - 2 );

	// Normal: one whole slide, nothing else showing.
	let g = await geometry( 'normal' );
	check( `${ width }px normal: exactly one slide in view`, visible( g ).length === 1 && Math.abs( g.slides[ 0 ].width - g.track.width ) < 2, JSON.stringify( g.slides.slice( 0, 2 ) ) );

	// Peek: the first slide whole, the next one partly in view at the right.
	g = await geometry( 'peek' );
	const next = g.slides[ 1 ];
	const shown = ( g.track.right - next.left ) / g.track.width;
	check( `${ width }px peek: the next slide peeks in at the right`, visible( g ).length === 2 && next.right > g.track.right + 10 && shown > 0.05 && shown < ( width === 1280 ? 0.25 : 0.2 ), JSON.stringify( { shown, next, track: g.track } ) );
	await p.locator( '#peek .neco-slider__button.is-next' ).click();
	await p.waitForTimeout( 700 );
	g = await geometry( 'peek' );
	check( `${ width }px peek: "次へ" brings the next slide to the start, with the following one peeking`, Math.abs( g.slides[ 1 ].left - g.track.left ) < 3 && g.slides[ 2 ].left < g.track.right && g.slides[ 2 ].right > g.track.right, JSON.stringify( g.slides.slice( 0, 3 ) ) );

	// Center: the current slide in the middle, neighbours on both sides, dimmed.
	await p.locator( '#center .neco-slider__button.is-next' ).click();
	await p.waitForTimeout( 800 );
	g = await geometry( 'center' );
	const cur = g.slides.findIndex( ( s ) => s.current );
	check( `${ width }px center: after "次へ" slide 2 is current and centred`, cur === 1 && Math.abs( g.slides[ 1 ].center - g.track.center ) < 3, JSON.stringify( { cur, s: g.slides[ 1 ], t: g.track } ) );
	const expected = width === 1280 ? 0.7 : 0.78;
	check( `${ width }px center: the middle slide takes the chosen width (${ expected * 100 }%)`, Math.abs( g.slides[ 1 ].width / g.track.width - expected ) < 0.03, String( g.slides[ 1 ].width / g.track.width ) );
	check( `${ width }px center: the previous and next slides show on both sides (at least 12px each)`, g.slides[ 0 ].right > g.track.left + 12 && g.slides[ 2 ].left < g.track.right - 12, JSON.stringify( { a: g.slides[ 0 ], c: g.slides[ 2 ], t: g.track } ) );
	await p.waitForTimeout( 500 );
	g = await geometry( 'center' );
	check( `${ width }px center: the side slides are dimmed, the middle one is not`, g.slides[ 1 ].opacity === 1 && g.slides[ 0 ].opacity < 0.8 && g.slides[ 2 ].opacity < 0.8, JSON.stringify( g.slides.slice( 0, 3 ).map( ( s ) => s.opacity ) ) );

	// A narrow middle (40% PC / 60% phone): two neighbours on each side on PC.
	for ( let i = 0; i < 3; i++ ) {
		await p.locator( '#wide .neco-slider__button.is-next' ).click();
		await p.waitForTimeout( 500 );
	}
	await p.waitForTimeout( 500 );
	g = await geometry( 'wide' );
	const v = visible( g ).length;
	const cw = g.slides.findIndex( ( s ) => s.current );
	const side = ( s ) => ( Math.min( s.right, g.track.right ) - Math.max( s.left, g.track.left ) ) / s.width;
	check( `${ width }px center ${ width === 1280 ? 40 : 60 }%: large neighbours on both sides (${ v } slides in view)`, v >= 3 && side( g.slides[ cw - 1 ] ) > ( width === 1280 ? 0.6 : 0.25 ) && side( g.slides[ cw + 1 ] ) > ( width === 1280 ? 0.6 : 0.25 ), JSON.stringify( { v, l: side( g.slides[ cw - 1 ] ), r: side( g.slides[ cw + 1 ] ) } ) );
	check( `${ width }px: no sideways scroll of the page`, await p.evaluate( () => document.documentElement.scrollWidth <= window.innerWidth ) );
	check( `${ width }px: no errors`, errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}
await browser.close();
