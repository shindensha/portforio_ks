// タブ and ふきだし in the editor. Tabs: only the chosen tab's content shows, the tab bar
// switches, a tab is added, the title is edited in the bar, selecting a block in another tab
// switches to it, the markup is saved. Balloons: a registered person is picked (name and icon
// kept in the block too), the side is changed from the toolbar.
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [
	[ 'neco/tabs', {}, [
		[ 'neco/tab', { title: '新着' }, [ [ 'core/paragraph', { content: '新しい記事の一覧' } ] ] ],
		[ 'neco/tab', { title: '人気' }, [ [ 'core/paragraph', { content: '人気の記事の一覧' } ] ] ],
	] ],
	[ 'neco/balloon', {}, [ [ 'core/paragraph', { content: 'こんにちは' } ] ] ],
] );
const shown = ( text ) => page.evaluate( ( t ) => [ ...document.querySelectorAll( '.wp-block-neco-tab p' ) ].some( ( p ) => p.textContent === t && p.getBoundingClientRect().height > 0 ), text );
check( 'tabs: only the first tab\'s content shows', ( await shown( '新しい記事の一覧' ) ) && ! ( await shown( '人気の記事の一覧' ) ) );
await page.locator( '.wp-block-neco-tabs .neco-tabs__list button[role="tab"]', { hasText: '人気' } ).click();
await page.waitForTimeout( 200 );
check( 'tabs: clicking a tab shows its content', ! ( await shown( '新しい記事の一覧' ) ) && ( await shown( '人気の記事の一覧' ) ) );
await page.getByRole( 'button', { name: 'タブを追加' } ).click();
await page.waitForTimeout( 300 );
let tabs = ( await blocks( page ) )[ 0 ].innerBlocks;
check( 'tabs: a tab is added at the end and opened', tabs.length === 3 && tabs[ 2 ].attributes.title === 'タブ 3' && ! ( await shown( '人気の記事の一覧' ) ), JSON.stringify( tabs.map( ( t ) => t.attributes.title ) ) );
const title = page.locator( '.wp-block-neco-tabs .neco-tabs__list [role="tab"][contenteditable="true"]' );
await title.click();
await page.keyboard.press( 'End' );
await page.keyboard.type( '（よく読まれる）' );
await page.waitForTimeout( 200 );
tabs = ( await blocks( page ) )[ 0 ].innerBlocks;
check( 'tabs: the title is edited in the bar', tabs[ 2 ].attributes.title === 'タブ 3（よく読まれる）', tabs[ 2 ].attributes.title );
await page.evaluate( () => {
	const h = window.harness;
	const first = h.select( 'core/block-editor' ).getBlocks()[ 0 ].innerBlocks[ 0 ].innerBlocks[ 0 ];
	h.dispatch( 'core/block-editor' ).selectBlock( first.clientId );
} );
await page.waitForTimeout( 200 );
check( 'tabs: selecting a block in another tab opens that tab', await shown( '新しい記事の一覧' ) );
const saved = await page.evaluate( () => window.harness.serialize( window.harness.select( 'core/block-editor' ).getBlocks()[ 0 ] ) );
check( 'tabs: saved with the inner tabs and their titles', saved.startsWith( '<!-- wp:neco/tabs -->' ) && saved.includes( '<!-- wp:neco/tab {"title":"人気"} -->' ) && saved.includes( '<!-- wp:neco/tab {"title":"タブ 3（よく読まれる）"} -->' ), saved.slice( 0, 400 ) );

// ---- balloon ----
check( 'balloon: asks for a person', ( await page.locator( '.wp-block-neco-balloon .neco-balloon__name' ).innerText() ).includes( '話す人を選ぶ' ) );
await page.evaluate( () => {
	window.necoSpeakers = { list: [ { id: 'neko', name: 'ねこ先生', image: 5, url: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 8 8%22%3E%3Crect width=%228%22 height=%228%22 fill=%22%23f2c94c%22/%3E%3C/svg%3E', shape: 'circle', position: 'right', color: 'yellow' } ], manage: '' };
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 1 ].clientId );
} );
await page.waitForTimeout( 200 );
const hint = page.getByRole( 'button', { name: 'わかった' } );
if ( await hint.count() ) {
	await hint.first().click();
}
await page.getByRole( 'combobox', { name: '話す人', exact: true } ).selectOption( 'neko' );
await page.waitForTimeout( 200 );
let balloon = ( await blocks( page ) )[ 1 ];
const look = await page.evaluate( () => {
	const b = document.querySelector( '.wp-block-neco-balloon' );
	return { cls: b.className, name: b.querySelector( '.neco-balloon__name' ).textContent, img: !! b.querySelector( 'img.neco-balloon__img' ) };
} );
check( 'balloon: the person\'s name, picture, side and color', look.name === 'ねこ先生' && look.img && look.cls.includes( 'is-right' ) && look.cls.includes( 'is-color-yellow' ), JSON.stringify( look ) );
check( 'balloon: name and picture kept in the block too', balloon.attributes.speaker === 'neko' && balloon.attributes.name === 'ねこ先生' && balloon.attributes.image === 5, JSON.stringify( balloon.attributes ) );
await page.getByRole( 'button', { name: 'アイコンを左に' } ).click();
await page.waitForTimeout( 150 );
balloon = ( await blocks( page ) )[ 1 ];
check( 'balloon: toolbar moves the icon to the left', balloon.attributes.position === 'left' && ( await page.locator( '.wp-block-neco-balloon' ).getAttribute( 'class' ) ).includes( 'is-left' ) );
const savedBalloon = await page.evaluate( () => window.harness.serialize( window.harness.select( 'core/block-editor' ).getBlocks()[ 1 ] ) );
check( 'balloon: saves the words as inner blocks', savedBalloon.includes( 'こんにちは' ) && savedBalloon.trim().endsWith( '<!-- /wp:neco/balloon -->' ) && savedBalloon.startsWith( '<!-- wp:neco/balloon {"speaker":"neko","name":"ねこ先生","image":5,"position":"left"} -->' ), savedBalloon );
check( 'no editor errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
