// スライダー: slide count (sidebar, toolbar, add button), editing view without sideways
// scrolling, 「横並びで確認」 preview, and the slides-per-view setting.
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [ [ 'neco/slider', { perView: 1 } ] ] );
const slides = async () => ( await blocks( page ) )[ 0 ].innerBlocks.length;
const track = page.locator( '.wp-block-neco-slider .neco-slider__track' );
check( 'template starts with 3 slides', ( await slides() ) === 3 );

// Select the slider block itself.
await page.evaluate( () => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
} );
await page.waitForTimeout( 200 );

// Editing view: no sideways scrolling, every slide inside the block's width.
const layout = await track.evaluate( ( el ) => {
	const box = el.getBoundingClientRect();
	return {
		overflow: el.scrollWidth - el.clientWidth,
		inside: [ ...el.children ].filter( ( c ) => c.classList.contains( 'wp-block' ) ).every( ( c ) => {
			const r = c.getBoundingClientRect();
			return r.left >= box.left - 1 && r.right <= box.right + 1 && r.width > 100;
		} ),
	};
} );
check( 'editing view: no horizontal scroll', layout.overflow <= 1, JSON.stringify( layout ) );
check( 'editing view: all slides visible at once', layout.inside, JSON.stringify( layout ) );

// Sidebar: 「スライドの枚数」.
const countField = page.getByRole( 'spinbutton', { name: 'スライドの枚数' } );
await countField.fill( '5' );
await page.waitForTimeout( 200 );
check( 'sidebar count 5 → 5 slides', ( await slides() ) === 5, String( await slides() ) );
await countField.fill( '2' );
await page.waitForTimeout( 200 );
check( 'sidebar count 2 → 2 slides (removed from the end)', ( await slides() ) === 2, String( await slides() ) );

// Toolbar + / − and the add button under the slides.
await page.getByRole( 'button', { name: 'スライドを追加' } ).first().click();
check( 'toolbar + adds a slide', ( await slides() ) === 3 );
await page.getByRole( 'button', { name: '最後のスライドを削除' } ).click();
check( 'toolbar − removes the last slide', ( await slides() ) === 2 );
await page.locator( '.neco-slider__editor-bar button' ).click();
check( 'add button under the slides adds a slide', ( await slides() ) === 3 );
const newest = ( await blocks( page ) )[ 0 ].innerBlocks[ 2 ];
check( 'new slide is a group with the slide class', newest.name === 'core/group' && /neco-slide/.test( newest.attributes.className || '' ) );

// Preview: the real one-row slider (scrolls sideways with 1 per view).
await page.getByRole( 'button', { name: '横並びで確認' } ).first().click();
await page.waitForTimeout( 200 );
const preview = await track.evaluate( ( el ) => el.scrollWidth - el.clientWidth );
check( 'preview shows the one-row slider', preview > 100, String( preview ) );
await page.getByRole( 'button', { name: '並べて編集' } ).first().click();

// Slides per view (PC) setting exists and is saved as a CSS variable.
await page.getByRole( 'spinbutton', { name: '一度に見せる枚数（PC）' } ).fill( '3' );
await page.waitForTimeout( 200 );
const html = await page.evaluate( () => window.harness.serialize( window.harness.select( 'core/block-editor' ).getBlocks() ) );
check( 'per-view 3 is saved', /--neco-slider-per-view:3/.test( html ), html.slice( 0, 200 ) );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
