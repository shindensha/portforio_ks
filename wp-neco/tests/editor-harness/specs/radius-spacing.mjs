// 角丸: one handle for all corners (top-left, clear of the "+" inserters); different corners
// in the design bar 「形」. 前のブロックとの余白: every block, also without core's margin setting.
import { open, blocks, check } from '../lib.mjs';

const tall = { spacing: { padding: { top: '80px', bottom: '80px' } }, border: { radius: '8px' } };
const layout = [
	[ 'core/paragraph', { content: 'まえ' } ],
	[ 'core/group', { style: tall }, [ [ 'core/paragraph', { content: 'なか' } ] ] ],
	[ 'core/paragraph', { content: 'あと' } ],
	[ 'core/list', {}, [ [ 'core/list-item', { content: '項目' } ] ] ],
];
const selectPath = ( page, path ) =>
	page.evaluate( ( path ) => {
		const h = window.harness;
		let list = h.select( 'core/block-editor' ).getBlocks();
		let b;
		for ( const i of path ) {
			b = list[ i ];
			list = b.innerBlocks;
		}
		h.dispatch( 'core/block-editor' ).selectBlock( b.clientId );
		return b.clientId;
	}, path );
const handles = ( page ) =>
	page.evaluate( () => [ ...document.querySelectorAll( 'button[data-neco-size]' ) ].map( ( e ) => e.getAttribute( 'data-neco-size' ) ) );
const attrsAt = async ( page, path ) => {
	let list = await blocks( page );
	let b;
	for ( const i of path ) {
		b = list[ i ];
		list = b.innerBlocks;
	}
	return b.attributes;
};
const rect = ( loc ) => loc.boundingBox();
const overlap = ( a, b ) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// ---------------- 角丸 ----------------
{
	const { browser, page, errors } = await open( layout, { query: '?tool=shape' } );
	const id = await selectPath( page, [ 1 ] );
	await page.waitForTimeout( 400 );
	const list = await handles( page );
	check( 'one radius handle (no per-corner handles)', list.filter( ( k ) => k.startsWith( 'radius' ) ).length === 1 && list.includes( 'radius' ), list.join() );
	const handle = page.locator( 'button[data-neco-size="radius"]' );
	const h = await rect( handle );
	const b = await rect( page.locator( `#block-${ id }` ) );
	check( 'the handle sits in the top-left corner', h.x + h.width / 2 - b.x < 60 && h.y + h.height / 2 - b.y < 60, JSON.stringify( { h, b } ) );
	// Hover the block's bottom edge and right side so the "+" inserters appear, then compare.
	await page.mouse.move( b.x + b.width / 2, b.y + b.height + 2 );
	await page.waitForTimeout( 300 );
	const plus = await page.$$eval(
		'.block-editor-inserter__toggle, .block-editor-button-block-appender, .block-list-appender button, .block-editor-block-list__insertion-point-inserter button, .block-editor-default-block-appender__content',
		( els ) => els.map( ( e ) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; } ).filter( ( r ) => r.width > 0 )
	);
	check( 'radius handle does not overlap any "+" button', plus.length > 0 && plus.every( ( p ) => ! overlap( p, h ) ), JSON.stringify( { h, plus } ) );

	// Drag (with Alt too): always one value for the four corners.
	await page.mouse.move( h.x + h.width / 2, h.y + h.height / 2 );
	await page.keyboard.down( 'Alt' );
	await page.mouse.down();
	await page.mouse.move( h.x + h.width / 2 + 20, h.y + h.height / 2, { steps: 6 } );
	await page.mouse.move( h.x + h.width / 2 + 40, h.y + h.height / 2, { steps: 6 } );
	await page.mouse.up();
	await page.keyboard.up( 'Alt' );
	await page.waitForTimeout( 200 );
	let r = ( await attrsAt( page, [ 1 ] ) ).style.border.radius;
	check( 'dragging sets one radius for all corners (also with Alt)', typeof r === 'string' && parseFloat( r ) > 8, JSON.stringify( r ) );

	// 形: 角ごとに変える.
	const corners = page.getByRole( 'checkbox', { name: '角ごとに変える' } );
	await corners.check();
	await page.waitForTimeout( 200 );
	r = ( await attrsAt( page, [ 1 ] ) ).style.border.radius;
	check( '「角ごとに変える」 starts from the current radius on all four corners', r && typeof r === 'object' && new Set( Object.values( r ) ).size === 1 && Object.keys( r ).length === 4, JSON.stringify( r ) );
	await page.getByRole( 'spinbutton', { name: '右下' } ).fill( '40' );
	await page.waitForTimeout( 200 );
	r = ( await attrsAt( page, [ 1 ] ) ).style.border.radius;
	check( 'one corner can differ', r.bottomRight === '40px' && r.topLeft !== '40px', JSON.stringify( r ) );
	const css = await page.locator( `#block-${ id }` ).evaluate( ( e ) => [ getComputedStyle( e ).borderBottomRightRadius, getComputedStyle( e ).borderTopLeftRadius ] );
	check( 'the canvas shows the different corner', css[ 0 ] === '40px' && css[ 1 ] !== '40px', css.join() );
	await corners.uncheck();
	await page.waitForTimeout( 200 );
	r = ( await attrsAt( page, [ 1 ] ) ).style.border.radius;
	check( 'turning it off goes back to one value', typeof r === 'string', JSON.stringify( r ) );
	check( 'no editor errors (radius)', errors.length === 0, errors.join( ' | ' ) );
	await browser.close();
}

