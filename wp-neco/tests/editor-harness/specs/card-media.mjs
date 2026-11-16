// Cards with images of different shapes: "画像全体を見せる" puts the whole image in an equal
// frame (padding around it, chosen color); the container lays cards out by one width (as many
// as fit) and sets the image options of all its cards at once. Saved markup is checked too.
import { open, blocks, check } from '../lib.mjs';

const svg = ( w, h, c ) => 'data:image/svg+xml;utf8,' + encodeURIComponent( `<svg xmlns="http://www.w3.org/2000/svg" width="${ w }" height="${ h }"><rect width="${ w }" height="${ h }" fill="${ c }"/></svg>` );
const card = ( url ) => [ 'neco/card', {}, [ [ 'core/image', { url } ], [ 'core/heading', { content: 'カード' } ], [ 'core/paragraph', { content: '本文の説明です。' } ] ] ];
const { browser, page, errors } = await open(
	[ [ 'neco/container', { ratios: { base: [ 1, 1, 1 ] } }, [ card( svg( 800, 450, '#d33' ) ), card( svg( 400, 900, '#3a3' ) ), card( svg( 600, 600, '#33d' ) ) ] ] ],
	{ width: 1400 }
);
const select = ( path ) =>
	page.evaluate( ( path ) => {
		const h = window.harness;
		let list = h.select( 'core/block-editor' ).getBlocks();
		let b;
		for ( const i of path ) {
			b = list[ i ];
			list = b.innerBlocks;
		}
		h.dispatch( 'core/block-editor' ).selectBlock( b.clientId );
	}, path );
const frames = () =>
	page.evaluate( () =>
		[ ...document.querySelectorAll( '.wp-block-neco-card' ) ].map( ( c ) => {
			const img = c.querySelector( 'img' );
			const r = img.getBoundingClientRect();
			const cs = getComputedStyle( img );
			return { w: Math.round( r.width ), h: Math.round( r.height ), fit: cs.objectFit, bg: cs.backgroundColor, cls: c.className, cardW: Math.round( c.getBoundingClientRect().width ) };
		} )
	);

// One card: whole image with padding.
await select( [ 0, 1 ] );
await page.waitForTimeout( 300 );
await page.getByLabel( '画像の収め方' ).selectOption( 'contain' );
await page.waitForTimeout( 200 );
let f = await frames();
check( 'contain: the tall image sits whole in the 16:9 frame', f[ 1 ].fit === 'contain' && f[ 1 ].cls.includes( 'is-media-contain' ) && Math.abs( f[ 1 ].h - f[ 1 ].w * 9 / 16 ) <= 2, JSON.stringify( f[ 1 ] ) );
await page.getByLabel( '画像の縦横比' ).selectOption( 'auto' );
await page.waitForTimeout( 200 );
f = await frames();
check( 'contain with "元の比率": a 4:3 frame', Math.abs( f[ 1 ].h - f[ 1 ].w * 0.75 ) <= 2, JSON.stringify( f[ 1 ] ) );
await page.locator( '.neco-card__media-bg button[aria-label]' ).first().click().catch( () => {} );
let attrs = ( await blocks( page ) )[ 0 ].innerBlocks[ 1 ].attributes;
check( 'contain is saved on the card', attrs.mediaFit === 'contain' );

// All cards at once from the container.
await select( [ 0 ] );
await page.waitForTimeout( 300 );
await page.getByRole( 'button', { name: '中のカードの画像（まとめて設定）' } ).click();
await page.getByRole( 'button', { name: 'カード 3 枚に反映' } ).click();
await page.waitForTimeout( 300 );
const list = ( await blocks( page ) )[ 0 ].innerBlocks;
check( 'bulk: every card gets 4:3 and "whole image"', list.every( ( c ) => c.attributes.mediaRatio === '4/3' && c.attributes.mediaFit === 'contain' ), JSON.stringify( list.map( ( c ) => c.attributes ) ) );
f = await frames();
check( 'bulk: the three images have equal frames', new Set( f.map( ( x ) => x.h ) ).size === 1, JSON.stringify( f.map( ( x ) => x.h ) ) );
const tops = await page.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-card h2, .wp-block-neco-card h3' ) ].map( ( h ) => Math.round( h.getBoundingClientRect().top ) ) );
check( 'bulk: the headings of the cards line up', new Set( tops ).size === 1, JSON.stringify( tops ) );

// Width-based grid.
await page.getByLabel( 'カードの幅で並べる' ).check();
await page.waitForTimeout( 200 );
await page.getByRole( 'spinbutton', { name: 'カード1枚の幅（px）' } ).fill( '300' );
await page.getByLabel( '行の余りの扱い' ).selectOption( 'center' );
await page.waitForTimeout( 300 );
attrs = ( await blocks( page ) )[ 0 ].attributes;
f = await frames();
check( 'width grid: settings saved', attrs.itemWidth === 300 && attrs.itemFit === 'center', JSON.stringify( attrs ) );
check( 'width grid: every card is 300px wide', f.every( ( x ) => x.cardW === 300 ), JSON.stringify( f.map( ( x ) => x.cardW ) ) );
const pos = await page.evaluate( () => {
	const c = document.querySelector( '.wp-block-neco-container' ).getBoundingClientRect();
	const all = [ ...document.querySelectorAll( '.wp-block-neco-card' ) ].map( ( x ) => x.getBoundingClientRect() );
	// The first row (cards at the same height as the first one).
	const cards = all.filter( ( r ) => Math.abs( r.top - all[ 0 ].top ) < 2 );
	return { left: Math.round( cards[ 0 ].left - c.left ), right: Math.round( c.right - cards[ cards.length - 1 ].right ), perRow: cards.length };
} );
check( 'width grid: centered row', Math.abs( pos.left - pos.right ) <= 2, JSON.stringify( pos ) );
check( 'ratio controls hidden while laying out by width', ( await page.getByRole( 'spinbutton', { name: '列の数' } ).count() ) === 0 );

// Saved markup.
const saved = await page.evaluate( () => window.harness.serialize( window.harness.select( 'core/block-editor' ).getBlocks() ) );
check( 'saved: container has the width grid', saved.includes( 'is-item-width is-items-center' ) && saved.includes( 'repeat(auto-fit, min(100%, 300px))' ), saved.slice( 0, 400 ) );
check( 'saved: cards carry "whole image"', ( saved.match( /is-media-contain/g ) || [] ).length === 3 );
const reparsed = await page.evaluate( ( m ) => {
	const out = [];
	const walk = ( list ) => list.forEach( ( b ) => { if ( b.name.startsWith( 'neco/' ) ) out.push( b.isValid ); walk( b.innerBlocks ); } );
	walk( window.harness.parse( m ) );
	return out;
}, saved );
check( 'saved markup parses back as valid blocks', reparsed.length === 4 && reparsed.every( Boolean ), JSON.stringify( reparsed ) );
// An old card (no new settings) keeps its saved markup.
const old = await page.evaluate( () => {
	const h = window.harness;
	const b = h.createBlock( 'neco/card', { mediaRatio: '16/9' } );
	return h.serialize( [ b ] );
} );
check( 'cards without the new settings save as before', old.includes( 'style="--neco-card-ratio:16 / 9"' ) && ! old.includes( 'is-media-contain' ) );
check( 'no errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
