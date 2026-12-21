// The fourth set in the editor: 見出し付きの囲み枠 (label typed in the block, shape / line / color /
// icon from the sidebar, saved as inner blocks only), the 模様・重ねる層 of a hero slide (classes
// only when chosen, so slides saved before stay valid) and the 投稿カード 見せ方 (a list or text
// layout drops to one column).
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [
	[ 'neco/caption-box', {}, [ [ 'core/paragraph', { content: '枠の中の本文' } ] ] ],
	[ 'neco/hero', {}, [ [ 'neco/hero-slide', {} ] ] ],
	[ 'neco/post-cards', { columns: 3 } ],
] );
const select = ( id ) => page.evaluate( ( n ) => {
	const h = window.harness;
	const all = h.select( 'core/block-editor' ).getBlocks();
	const pick = n === 'slide' ? all[ 1 ].innerBlocks[ 0 ] : all[ n ];
	h.dispatch( 'core/block-editor' ).selectBlock( pick.clientId );
}, id );
const reparse = ( markup ) => page.evaluate( ( m ) => {
	const out = [];
	const walk = ( list ) => list.forEach( ( b ) => {
		if ( b.name.startsWith( 'neco/' ) ) {
			out.push( b.isValid );
		}
		walk( b.innerBlocks );
	} );
	walk( window.harness.parse( m ) );
	return out;
}, markup );
const save = ( n ) => page.evaluate( ( i ) => window.harness.serialize( window.harness.select( 'core/block-editor' ).getBlocks()[ i ] ), n );
const openPanel = async ( title ) => {
	const btn = page.locator( '.components-panel__body-toggle', { hasText: title } );
	if ( ( await btn.getAttribute( 'aria-expanded' ) ) === 'false' ) {
		await btn.click();
		await page.waitForTimeout( 150 );
	}
};

// ---- 囲み枠 ----
const caption = page.locator( '.wp-block-neco-caption-box' );
check( 'caption: shows the default label and the band design', ( await caption.locator( '.neco-caption__label' ).innerText() ) === 'ポイント' && ( await caption.getAttribute( 'class' ) ).includes( 'is-design-band' ) );
await caption.locator( '.neco-caption__label' ).click();
await page.keyboard.press( 'End' );
await page.keyboard.type( '（大事）' );
await select( 0 );
await page.waitForTimeout( 200 );
await page.getByLabel( '形', { exact: true } ).selectOption( 'legend' );
await page.getByLabel( '線の種類' ).selectOption( 'dashed' );
await page.getByLabel( '色', { exact: true } ).selectOption( 'green' );
await page.getByLabel( '見出しのアイコン' ).selectOption( 'info' );
await page.waitForTimeout( 200 );
let attrs = ( await blocks( page ) )[ 0 ].attributes;
check( 'caption: label typed in the block, options from the sidebar', attrs.label === 'ポイント（大事）' && attrs.design === 'legend' && attrs.line === 'dashed' && attrs.tone === 'green' && attrs.icon === 'info', JSON.stringify( attrs ) );
check( 'caption: the canvas follows the options', ( await caption.getAttribute( 'class' ) ).includes( 'neco-caption is-design-legend is-line-dashed is-tone-green has-icon is-icon-info' ), await caption.getAttribute( 'class' ) );
await page.getByLabel( '形', { exact: true } ).selectOption( 'simple' );
await page.waitForTimeout( 150 );
check( 'caption: no line choice for the background-only design', ( await page.getByLabel( '線の種類' ).count() ) === 0 );
let saved = await save( 0 );
check( 'caption: saved as attributes and inner blocks only', saved.startsWith( '<!-- wp:neco/caption-box {"label":"ポイント（大事）","design":"simple","line":"dashed","tone":"green","icon":"info"} -->' ) && saved.includes( '枠の中の本文' ) && ! saved.includes( 'neco-caption__label' ), saved );
check( 'caption: saved markup parses back valid', ( await reparse( saved ) ).every( Boolean ) );

// ---- ヒーローの模様・重ねる層 ----
const before = await save( 1 );
check( 'slide: nothing new in a slide without decoration', ! /has-pat-|has-layer|is-filter-|--neco-pat|--neco-layer/.test( before ), before );
check( 'slide: an undecorated slide parses back valid (slides saved before keep working)', ( await reparse( before ) ).every( Boolean ) );
await select( 'slide' );
await page.waitForTimeout( 200 );
await openPanel( '模様・重ねる層' );
await page.getByLabel( '模様', { exact: true } ).selectOption( 'dots' );
await page.waitForTimeout( 200 );
const slide = page.locator( '.wp-block-neco-hero-slide, .neco-hero-slide' ).first();
check( 'slide: the pattern shows in the canvas', ( await slide.getAttribute( 'class' ) ).includes( 'has-pat-dots' ), await slide.getAttribute( 'class' ) );
const pat = await page.evaluate( () => getComputedStyle( document.querySelector( '.neco-hero-slide.has-pat-dots' ), '::after' ).backgroundImage );
check( 'slide: the pattern is drawn', pat.includes( 'radial-gradient' ), pat );
const after = await save( 1 );
check( 'slide: saved with the pattern class and its settings', after.includes( 'has-pat-dots' ) && after.includes( '--neco-pat-c:#ffffff' ) && after.includes( '"pattern":"dots"' ), after.slice( 0, 600 ) );
check( 'slide: decorated slide parses back valid', ( await reparse( after ) ).every( Boolean ) );

// ---- 投稿カードの見せ方 ----
await select( 2 );
await page.waitForTimeout( 200 );
await openPanel( 'カード' );
await page.getByLabel( '見せ方' ).selectOption( 'list' );
await page.waitForTimeout( 200 );
attrs = ( await blocks( page ) )[ 2 ].attributes;
check( 'cards: list layout chosen, three columns drop to one', attrs.layout === 'list' && attrs.columns === 1, JSON.stringify( { layout: attrs.layout, columns: attrs.columns } ) );
check( 'cards: 「続きを読む」 text can be set', ( await page.getByLabel( '「続きを読む」の文字' ).count() ) === 1 );

check( 'no errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
