// ギャラリー: each layout looks different (masonry columns, grid rows, one-row slider with
// exactly the chosen number per view and previous / next), with a description of each. 動き: the design bar position does
// not follow a block while an effect plays on it.
import { open, check } from '../lib.mjs';

const img = ( h, c ) => 'data:image/svg+xml;utf8,' + encodeURIComponent( `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="${ h }"><rect width="400" height="${ h }" fill="${ c }"/></svg>` );
const images = [ [ 300, '#e44' ], [ 520, '#4a4' ], [ 240, '#44e' ], [ 420, '#ea4' ], [ 350, '#a4e' ], [ 280, '#4ae' ] ].map( ( [ h, c ], i ) => ( { id: i + 1, url: img( h, c ), alt: '', width: 400, height: h } ) );
const shape = ( page ) =>
	page.evaluate( () => {
		const list = document.querySelector( '.is-root-container .neco-gallery__list' ).getBoundingClientRect();
		const items = [ ...document.querySelectorAll( '.is-root-container .neco-gallery__item' ) ].map( ( e ) => e.getBoundingClientRect() );
		return { tops: items.map( ( r ) => Math.round( r.top - list.top ) ), lefts: items.map( ( r ) => Math.round( r.left - list.left ) ), right: Math.round( list.right ), lastLeft: Math.round( items[ items.length - 1 ].left ), visibleWidth: Math.round( list.width ), itemW: Math.round( items[ 0 ].width ) };
	} );
const results = {};
for ( const layout of [ 'masonry', 'grid', 'slider' ] ) {
	const { browser, page, errors } = await open( [ [ 'neco/gallery', { images, layout, columns: 3 } ] ] );
	await page.evaluate( () => {
		const h = window.harness;
		h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
	} );
	await page.waitForTimeout( 400 );
	results[ layout ] = await shape( page );
	results[ layout ].help = await page.locator( '.harness-sidebar' ).innerText();
	if ( layout === 'slider' ) {
		const r = results.slider;
		// One row of exactly three images per view (no peek unless chosen).
		check( '横スライド: one row, exactly three images per view', r.lefts.every( ( x, i ) => i === 0 || x > r.lefts[ i - 1 ] ) && Math.abs( r.lefts[ 3 ] - r.visibleWidth ) <= 16 && r.itemW * 3 < r.visibleWidth && r.itemW * 3 > r.visibleWidth - 40, JSON.stringify( r ) );
		const scroll = () => page.locator( '.is-root-container .neco-gallery__list' ).evaluate( ( e ) => e.scrollLeft );
		await page.locator( '.is-root-container .neco-gallery__next' ).click();
		await page.waitForTimeout( 700 );
		check( '横スライド: 「次の画像」 scrolls the row', ( await scroll() ) > 100, String( await scroll() ) );
		check( '横スライド: describes itself', results.slider.help.includes( '横スライド：1行に並べ' ) && results.slider.help.includes( '一度に見せる枚数（PC）' ) );
	}
	check( `${ layout }: no editor errors`, errors.length === 0, errors.join( ' | ' ) );
	await browser.close();
}
const m = results.masonry;
const g = results.grid;
check( '石積み: columns packed (second item is under the first, not beside)', m.lefts[ 1 ] === m.lefts[ 0 ] && m.tops[ 1 ] > 0, JSON.stringify( m ) );
check( 'グリッド: rows lined up (first three in one row)', g.tops[ 0 ] === g.tops[ 1 ] && g.tops[ 1 ] === g.tops[ 2 ] && g.tops[ 3 ] > g.tops[ 0 ], JSON.stringify( g ) );
check( 'the three layouts differ', JSON.stringify( m.tops ) !== JSON.stringify( g.tops ) );
check( '石積み / グリッド describe themselves', m.help.includes( '石積み：' ) && g.help.includes( 'グリッド：' ) );

// Design bar position while an effect plays.
{
	const { browser, page } = await open( [] );
	const r = await page.evaluate( async () => {
		const el = document.createElement( 'div' );
		el.style.cssText = 'position:absolute;top:300px;left:200px;width:200px;height:100px;background:#ccc';
		document.body.appendChild( el );
		const still = window.steadyRect( el ).top;
		el.animate( [ { transform: 'translateY(0)' }, { transform: 'translateY(120px)' } ], { duration: 2000, fill: 'both' } ).currentTime = 1000;
		const moving = el.getBoundingClientRect().top;
		const steady = window.steadyRect( el ).top;
		el.classList.add( 'is-neco-armed' );
		el.style.transform = 'translateY(80px)';
		return { still, moving, steady, armed: window.steadyRect( el ).top };
	} );
	check( 'while the block animates, the bar keeps the block\'s resting place', Math.round( r.moving ) !== Math.round( r.still ) && Math.round( r.steady ) === Math.round( r.still ) && Math.round( r.armed ) === Math.round( r.still ), JSON.stringify( r ) );
	await browser.close();
}
