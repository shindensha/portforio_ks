// グラフ: tables on the page (new WP-NECO tables without an id, and the standard table
// block) are listed, get an id when chosen, and the preview uses the table as edited.
import { open, blocks, check } from '../lib.mjs';

const cell = ( text ) => ( { text } );
const necoData = {
	version: 1,
	cells: [
		[ cell( '月' ), cell( '売上' ) ],
		[ cell( '4月' ), cell( '120' ) ],
		[ cell( '5月' ), cell( '1,200' ) ],
	],
	widths: [ 160, 160 ],
	heights: [ 44, 44, 44 ],
};
const coreRows = ( rows ) => rows.map( ( r ) => ( { cells: r.map( ( content ) => ( { content, tag: 'td' } ) ) } ) );

const { browser, page, errors } = await open( [
	[ 'core/paragraph', { content: '前置き' } ],
	[ 'neco/table', { data: necoData } ],
	[ 'core/group', {}, [ [ 'core/table', { head: coreRows( [ [ '項目', 'A', 'B' ] ] ), body: coreRows( [ [ '春', '1', '2' ], [ '夏', '3', '4' ] ] ) } ] ] ],
	[ 'neco/chart', { source: 'table' } ],
] );
const chart = async () => ( await blocks( page ) ).find( ( b ) => b.name === 'neco/chart' );
await page.evaluate( () => {
	const h = window.harness;
	const c = h.select( 'core/block-editor' ).getBlocks().find( ( b ) => b.name === 'neco/chart' );
	h.dispatch( 'core/block-editor' ).selectBlock( c.clientId );
} );
await page.waitForTimeout( 300 );

const select = page.getByRole( 'combobox', { name: 'テーブル' } );
const options = await select.locator( 'option' ).allTextContents();
check( 'both tables are listed (WP-NECO table without id + table block in a group)', options.length === 3 && options.some( ( o ) => o.startsWith( 'WP-NECO テーブル 1' ) ) && options.some( ( o ) => o.startsWith( '表ブロック 1' ) ), options.join( ' | ' ) );
check( 'no "no table" message', ! options.some( ( o ) => o.includes( 'ありません' ) ) );

// Choose the standard table block.
const coreLabel = options.find( ( o ) => o.startsWith( '表ブロック 1' ) );
await select.selectOption( { label: coreLabel } );
await page.waitForTimeout( 600 );
const all = await blocks( page );
const coreTable = all.find( ( b ) => b.name === 'core/group' ).innerBlocks[ 0 ];
const c1 = await chart();
check( 'choosing a table gives it a necoId and stores it in the chart', /^[a-z][a-z0-9]{7}$/.test( coreTable.attributes.necoId || '' ) && c1.attributes.tableId === coreTable.attributes.necoId, JSON.stringify( { t: coreTable.attributes.necoId, c: c1.attributes.tableId } ) );
check( 'the select now shows the chosen table', ( await select.inputValue() ) === coreTable.attributes.necoId );

const lastPreview = () => page.evaluate( () => {
	const list = window.harness.requests.filter( ( r ) => r.path.includes( '/block-renderer/neco/chart' ) );
	return list.length ? list[ list.length - 1 ].data.attributes : null;
} );
let preview = await lastPreview();
check( 'preview is drawn from the table as edited (before saving)', Boolean( preview?.csv ) && preview.source === 'manual' && preview.csv === '"項目","A","B"\n"春","1","2"\n"夏","3","4"', JSON.stringify( preview ) );

// Range A1:B2.
await page.getByRole( 'textbox', { name: '範囲（任意。例：A1:C6）' } ).fill( 'a1:b2' );
await page.waitForTimeout( 800 );
preview = await lastPreview();
check( 'range narrows the preview data', Boolean( preview?.csv ) && preview.csv === '"項目","A"\n"春","1"', JSON.stringify( preview ) );

// Choose the WP-NECO table: commas inside numbers stay in one cell.
const necoLabel = options.find( ( o ) => o.startsWith( 'WP-NECO テーブル 1' ) );
await page.getByRole( 'textbox', { name: '範囲（任意。例：A1:C6）' } ).fill( '' );
await select.selectOption( { label: necoLabel } );
await page.waitForTimeout( 800 );
preview = await lastPreview();
const necoTable = ( await blocks( page ) ).find( ( b ) => b.name === 'neco/table' );
check( 'WP-NECO table also gets an id when chosen', ( await chart() ).attributes.tableId === necoTable.attributes.necoId && Boolean( necoTable.attributes.necoId ) );
check( 'WP-NECO table preview keeps "1,200" in one cell', Boolean( preview?.csv ) && preview.csv.includes( '"5月","1,200"' ), JSON.stringify( preview ) );

// Saved chart keeps source=table (the preview data is not saved).
const saved = ( await chart() ).attributes;
check( 'saved attributes still point at the table', saved.source === 'table' && ! String( saved.csv ).includes( '1,200' ) );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
