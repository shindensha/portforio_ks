// コンテナ・ベント: boxes come with content (no empty groups), the number of boxes / cards
// changes from the toolbar, the sidebar and the add button, and more columns add boxes.
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [ [ 'neco/container', {} ] ] );
const kids = async ( i = 0 ) => ( await blocks( page ) )[ i ].innerBlocks;
const select = ( i ) =>
	page.evaluate( ( i ) => {
		const h = window.harness;
		h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ i ].clientId );
	}, i );
let list = await kids();
check( 'container starts with two boxes that already have content', list.length === 2 && list.every( ( g ) => g.name === 'core/group' && g.innerBlocks.length === 1 && g.innerBlocks[ 0 ].name === 'core/paragraph' ), JSON.stringify( list.map( ( g ) => g.innerBlocks.map( ( b ) => b.name ) ) ) );
await select( 0 );
await page.waitForTimeout( 300 );
await page.getByRole( 'spinbutton', { name: '列の数' } ).fill( '3' );
await page.waitForTimeout( 300 );
list = await kids();
check( 'three columns → a third box is added', list.length === 3 && list[ 2 ].innerBlocks.length === 1 );
await page.locator( '.neco-container__add' ).click();
check( '「枠を追加」 adds a box', ( await kids() ).length === 4 );
const addPos = await page.evaluate( () => {
	const add = document.querySelector( '.neco-container__add' ).getBoundingClientRect();
	const box = document.querySelector( '.wp-block-neco-container > .wp-block-group' ).getBoundingClientRect();
	return { add: add.top, box: box.bottom };
} );
check( 'the add button sits under the boxes', addPos.add >= addPos.box - 1, JSON.stringify( addPos ) );
await page.getByRole( 'button', { name: '最後の枠を削除' } ).click();
check( 'toolbar − removes the last box', ( await kids() ).length === 3 );
await page.getByRole( 'spinbutton', { name: '枠の数' } ).fill( '2' );
await page.waitForTimeout( 200 );
check( 'sidebar 「枠の数」 2', ( await kids() ).length === 2 );

// Bento from the block variation.
await page.evaluate( () => {
	const h = window.harness;
	const v = h.variations( 'neco/container' ).find( ( x ) => x.name === 'bento' );
	const block = h.createBlock( 'neco/container', v.attributes, h.fromTemplate( v.innerBlocks ) );
	h.dispatch( 'core/block-editor' ).insertBlocks( [ block ] );
	h.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
} );
await page.waitForTimeout( 400 );
list = await kids( 1 );
check( 'bento has 5 cards, each with a heading and a text (no empty groups)', list.length === 5 && list.every( ( g ) => g.innerBlocks.map( ( b ) => b.name ).join() === 'core/heading,core/paragraph' && /is-style-neco-card/.test( g.attributes.className || '' ) ), JSON.stringify( list.map( ( g ) => g.innerBlocks.map( ( b ) => b.name ) ) ) );
check( 'bento explains its cards in the sidebar', ( await page.getByText( '形 a は1枚目が大きく' ).count() ) === 1 );
await page.getByRole( 'button', { name: 'カードを追加' } ).first().click();
list = await kids( 1 );
check( '「カードを追加」 adds a card with content', list.length === 6 && list[ 5 ].innerBlocks.length === 2 );
const big = await page.evaluate( () => {
	const cards = [ ...document.querySelectorAll( '.wp-block-neco-container.is-bento-a > .wp-block-group' ) ].map( ( c ) => c.getBoundingClientRect() );
	return { first: cards[ 0 ].width, second: cards[ 1 ].width };
} );
check( 'the first bento card is the big one', big.first > big.second * 1.6, JSON.stringify( big ) );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
