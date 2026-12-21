// カード「隣のカードと高さをそろえる」. Editor: the switch on one card sets every card of the row
// (not cards elsewhere), the cards of a container aligned to the centre become as tall as the
// tallest, saved markup valid (cards without the setting unchanged). Public page: in a 横並び
// group (centred by default), a container (centre) and カラム (centred vertically) the cards
// are the same height and start at the same top; without the setting they are not.
import { open, blocks, check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const LONG = '長い説明文です。'.repeat( 14 );
const card = ( text ) => [ 'neco/card', { mediaRatio: 'auto' }, [ [ 'core/heading', { content: '見出し' } ], [ 'core/paragraph', { content: text } ] ] ];
const { browser, page, errors } = await open( [
	[ 'neco/container', { mode: 'flex', flexDirection: 'row', flexWrap: false, alignItems: 'center' }, [ card( '短い' ), card( LONG ), card( '中くらいの説明文です。中くらいの説明文です。' ) ] ],
	card( '別の場所のカード' ),
] );
// Heights of the cards of the first row of the container (a flex row centred vertically).
const heights = () => page.evaluate( () => {
	const cards = [ ...document.querySelectorAll( '.wp-block-neco-container .wp-block-neco-card' ) ];
	const top = Math.round( cards[ 0 ].getBoundingClientRect().top );
	return cards.filter( ( c ) => Math.abs( c.getBoundingClientRect().top - top ) < 40 ).map( ( c ) => Math.round( c.getBoundingClientRect().height ) );
} );
const before = await heights();
check( 'canvas without the setting: the cards differ in height (reproduces the problem)', new Set( before ).size > 1, JSON.stringify( before ) );
await page.evaluate( () => {
	const h = window.harness;
	const container = h.select( 'core/block-editor' ).getBlocks()[ 0 ];
	h.dispatch( 'core/block-editor' ).selectBlock( container.innerBlocks[ 0 ].clientId );
} );
await page.waitForTimeout( 300 );
const hint = page.getByRole( 'button', { name: 'わかった' } );
if ( await hint.count() ) {
	await hint.first().click();
}
await page.getByLabel( '隣のカードと高さをそろえる' ).check();
await page.waitForTimeout( 300 );
const list = await blocks( page );
const flags = list[ 0 ].innerBlocks.map( ( b ) => b.attributes.equalHeight );
check( 'the switch on one card sets every card of the row', JSON.stringify( flags ) === '[true,true,true]', JSON.stringify( flags ) );
check( 'a card elsewhere is not changed', ! list[ 1 ].attributes.equalHeight );
const after = await heights();
check( 'canvas: the cards are now the same height', new Set( after ).size === 1 && after[ 0 ] >= Math.max( ...before ), JSON.stringify( after ) );
const saved = await page.evaluate( () => {
	const h = window.harness;
	const html = h.serialize( h.select( 'core/block-editor' ).getBlocks() );
	return { html, valid: h.parse( html ).every( ( b ) => b.isValid && b.innerBlocks.every( ( i ) => i.isValid ) ) };
} );
check( 'saved: class on the row\'s cards only, markup valid', ( saved.html.match( /is-equal-height/g ) || [] ).length === 3 && saved.valid, saved.html.slice( 0, 400 ) );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();

// Public page.
const css = [ 'node_modules/@wordpress/block-library/build-style/style.css', 'packages/blocks/card/style.css', 'packages/blocks/container/style.css' ].map( ( f ) => readFileSync( path.join( root, f ), 'utf8' ) ).join( '\n' );
const cardHtml = ( text, on ) => `<div class="wp-block-neco-card is-layout-vertical${ on ? ' is-equal-height' : '' }"><h3>見出し</h3><p>${ text }</p><div class="wp-block-buttons"><div class="wp-block-button"><a class="wp-block-button__link">詳しく</a></div></div></div>`;
const three = ( on, wrap = ( c ) => c ) => [ '短い', LONG, '中くらいの説明文です。' ].map( ( t ) => wrap( cardHtml( t, on ) ) ).join( '' );
const rows = ( on ) => `
<div id="row-${ on }" class="wp-block-group is-layout-flex" style="display:flex;flex-wrap:nowrap;align-items:center;gap:20px;margin-bottom:40px">${ three( on ) }</div>
<div id="cont-${ on }" class="wp-block-neco-container is-mode-grid is-align-center" style="--neco-cols-base:repeat(3,minmax(0,1fr));margin-bottom:40px">${ three( on ) }</div>
<div id="cols-${ on }" class="wp-block-columns are-vertically-aligned-center is-layout-flex" style="gap:20px;margin-bottom:40px">${ three( on, ( c ) => `<div class="wp-block-column is-vertically-aligned-center">${ c }</div>` ) }</div>`;
const file = path.join( mkdtempSync( path.join( tmpdir(), 'neco-card-eq-' ) ), 'page.html' );
writeFileSync( file, `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>body{margin:0;padding:20px;font-family:sans-serif;width:1000px}${ css }</style></head><body>${ rows( false ) }${ rows( true ) }</body></html>` );
const front = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const p = await front.newPage( { viewport: { width: 1100, height: 900 } } );
await p.goto( 'file://' + file );
const measure = ( id ) => p.evaluate( ( id ) => [ ...document.querySelectorAll( `#${ id } .wp-block-neco-card` ) ].map( ( c ) => {
	const r = c.getBoundingClientRect();
	const b = c.querySelector( '.wp-block-buttons' ).getBoundingClientRect();
	return { top: Math.round( r.top ), h: Math.round( r.height ), btn: Math.round( b.bottom ) };
} ), id );
for ( const [ id, name ] of [ [ 'row', '横並び（中央そろえ）' ], [ 'cont', 'コンテナ（中央）' ], [ 'cols', 'カラム（縦中央）' ] ] ) {
	const off = await measure( `${ id }-false` );
	const on = await measure( `${ id }-true` );
	const same = ( list, key ) => new Set( list.map( ( c ) => c[ key ] ) ).size === 1;
	if ( id !== 'cont' ) {
		// (A grid container already fills its cells, so its cards match even without it.)
		check( `${ name }: without the setting the heights differ`, ! same( off, 'h' ), JSON.stringify( off ) );
	}
		// (Without it a grid card overflows its cell by its 2px border; with it the card fits.)
	check( `${ name }: with it same height, same top, buttons line up at the bottom`, same( on, 'h' ) && same( on, 'top' ) && same( on, 'btn' ) && on[ 0 ].h >= Math.max( ...off.map( ( c ) => c.h ) ) - 2, JSON.stringify( on ) );
}
await front.close();
