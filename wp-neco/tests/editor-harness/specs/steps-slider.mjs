// ステップ: the number beside the title follows the shown step (PC, one step at a time).
// スライダー: full width — the slider and its images are full width, also inside a section.
import { open, check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const root = path.resolve( here, '../../..' );

// Saved markup of a steps block with three steps, from the editor itself.
const { browser: eb, page: ep } = await open( [] );
const markup = await ep.evaluate( () => {
	const h = window.harness;
	const step = ( title ) => h.createBlock( 'neco/step', { title }, [ h.createBlock( 'core/paragraph', { content: title + 'の説明' } ) ] );
	const html = h.serialize( [ h.createBlock( 'neco/steps', { showNumbers: true, showProgress: true }, [ step( '申し込む' ), step( '確認する' ), step( '完了' ) ] ) ] );
	return html.replace( /<!--[\s\S]*?-->/g, '' );
} );
await eb.close();
const dir = mkdtempSync( path.join( tmpdir(), 'neco-steps-' ) );
const file = path.join( dir, 'steps.html' );
writeFileSync(
	file,
	`<!doctype html><html><head><meta charset="utf-8"><style>${ readFileSync( path.join( root, 'plugin/build/blocks/steps/style-index.css' ), 'utf8' ) }</style></head><body>${ markup }<script src="file://${ path.join( here, '..', 'dist', 'front-steps.js' ) }"></script></body></html>`
);
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
{
	const page = await browser.newPage( { viewport: { width: 1280, height: 800 } } );
	const errors = [];
	page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await page.goto( 'file://' + file );
	await page.waitForSelector( '.wp-block-neco-steps.is-neco-ready', { timeout: 5000 } ).catch( () => {} );
	const number = () =>
		page.evaluate( () => {
			const shown = [ ...document.querySelectorAll( '.wp-block-neco-step' ) ].find( ( s ) => ! s.hidden );
			return shown ? getComputedStyle( shown.querySelector( '.neco-step__title' ), '::before' ).content.replace( /"/g, '' ) + ':' + shown.querySelector( '.neco-step__title' ).textContent : 'none';
		} );
	check( 'steps run on the page (one step shown)', await page.evaluate( () => document.querySelectorAll( '.wp-block-neco-step:not([hidden])' ).length === 1 ) );
	check( 'first step shows 1', ( await number() ) === '1:申し込む', await number() );
	await page.locator( '.neco-steps__progress button' ).nth( 1 ).click();
	check( 'clicking 2 in the list shows 2', ( await number() ) === '2:確認する', await number() );
	await page.locator( '.neco-steps__progress button' ).nth( 2 ).click();
	check( 'clicking 3 shows 3', ( await number() ) === '3:完了', await number() );
	await page.locator( '.neco-steps__prev' ).click();
	check( '「前へ」 shows 2 again', ( await number() ) === '2:確認する', await number() );
	check( 'no page errors (steps)', errors.length === 0, errors.join( ' | ' ) );
	await page.close();
}

// Slider at full width, in the content and inside a section.
{
	const css = [ 'slider', 'section' ].map( ( b ) => readFileSync( path.join( root, `plugin/build/blocks/${ b }/style-index.css` ), 'utf8' ) ).join( '\n' );
	const IMG = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='400'%3E%3Crect width='600' height='400' fill='%23e44'/%3E%3C/svg%3E";
	const slider = ( align, resized = '' ) => `<div class="wp-block-neco-slider ${ align }" style="--neco-slider-per-view:1;--neco-slider-per-view-mobile:1;--neco-slider-gap:16px"><div class="neco-slider__track">
<div class="wp-block-group neco-slide"><figure class="wp-block-image size-large ${ resized }"><img src="${ IMG }" alt="" width="600" height="400" ${ resized ? 'style="width:300px"' : '' }/></figure></div>
<div class="wp-block-group neco-slide"><figure class="wp-block-image"><img src="${ IMG }" alt=""/></figure></div></div></div>`;
	const wp = `:root{--wp--style--global--content-size:760px;--wp--style--global--wide-size:1200px} body{margin:0} img{max-width:100%;height:auto}
.has-global-padding{padding-left:24px;padding-right:24px} .has-global-padding>.alignfull{margin-left:-24px;margin-right:-24px}
.is-layout-constrained>:where(:not(.alignleft):not(.alignright):not(.alignfull)){max-width:var(--wp--style--global--content-size);margin-left:auto!important;margin-right:auto!important}
.is-layout-constrained>.alignwide{max-width:var(--wp--style--global--wide-size)} .wp-block-image{margin:0 0 1em}`;
	const page = await browser.newPage( { viewport: { width: 1366, height: 800 } } );
	const measure = async ( html ) => {
		await page.setContent( `<style>${ wp }${ css }</style>${ html }` );
		return page.evaluate( () => {
			const s = document.querySelector( '.wp-block-neco-slider' ).getBoundingClientRect();
			const i = document.querySelector( '.neco-slide img' ).getBoundingClientRect();
			return { left: Math.round( s.left ), width: Math.round( s.width ), img: Math.round( i.width ), imgLeft: Math.round( i.left ) };
		} );
	};
	let r = await measure( `<main class="is-layout-constrained has-global-padding">${ slider( 'alignfull' ) }</main>` );
	check( 'full-width slider in the content: slider and image span the screen', r.left === 0 && r.width === 1366 && r.img === 1366, JSON.stringify( r ) );
	r = await measure( `<main class="is-layout-constrained has-global-padding"><section class="wp-block-neco-section alignfull"><div class="neco-section__inner">${ slider( 'alignfull' ) }</div></section></main>` );
	check( 'full-width slider inside a section: full screen width too', r.left === 0 && r.width === 1366 && r.img === 1366, JSON.stringify( r ) );
	r = await measure( `<main class="is-layout-constrained has-global-padding"><section class="wp-block-neco-section alignfull"><div class="neco-section__inner">${ slider( 'alignwide' ) }</div></section></main>` );
	check( 'wide slider inside a section: wide width, centred', r.width === 1200 && r.left === 83, JSON.stringify( r ) );
	await page.setViewportSize( { width: 1980, height: 900 } );
	r = await measure( `<style>:root{--wp--style--global--content-size:85vw}</style><main class="is-layout-constrained has-global-padding"><section class="wp-block-neco-section"><div class="neco-section__inner">${ slider( 'alignfull' ) }</div></section></main>` );
	check( '1980px, full-width slider in a section that is not full width: whole screen', r.left === 0 && r.width === 1980 && r.img === 1980, JSON.stringify( r ) );
	await page.setViewportSize( { width: 1366, height: 800 } );
	r = await measure( `<main class="is-layout-constrained has-global-padding">${ slider( 'alignfull', 'is-resized' ) }</main>` );
	check( 'an image given its own width keeps it', r.img === 300, JSON.stringify( r ) );
	await page.close();
}
await browser.close();
