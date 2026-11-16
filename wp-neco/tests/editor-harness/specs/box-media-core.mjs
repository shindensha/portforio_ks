// "枠の中の画像をそろえる" on standard blocks: a グリッド (core/group) of card groups with
// portrait / landscape images gets equal frames from the block sidebar; the setting is an
// attribute only (saved HTML unchanged, the server adds the class when rendering).
import { open, blocks, check } from '../lib.mjs';

const svg = ( w, h, c ) => 'data:image/svg+xml;utf8,' + encodeURIComponent( `<svg xmlns="http://www.w3.org/2000/svg" width="${ w }" height="${ h }"><rect width="${ w }" height="${ h }" fill="${ c }"/></svg>` );
const groupCard = ( url ) => [ 'core/group', { className: 'is-style-neco-card' }, [ [ 'core/image', { url } ], [ 'core/heading', { content: 'カード' } ], [ 'core/paragraph', { content: '本文の説明です。' } ] ] ];
const { browser, page, errors } = await open(
	[ [ 'core/group', { layout: { type: 'grid' } }, [ groupCard( svg( 800, 450, '#d33' ) ), groupCard( svg( 400, 900, '#3a3' ) ), groupCard( svg( 600, 600, '#33d' ) ) ] ] ],
	{ width: 1200 }
);
const frames = () =>
	page.evaluate( () =>
		[ ...document.querySelectorAll( '.block-editor-block-list__layout img' ) ].map( ( img ) => {
			const r = img.getBoundingClientRect();
			const cs = getComputedStyle( img );
			return { w: Math.round( r.width ), h: Math.round( r.height ), fit: cs.objectFit, bg: cs.backgroundColor };
		} )
	);
await page.evaluate( () => {
	const h = window.harness;
	const b = h.select( 'core/block-editor' ).getBlocks()[ 0 ];
	h.dispatch( 'core/block-editor' ).selectBlock( b.clientId );
} );
await page.waitForTimeout( 300 );
const before = await frames();
check( 'before: the images keep their own shapes', new Set( before.map( ( x ) => x.h ) ).size === 3, JSON.stringify( before ) );
const panel = page.getByRole( 'button', { name: '枠の中の画像をそろえる' } );
check( 'the grid (group) has the panel in its sidebar', ( await panel.count() ) === 1 );
await panel.click();
await page.getByLabel( '画像の大きさをそろえる' ).check();
await page.waitForTimeout( 300 );
let attrs = ( await blocks( page ) )[ 0 ].attributes;
check( 'saved as necoBoxMedia', attrs.necoBoxMedia?.on === true, JSON.stringify( attrs.necoBoxMedia ) );
let f = await frames();
check( 'on: equal 4:3 frames with the whole image', f.every( ( x ) => x.fit === 'contain' && Math.abs( x.h - x.w * 0.75 ) <= 2 ) && Math.max( ...f.map( ( x ) => x.h ) ) - Math.min( ...f.map( ( x ) => x.h ) ) <= 2, JSON.stringify( f ) );
await page.getByLabel( '画像の縦横比' ).selectOption( '1/1' );
await page.getByLabel( '画像の収め方' ).selectOption( 'cover' );
await page.waitForTimeout( 300 );
f = await frames();
check( '1:1 and cover', f.every( ( x ) => x.fit === 'cover' && Math.abs( x.h - x.w ) <= 2 ), JSON.stringify( f ) );
await page.getByLabel( '画像の収め方' ).selectOption( 'contain' );
await page.locator( '.neco-box-media-panel__bg button[aria-label]' ).first().click().catch( () => {} );
await page.waitForTimeout( 200 );
attrs = ( await blocks( page ) )[ 0 ].attributes;
check( 'settings saved', attrs.necoBoxMedia.ratio === '1/1' && attrs.necoBoxMedia.fit === 'contain', JSON.stringify( attrs.necoBoxMedia ) );
await page.getByLabel( '画像の大きさをそろえる' ).uncheck();
await page.waitForTimeout( 300 );
attrs = ( await blocks( page ) )[ 0 ].attributes;
f = await frames();
check( 'off: attribute removed and images back to their shapes', attrs.necoBoxMedia === undefined && new Set( f.map( ( x ) => x.h ) ).size === 3, JSON.stringify( [ attrs.necoBoxMedia, f ] ) );
check( 'no errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
