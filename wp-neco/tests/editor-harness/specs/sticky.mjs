// スティッキー: the effect sticks inside WP-NECO containers on the page (they clip instead of
// being scroll boxes), the toggle works in the editor (preview class, offset) and warns
// when the block has no room to stay.
import { open, blocks, check } from '../lib.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const css = [ 'section', 'shaped-cover', 'split-cover', 'hero', 'card' ]
	.map( ( b ) => readFileSync( path.join( root, `plugin/build/blocks/${ b }/style-index.css` ), 'utf8' ) )
	.join( '\n' ) + readFileSync( path.join( root, 'plugin/modules/motion/assets/core.css' ), 'utf8' );

const { browser, page, errors } = await open(
	[
		[ 'core/paragraph', { content: '先頭' } ],
		[ 'core/group', {}, [ [ 'core/paragraph', { content: 'ひとりだけ' } ] ] ],
		[ 'core/paragraph', { content: '最後' } ],
		[ 'core/group', {}, [ [ 'core/paragraph', { content: 'A' } ], [ 'core/paragraph', { content: 'B' } ] ] ],
	],
	{ query: '?tool=scroll' }
);

// Public page: a sticky block inside each container stays at the top while scrolling.
for ( const cls of [ 'wp-block-neco-section', 'wp-block-neco-shaped-cover', 'wp-block-neco-split-cover', 'wp-block-neco-hero', 'wp-block-neco-card' ] ) {
	const p = await browser.newPage( { viewport: { width: 1200, height: 700 } } );
	await p.setContent( `<style>${ css } body{margin:0}</style>
<div class="${ cls }" style="height:2400px;display:block"><h2 id="s" class="neco-sc-sticky" style="margin:0;--neco-sticky-offset:20px">sticky</h2><div style="height:1800px"></div></div><div style="height:2000px"></div>` );
	await p.evaluate( () => scrollTo( 0, 700 ) );
	await p.waitForTimeout( 50 );
	const top = await p.$eval( '#s', ( e ) => Math.round( e.getBoundingClientRect().top ) );
	check( `public page: sticky works inside ${ cls }`, Math.abs( top - 20 ) <= 1, `top=${ top }` );
	await p.close();
}

const select = ( i, inner = null ) =>
	page.evaluate( ( [ i, inner ] ) => {
		const h = window.harness;
		const list = h.select( 'core/block-editor' ).getBlocks();
		const b = inner === null ? list[ i ] : list[ i ].innerBlocks[ inner ];
		h.dispatch( 'core/block-editor' ).selectBlock( b.clientId );
		return b.clientId;
	}, [ i, inner ] );
const toggle = () => page.getByRole( 'checkbox', { name: 'スクロールしても画面に留める（スティッキー）' } );

// A block alone in its parent: the toggle works and warns that it has no room.
const lonely = await select( 1, 0 );
await page.waitForTimeout( 200 );
await toggle().check();
await page.waitForTimeout( 200 );
let fx = ( await blocks( page ) )[ 1 ].innerBlocks[ 0 ].attributes.necoFx;
check( 'toggle turns sticky on', Boolean( fx?.anim?.some( ( a ) => a.effect === 'scroll.sticky' ) ), JSON.stringify( fx ) );
check( 'toggle stays on', await toggle().isChecked() );
check( 'warning when the block is alone in its parent', ( await page.locator( '.harness-tool .components-notice', { hasText: '留まる余地がありません' } ).count() ) === 1 );
const el = page.locator( `#block-${ lonely }` );
check( 'editor canvas previews it (position: sticky)', ( await el.evaluate( ( e ) => getComputedStyle( e ).position ) ) === 'sticky' );
await page.getByRole( 'slider', { name: '上からの位置（px）' } ).fill( '60' );
await page.waitForTimeout( 200 );
fx = ( await blocks( page ) )[ 1 ].innerBlocks[ 0 ].attributes.necoFx;
check( 'offset is saved', fx.anim.find( ( a ) => a.effect === 'scroll.sticky' ).params.offset === '60px', JSON.stringify( fx ) );
check( 'editor preview uses the offset', ( await el.evaluate( ( e ) => getComputedStyle( e ).top ) ) === '60px' );
await toggle().uncheck();
await page.waitForTimeout( 200 );
check( 'toggle turns it off again', ! ( await blocks( page ) )[ 1 ].innerBlocks[ 0 ].attributes.necoFx );
check( 'preview removed when off', ( await el.evaluate( ( e ) => getComputedStyle( e ).position ) ) !== 'sticky' );

// A top-level block with blocks after it: no warning.
await select( 0 );
await page.waitForTimeout( 200 );
await toggle().check();
await page.waitForTimeout( 200 );
check( 'no warning for a top-level block', ( await page.locator( '.harness-tool .components-notice' ).count() ) === 0 );

// The last block in its parent gets the softer warning; the first one none.
await select( 3, 1 );
await page.waitForTimeout( 200 );
await toggle().check();
await page.waitForTimeout( 200 );
check( 'last block in its parent: warns that it hardly stays', ( await page.locator( '.harness-tool .components-notice', { hasText: 'ほとんど留まりません' } ).count() ) === 1 );
await select( 3, 0 );
await page.waitForTimeout( 200 );
await toggle().check();
await page.waitForTimeout( 200 );
check( 'first block in its parent: no warning', ( await page.locator( '.harness-tool .components-notice' ).count() ) === 0 );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
