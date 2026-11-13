// 投稿カード: 行数 settings in the editor, and the rendered layout (PC 3×2, phone 1×3).
import { open, blocks, check } from '../lib.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const { browser, page, errors } = await open( [ [ 'neco/post-cards', {} ] ] );
await page.evaluate( () => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
} );
await page.waitForTimeout( 300 );
check( '件数 is shown while 行数 is 0', await page.getByRole( 'spinbutton', { name: '件数' } ).isVisible() );
await page.getByRole( 'spinbutton', { name: '行数（PC）' } ).fill( '2' );
await page.getByRole( 'spinbutton', { name: '行数（スマホ）' } ).fill( '3' );
await page.waitForTimeout( 800 );
const a = ( await blocks( page ) )[ 0 ].attributes;
check( '行数 is saved (PC 2, phone 3)', a.rows === 2 && a.rowsMobile === 3, JSON.stringify( a ) );
check( '件数 is replaced by the 列数 × 行数 note', ( await page.getByRole( 'spinbutton', { name: '件数' } ).count() ) === 0 && ( await page.getByText( '件数は「列数 × 行数」で決まります' ).count() ) === 1 );
const sent = await page.evaluate( () => {
	const list = window.harness.requests.filter( ( r ) => r.path.includes( '/block-renderer/neco/post-cards' ) );
	return list.length ? list[ list.length - 1 ].data.attributes : null;
} );
check( 'preview request carries the rows', sent && Number( sent.rows ) === 2 && Number( sent.rowsMobile ) === 3, JSON.stringify( sent ) );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );

// Rendered markup (render.php with stubs) + the built block CSS.
const out = path.join( mkdtempSync( path.join( tmpdir(), 'neco-cards-' ) ), 'cards.html' );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/blocks-second-half.php' ), out ], { encoding: 'utf8' } );
check( 'render.php checks pass', php.status === 0, php.stdout + php.stderr );
const css = readFileSync( path.join( root, 'plugin/build/blocks/post-cards/style-index.css' ), 'utf8' );
const markup = readFileSync( out, 'utf8' );
for ( const [ width, expected, rowsExpected ] of [ [ 1366, 6, 2 ], [ 390, 3, 3 ] ] ) {
	await page.setViewportSize( { width, height: 1000 } );
	await page.setContent( `<!doctype html><style>${ css }</style>${ markup }` );
	const r = await page.evaluate( () => {
		const items = [ ...document.querySelectorAll( '.neco-post-cards__item' ) ].filter( ( li ) => li.getBoundingClientRect().height > 0 );
		return { visible: items.length, rows: new Set( items.map( ( li ) => Math.round( li.getBoundingClientRect().top ) ) ).size };
	} );
	check( `${ width }px: ${ expected } cards in ${ rowsExpected } rows`, r.visible === expected && r.rows === rowsExpected, JSON.stringify( r ) );
}
await browser.close();
