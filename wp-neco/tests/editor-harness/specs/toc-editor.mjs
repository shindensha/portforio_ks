// 目次 in the editor: the preview lists the headings of the page (core and WP-NECO headings,
// nested, H4 only with a deeper setting, neco-toc-exclude left out) and follows edits; the
// settings save as attributes and the block saves no markup (server-rendered).
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [
	[ 'neco/toc', {} ],
	[ 'core/heading', { level: 2, content: 'ねこの種類' } ],
	[ 'core/heading', { level: 3, content: '長毛種' } ],
	[ 'core/heading', { level: 4, content: 'ペルシャ' } ],
	[ 'neco/heading', { level: 2, content: 'ごはん' } ],
	[ 'core/heading', { level: 2, content: '広告', className: 'neco-toc-exclude' } ],
	[ 'core/group', {}, [ [ 'core/heading', { level: 2, content: 'まとめ' } ] ] ],
] );
const preview = () => page.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-toc .neco-toc__item' ) ].map( ( li ) => li.textContent.trim() ) );
check( 'preview: H2/H3 incl. WP-NECO heading and nested group, excluded left out', ( await preview() ).join( '/' ) === 'ねこの種類/長毛種/ごはん/まとめ', JSON.stringify( await preview() ) );
const indent = await page.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-toc .neco-toc__item' ) ].map( ( li ) => parseFloat( getComputedStyle( li ).paddingInlineStart ) ) );
check( 'preview: H3 indented', indent[ 1 ] > indent[ 0 ] && indent[ 2 ] === indent[ 0 ], JSON.stringify( indent ) );

await page.evaluate( () => {
	const h = window.harness;
	const list = h.select( 'core/block-editor' ).getBlocks();
	h.dispatch( 'core/block-editor' ).updateBlockAttributes( list[ 1 ].clientId, { content: 'ねこの種類と性格' } );
	h.dispatch( 'core/block-editor' ).selectBlock( list[ 0 ].clientId );
} );
await page.waitForTimeout( 300 );
check( 'preview follows heading edits', ( await preview() )[ 0 ] === 'ねこの種類と性格' );
const hint = page.getByRole( 'button', { name: 'わかった' } );
if ( await hint.count() ) {
	await hint.first().click();
}
await page.getByLabel( '表示する見出し' ).selectOption( '4' );
await page.getByLabel( '番号を付ける' ).check();
await page.waitForTimeout( 300 );
check( 'deeper setting adds H4, numbered', ( await preview() ).join( '/' ) === '1. ねこの種類と性格/1-1. 長毛種/1-1-1. ペルシャ/2. ごはん/3. まとめ', JSON.stringify( await preview() ) );
await page.getByLabel( '開閉できるようにする' ).uncheck();
await page.waitForTimeout( 200 );
check( '"最初は開いておく" hidden when not collapsible', ( await page.getByLabel( '最初は開いておく' ).count() ) === 0 );
const list = await blocks( page );
const toc = list.find( ( b ) => b.name === 'neco/toc' );
check( 'attributes saved', toc.attributes.maxLevel === 4 && toc.attributes.numbered === true && toc.attributes.collapsible === false, JSON.stringify( toc.attributes ) );
const saved = await page.evaluate( () => window.harness.serialize( window.harness.select( 'core/block-editor' ).getBlocks().slice( 0, 1 ) ) );
check( 'saves a comment only (server-rendered)', /^<!-- wp:neco\/toc \{[^}]*\} \/-->$/.test( saved.trim() ), saved );
check( 'no editor errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
