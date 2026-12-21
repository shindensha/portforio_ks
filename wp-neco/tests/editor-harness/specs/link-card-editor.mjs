// 「WP-NECO 埋め込み」 link cards in the editor: a site that refuses gives a link with the reason;
// typing a title makes it a card; getting it again (refresh) keeps the typed card when the site
// still refuses; a PDF address gives a file card with its type.
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [ [ 'neco/smart-embed', {} ], [ 'neco/smart-embed', {} ] ] );
const forms = page.locator( '.neco-embed__form' );
await forms.nth( 0 ).locator( 'input' ).fill( 'https://blocked.example.jp/page' );
await forms.nth( 0 ).getByRole( 'button', { name: '埋め込む' } ).click();
await page.waitForTimeout( 300 );
let attrs = ( await blocks( page ) )[ 0 ].attributes;
check( 'refused: shown as a link with the reason', attrs.kind === 'link' && ( await page.locator( '.neco-embed__link-note' ).innerText() ).includes( 'リンク先のサイトが取得を断りました' ), JSON.stringify( attrs ) );
await page.evaluate( () => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
} );
await page.waitForTimeout( 200 );
const hint = page.getByRole( 'button', { name: 'わかった' } );
if ( await hint.count() ) {
	await hint.first().click();
}
await page.getByRole( 'textbox', { name: 'タイトル', exact: true } ).fill( '市の子育て案内' );
await page.getByRole( 'textbox', { name: '説明', exact: true } ).fill( '手で書いた説明' );
await page.waitForTimeout( 200 );
attrs = ( await blocks( page ) )[ 0 ].attributes;
check( 'typing a title makes it a card', attrs.kind === 'card' && attrs.title === '市の子育て案内' && attrs.description === '手で書いた説明' && ( await page.locator( '.wp-block-neco-smart-embed .neco-embed__card .neco-embed__title' ).first().innerText() ) === '市の子育て案内', JSON.stringify( attrs ) );
await page.getByRole( 'button', { name: 'リンク先から取得し直す' } ).click();
await page.waitForTimeout( 300 );
attrs = ( await blocks( page ) )[ 0 ].attributes;
const asked = await page.evaluate( () => window.harness.requests.filter( ( r ) => r.path.includes( 'embed/resolve' ) ).map( ( r ) => r.data.refresh ) );
check( 'getting it again asks past the cache', asked.length === 2 && asked[ 1 ] === true, JSON.stringify( asked ) );
check( 'still refused: the typed card is kept and the user is told', attrs.kind === 'card' && attrs.title === '市の子育て案内' && ( await page.locator( '.components-notice', { hasText: '取得できなかったため、今のカードの内容のままにしました。' } ).count() ) === 1, JSON.stringify( attrs ) );
await forms.nth( 0 ).locator( 'input' ).fill( 'https://www.city.example.lg.jp/files/%E6%A1%88%E5%86%85.pdf' );
await forms.nth( 0 ).getByRole( 'button', { name: '埋め込む' } ).click();
await page.waitForTimeout( 300 );
const pdf = ( await blocks( page ) )[ 1 ].attributes;
check( 'PDF: file card with its type', pdf.kind === 'card' && pdf.fileType === 'PDF' && pdf.title === '案内.pdf' && ( await page.locator( '.neco-embed__file' ).innerText() ) === 'PDF', JSON.stringify( pdf ) );
check( 'no editor errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
