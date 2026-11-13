/**
 * Motion end-to-end checks on the public page created from tests/fixtures/motion-demo.html.
 *
 *   node tests/e2e/motion.mjs [slug]
 */
import { BASE, launch, runner } from './lib.mjs';

const slug = process.argv[ 2 ] || 'wp-neco-motion-demo';
const url = `${ BASE }/${ slug }/`;
const t = runner( 'WP-NECO Motion e2e' );
const browser = await launch();

const opacityOf = ( page, selector ) =>
	page.$eval( selector, ( el ) => Number( getComputedStyle( el ).opacity ) );
const classesOf = ( page, selector ) => page.$eval( selector, ( el ) => el.className );

try {
	/* ---------- Normal visitor ---------- */
	const context = await browser.newContext( { viewport: { width: 1280, height: 800 } } );
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );
	await page.goto( url, { waitUntil: 'load' } );

	// Load-triggered split heading: starts hidden, ends visible.
	await page.waitForSelector( 'h1.neco-rv.is-neco-done', { timeout: 8000 } );
	t.check( 'heading: every character visible at the end', await page.$$eval( 'h1 .neco-rv-unit', ( units ) => units.every( ( u ) => getComputedStyle( u ).opacity === '1' ) ), true );
	t.check( 'heading: accessible text kept once', await page.$eval( 'h1 .screen-reader-text', ( el ) => el.textContent ), '文字が順に現れる見出し' );
	t.ok( 'heading: animated copy hidden from screen readers', await page.$( 'h1 > [aria-hidden="true"] .neco-rv-unit' ) );

	await page.waitForSelector( 'p[data-neco-split="chars-inline"].is-neco-done', { timeout: 8000 } );
	t.check( 'typing: last character visible', await page.$eval( 'p[data-neco-split="chars-inline"]', ( p ) => getComputedStyle( [ ...p.querySelectorAll( '.neco-rv-unit' ) ].pop() ).opacity ), '1' );

	// Below the fold: pending in place (hidden) until scrolled into view, then plays.
	t.ok( 'flip: pending before scrolling', ( await classesOf( page, '#neco-flip' ).then( () => page.$eval( '#neco-flip', ( p ) => p.parentElement.className ) ) ).includes( 'is-neco-pending' ) );
	t.check( 'flip: hidden before scrolling', await page.$eval( '#neco-flip', ( p ) => getComputedStyle( p.parentElement ).visibility ), 'hidden' );
	await page.$eval( '#neco-flip', ( el ) => el.scrollIntoView( { block: 'center' } ) );
	await page.waitForFunction( () => document.getElementById( 'neco-flip' ).parentElement.classList.contains( 'is-neco-done' ), null, { timeout: 8000 } );
	t.check( 'flip: visible after scrolling', await page.$eval( '#neco-flip', ( p ) => [ getComputedStyle( p.parentElement ).opacity, getComputedStyle( p.parentElement ).visibility ] ), [ '1', 'visible' ] );
	t.check( 'flip: no transform left at rest', await page.$eval( '#neco-flip', ( p ) => getComputedStyle( p.parentElement ).transform ), 'none' );

	// Stagger: children appear in turn and end visible.
	await page.$eval( '.wp-block-columns.neco-rv', ( el ) => el.scrollIntoView( { block: 'center' } ) );
	await page.waitForSelector( '.wp-block-columns.neco-rv.is-neco-done', { timeout: 8000 } );
	t.check( 'stagger: delays grow per child', await page.$$eval( '.wp-block-columns.neco-rv > .neco-rv-child', ( cols ) => cols.map( ( c ) => c.style.getPropertyValue( '--neco-i' ) ) ), [ '0', '1', '2' ] );
	t.check( 'stagger: children keep their layout display', await page.$$eval( '.wp-block-columns.neco-rv > .neco-rv-child', ( cols ) => cols.map( ( c ) => getComputedStyle( c ).display ) ), [ 'block', 'block', 'block' ] );
	t.check( 'stagger: all children visible', await page.$$eval( '.wp-block-columns.neco-rv > .neco-rv-child', ( cols ) => cols.every( ( c ) => getComputedStyle( c ).opacity === '1' ) ), true );

	// Loop plays only while visible.
	await page.$eval( '#neco-loop', ( el ) => el.scrollIntoView( { block: 'center' } ) );
	await page.waitForSelector( '#neco-loop.is-neco-visible', { timeout: 5000 } );
	t.check( 'loop: animation running while visible', await page.$eval( '#neco-loop', ( el ) => getComputedStyle( el ).animationName ), 'neco-lp-float' );
	await page.evaluate( () => window.scrollTo( 0, 0 ) );
	await page.waitForFunction( () => ! document.getElementById( 'neco-loop' ).classList.contains( 'is-neco-visible' ), null, { timeout: 5000 } );
	t.check( 'loop: stopped when off screen', await page.$eval( '#neco-loop', ( el ) => getComputedStyle( el ).animationName ), 'none' );

	// Hover lift.
	await page.$eval( '#neco-loop', ( el ) => el.scrollIntoView( { block: 'center' } ) );
	await page.hover( '#neco-loop', { force: true } );
	await page.waitForTimeout( 700 );
	t.check( 'hover: lift variable applied', await page.$eval( '#neco-loop', ( el ) => getComputedStyle( el ).getPropertyValue( '--neco-hv-y' ).trim() ), '-6px' );

	// Parallax responds to scroll.
	await page.$eval( '#neco-px', ( el ) => el.scrollIntoView( { block: 'end' } ) );
	await page.waitForTimeout( 300 );
	const pxLow = await page.$eval( '#neco-px', ( el ) => parseFloat( el.style.getPropertyValue( '--neco-px-y' ) ) );
	await page.$eval( '#neco-px', ( el ) => el.scrollIntoView( { block: 'start' } ) );
	await page.waitForTimeout( 300 );
	const pxHigh = await page.$eval( '#neco-px', ( el ) => parseFloat( el.style.getPropertyValue( '--neco-px-y' ) ) );
	t.ok( `parallax: offset changes with scroll (${ pxLow } → ${ pxHigh })`, Number.isFinite( pxLow ) && Number.isFinite( pxHigh ) && pxHigh < pxLow );

	// Static glow needs no script.
	t.ok( 'glow: text shadow applied', ( await page.$eval( 'p.neco-st-glow', ( el ) => getComputedStyle( el ).textShadow ) ) !== 'none' );

	t.check( 'no JavaScript errors', errors, [] );
	await context.close();

	/* ---------- Reduced motion ---------- */
	const reduced = await browser.newContext( { reducedMotion: 'reduce' } );
	const rpage = await reduced.newPage();
	await rpage.goto( url, { waitUntil: 'load' } );
	await rpage.waitForTimeout( 500 );
	t.check( 'reduced: typing (static) never hidden', await opacityOf( rpage, 'p[data-neco-split="chars-inline"]' ), 1 );
	t.ok( 'reduced: typing not split', ! ( await rpage.$( 'p[data-neco-split="chars-inline"] .neco-rv-unit' ) ) );
	await rpage.$eval( '#neco-loop', ( el ) => el.scrollIntoView( { block: 'center' } ) );
	await rpage.waitForTimeout( 500 );
	t.check( 'reduced: loop does not run', await rpage.$eval( '#neco-loop', ( el ) => getComputedStyle( el ).animationName ), 'none' );
	t.check( 'reduced: parallax inactive', await rpage.$eval( '#neco-px', ( el ) => el.style.getPropertyValue( '--neco-px-y' ) ), '' );
	await reduced.close();

	/* ---------- JavaScript off ---------- */
	const nojs = await browser.newContext( { javaScriptEnabled: false } );
	const npage = await nojs.newPage();
	await npage.goto( url, { waitUntil: 'load' } );
	t.check( 'no-js: heading visible', await opacityOf( npage, 'h1' ), 1 );
	t.check( 'no-js: below-fold group visible', await npage.$eval( '#neco-flip', ( p ) => getComputedStyle( p.parentElement ).opacity ), '1' );
	t.check( 'no-js: columns visible', await npage.$$eval( '.wp-block-columns > .wp-block-column', ( cols ) => cols.every( ( c ) => getComputedStyle( c ).opacity === '1' ) ), true );
	await nojs.close();

	/* ---------- Runtime fails to load ---------- */
	const broken = await browser.newContext();
	await broken.route( '**/motion-runtime.js*', ( route ) => route.abort() );
	const bpage = await broken.newPage();
	await bpage.goto( url, { waitUntil: 'load' } );
	t.check( 'runtime blocked: heading visible', await opacityOf( bpage, 'h1' ), 1 );
	t.check( 'runtime blocked: group visible', await bpage.$eval( '#neco-flip', ( p ) => getComputedStyle( p.parentElement ).opacity ), '1' );
	await broken.close();

	/* ---------- Mobile ---------- */
	const mobile = await browser.newContext( { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } );
	const mpage = await mobile.newPage();
	await mpage.goto( url, { waitUntil: 'load' } );
	t.check( 'mobile: no horizontal scroll', await mpage.evaluate( () => document.documentElement.scrollWidth <= window.innerWidth ), true );
	await mobile.close();
} catch ( error ) {
	t.ok( 'suite completed without exception', false );
	throw error;
} finally {
	await browser.close();
	t.done();
}
