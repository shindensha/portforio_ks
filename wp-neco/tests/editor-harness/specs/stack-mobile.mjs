// "スマホでは縦に並べる" on the standard 横並び / グリッド: the panel shows for side-by-side
// groups only, the setting is an attribute, and on a phone-wide screen the boxes stack while
// PC keeps them side by side.
import { open, blocks, check } from '../lib.mjs';

const card = ( n ) => [ 'core/group', { className: 'is-style-neco-card' }, [ [ 'core/heading', { content: `カード ${ n }` } ], [ 'core/paragraph', { content: '本文の説明です。' } ] ] ];
const { browser, page, errors } = await open(
	[
		[ 'core/group', { layout: { type: 'flex', flexWrap: 'nowrap' } }, [ card( 1 ), card( 2 ) ] ],
		[ 'core/group', { layout: { type: 'grid', columnCount: 2 } }, [ card( 3 ), card( 4 ) ] ],
		[ 'core/group', { layout: { type: 'flex', orientation: 'vertical' } }, [ card( 5 ) ] ],
	],
	{ width: 1200 }
);
await page.addStyleTag( { content: '.is-layout-flex{display:flex;gap:16px}.is-layout-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}' } );
const select = ( i ) => page.evaluate( ( i ) => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ i ].clientId );
}, i );
const panel = () => page.getByRole( 'button', { name: 'スマホでの並び' } ).count();
await select( 2 );
await page.waitForTimeout( 200 );
check( 'a vertical stack has no such setting', ( await panel() ) === 0 );
for ( const i of [ 0, 1 ] ) {
	await select( i );
	await page.waitForTimeout( 200 );
	check( `${ i ? 'grid' : 'row' }: the panel is there`, ( await panel() ) === 1 );
	await page.getByLabel( 'スマホでは縦に並べる' ).check();
	await page.waitForTimeout( 200 );
}
const attrs = ( await blocks( page ) ).map( ( b ) => b.attributes.necoStackMobile );
check( 'saved as necoStackMobile on both', attrs[ 0 ] === true && attrs[ 1 ] === true && attrs[ 2 ] === undefined, JSON.stringify( attrs ) );
const layout = () => page.evaluate( () =>
	[ ...document.querySelectorAll( '.block-editor-block-list__layout > .wp-block.is-layout-flex, .block-editor-block-list__layout > .wp-block.is-layout-grid' ) ].slice( 0, 2 ).map( ( g ) => {
		const [ a, b ] = [ ...g.children ].filter( ( c ) => c.classList.contains( 'wp-block' ) ).map( ( c ) => c.getBoundingClientRect() );
		return { cls: g.className.includes( 'neco-stack-sp' ), sideBySide: Math.abs( a.top - b.top ) < 2 && b.left > a.right - 1, stacked: b.top >= a.bottom - 1 && Math.abs( a.left - b.left ) < 2 };
	} )
);
let l = await layout();
check( 'canvas: the class is on both groups', l.length === 2 && l.every( ( x ) => x.cls ), JSON.stringify( l ) );
check( 'PC: still side by side', l.every( ( x ) => x.sideBySide ), JSON.stringify( l ) );
await page.setViewportSize( { width: 390, height: 900 } );
await page.waitForTimeout( 300 );
l = await layout();
check( 'phone: row and grid stack in one column', l.every( ( x ) => x.stacked ), JSON.stringify( l ) );
await page.setViewportSize( { width: 1200, height: 1000 } );
await select( 0 );
await page.waitForTimeout( 200 );
await page.getByLabel( 'スマホでは縦に並べる' ).uncheck();
await page.waitForTimeout( 200 );
check( 'off: the attribute is removed', ( await blocks( page ) )[ 0 ].attributes.necoStackMobile === undefined );
check( 'no errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
