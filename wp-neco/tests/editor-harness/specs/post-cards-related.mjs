// 投稿カード 「何を表示するか → 関連記事」: choosing it shows how related posts are chosen and the
// filling switch, hides the category and order (they do not apply), and saves as attributes.
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [ [ 'neco/post-cards', {} ] ] );
await page.evaluate( () => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
} );
await page.waitForTimeout( 300 );
const hint = page.getByRole( 'button', { name: 'わかった' } );
if ( await hint.count() ) {
	await hint.first().click();
}
check( 'latest: category and order offered', ( await page.getByRole( 'combobox', { name: 'カテゴリー', exact: true } ).count() ) === 1 && ( await page.getByRole( 'combobox', { name: '並び順', exact: true } ).count() ) === 1 && ( await page.getByLabel( '関連の決め方' ).count() ) === 0 );
await page.getByLabel( '何を表示するか' ).selectOption( 'related' );
await page.waitForTimeout( 200 );
check( 'related: its settings shown, category and order hidden', ( await page.getByLabel( '関連の決め方' ).count() ) === 1 && ( await page.getByLabel( '足りないときは新しい記事で埋める' ).count() ) === 1 && ( await page.getByRole( 'combobox', { name: 'カテゴリー', exact: true } ).count() ) === 0 && ( await page.getByRole( 'combobox', { name: '並び順', exact: true } ).count() ) === 0 );
await page.getByLabel( '関連の決め方' ).selectOption( 'tag' );
await page.getByLabel( '足りないときは新しい記事で埋める' ).uncheck();
await page.waitForTimeout( 150 );
const attrs = ( await blocks( page ) )[ 0 ].attributes;
check( 'attributes saved', attrs.source === 'related' && attrs.relatedBy === 'tag' && attrs.relatedFill === false, JSON.stringify( attrs ) );
check( 'no editor errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
