// 比較表: column count from the sidebar, toolbar and the 「列を追加」 button.
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [ [ 'neco/compare', {} ] ] );
const columns = async () => ( await blocks( page ) )[ 0 ].innerBlocks;
check( 'template starts with 3 columns', ( await columns() ).length === 3 );
await page.evaluate( () => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
} );
await page.waitForTimeout( 200 );

const field = page.getByRole( 'spinbutton', { name: '列の数' } );
await field.fill( '5' );
await page.waitForTimeout( 200 );
let list = await columns();
check( 'sidebar 5 → 5 columns', list.length === 5, String( list.length ) );
check( 'new columns have heading, price, list and button', list[ 4 ].name === 'neco/compare-column' && list[ 4 ].innerBlocks.map( ( b ) => b.name ).join() === 'core/heading,core/paragraph,core/list,core/buttons', list[ 4 ].innerBlocks.map( ( b ) => b.name ).join() );
await field.fill( '2' );
await page.waitForTimeout( 200 );
list = await columns();
check( 'sidebar 2 → 2 columns (right end removed)', list.length === 2 && list[ 1 ].attributes.highlight === true, String( list.length ) );

await page.getByRole( 'button', { name: '列を追加' } ).first().click();
check( 'toolbar + adds a column', ( await columns() ).length === 3 );
await page.getByRole( 'button', { name: '最後の列を削除' } ).click();
check( 'toolbar − removes a column', ( await columns() ).length === 2 );

const add = page.locator( '.wp-block-neco-compare .neco-compare__add' );
check( '「列を追加」 button shows under the columns', await add.isVisible() );
const pos = await page.evaluate( () => {
	const add = document.querySelector( '.neco-compare__add' ).getBoundingClientRect();
	const col = document.querySelector( '.neco-compare__column' ).getBoundingClientRect();
	return { addTop: add.top, colBottom: col.bottom };
} );
check( 'the button is below the columns, not squeezed beside them', pos.addTop >= pos.colBottom - 1, JSON.stringify( pos ) );
await add.click();
check( 'the button adds a column', ( await columns() ).length === 3 );
const widths = await page.evaluate( () => [ ...document.querySelectorAll( '.neco-compare__column' ) ].map( ( c ) => Math.round( c.getBoundingClientRect().width ) ) );
check( 'columns share the width equally', Math.max( ...widths ) - Math.min( ...widths ) <= 2, widths.join() );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