// ---------------- 前のブロックとの余白 ----------------
{
	const { browser, page, errors } = await open( layout, { query: '?tool=spacing' } );
	// A block without core's margin setting (the paragraph stand-in has no spacing support).
	const id = await selectPath( page, [ 2 ] );
	await page.waitForTimeout( 400 );
	check( 'block without margin support gets the space-above handle', ( await handles( page ) ).includes( 'marginTop' ) );
	const row = page.locator( '.harness-tool .neco-bar-field', { hasText: '前のブロックとの余白' } );
	check( 'design bar 「余白」 has 「前のブロックとの余白」', ( await row.count() ) === 1 );
	await row.getByRole( 'button', { name: 'L', exact: true } ).click();
	await page.waitForTimeout( 300 );
	let a = await attrsAt( page, [ 2 ] );
	check( 'choosing L stores it in the block size rules (with a stable id)', a.necoSize?.base?.marginTop === 'var:preset|spacing|l' && Boolean( a.necoId ), JSON.stringify( a ) );
	const margin = () => page.locator( `#block-${ id }` ).evaluate( ( e ) => getComputedStyle( e ).marginTop );
	check( 'the canvas shows 40px above the block', ( await margin() ) === '40px', await margin() );

	// Sidebar 「サイズ（WP-NECO）」.
	await page.getByRole( 'button', { name: 'サイズ（WP-NECO）' } ).click();
	const field = page.locator( '.neco-size-panel__row[data-neco-size="marginTop"] input[type="number"]' );
	await field.fill( '32' );
	await field.press( 'Tab' );
	await page.waitForTimeout( 300 );
	a = await attrsAt( page, [ 2 ] );
	check( 'sidebar value is stored', a.necoSize?.base?.marginTop === '32px', JSON.stringify( a.necoSize ) );
	check( 'the canvas shows 32px', ( await margin() ) === '32px', await margin() );

	// Drag the top handle upward: more space.
	const h = await rect( page.locator( 'button[data-neco-size="marginTop"]' ) );
	await page.mouse.move( h.x + h.width / 2, h.y + h.height / 2 );
	await page.mouse.down();
	await page.mouse.move( h.x + h.width / 2, h.y + h.height / 2 - 15, { steps: 5 } );
	await page.mouse.move( h.x + h.width / 2, h.y + h.height / 2 - 31, { steps: 5 } );
	await page.mouse.up();
	await page.waitForTimeout( 300 );
	a = await attrsAt( page, [ 2 ] );
	const after = parseFloat( a.necoSize?.base?.marginTop );
	check( 'dragging the handle up increases the space', after >= 55 && after <= 70, JSON.stringify( a.necoSize ) );

	// 「なし」 removes it.
	await row.getByRole( 'button', { name: 'なし' } ).click();
	await page.waitForTimeout( 300 );
	a = await attrsAt( page, [ 2 ] );
	check( '「なし」 removes the value', ! a.necoSize?.base?.marginTop, JSON.stringify( a.necoSize ) );

	// A block with core's margin setting keeps using it.
	await selectPath( page, [ 1 ] );
	await page.waitForTimeout( 300 );
	await page.locator( '.harness-tool .neco-bar-field', { hasText: '前のブロックとの余白' } ).getByRole( 'button', { name: 'M', exact: true } ).click();
	await page.waitForTimeout( 300 );
	a = await attrsAt( page, [ 1 ] );
	check( 'block with margin support stores core margin.top', a.style?.spacing?.margin?.top === 'var:preset|spacing|m' && ! a.necoSize?.base?.marginTop, JSON.stringify( a.style ) );

	// Blocks laid out by their parent (list items) get no space-above control.
	await selectPath( page, [ 3, 0 ] );
	await page.waitForTimeout( 300 );
	check( 'list items get no space-above handle', ! ( await handles( page ) ).includes( 'marginTop' ) );
	check( 'no editor errors (spacing)', errors.length === 0, errors.join( ' | ' ) );
	await browser.close();
}

// ---------------- public page: the printed rule wins over core's layout spacing ----------------
{
	const { browser, page } = await open( [] );
	await page.setContent( `<style>
.neco-b-abc12345.neco-b-abc12345 { margin-top: 40px; }
:root :where(.is-layout-constrained) > * { margin-block-start: 24px; margin-block-end: 0; }
.wp-container-core-group-is-layout-1 > * { margin-block-start: 8px; }
</style><div class="is-layout-constrained wp-container-core-group-is-layout-1"><p>a</p><p id="t" class="neco-b-abc12345">b</p></div>` );
	const m = await page.$eval( '#t', ( e ) => getComputedStyle( e ).marginTop );
	check( 'public page: the space above wins over core layout gaps', m === '40px', m );
	await browser.close();
}
