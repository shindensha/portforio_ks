// シェアボタン in the editor: the preview shows the chosen services in order; services are turned
// on and off and moved in the sidebar; the look is saved; the block saves no markup.
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [ [ 'neco/share-buttons', {} ] ] );
const shown = () => page.evaluate( () => [ ...document.querySelectorAll( '.wp-block-neco-share-buttons .neco-share__button' ) ].map( ( b ) => b.className.replace( /.*is-/, '' ) ) );
check( 'preview: five services in the default order', ( await shown() ).join( ',' ) === 'x,facebook,hatena,line,copy', JSON.stringify( await shown() ) );
check( 'preview: title shown', ( await page.locator( '.wp-block-neco-share-buttons .neco-share__title' ).innerText() ).includes( 'この記事をシェアする' ) );
await page.evaluate( () => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
} );
await page.waitForTimeout( 200 );
const hint = page.getByRole( 'button', { name: 'わかった' } );
if ( await hint.count() ) {
	await hint.first().click();
}
await page.getByLabel( 'Facebook' ).uncheck();
await page.waitForTimeout( 150 );
check( 'turning a service off removes it', ( await shown() ).join( ',' ) === 'x,hatena,line,copy', JSON.stringify( await shown() ) );
await page.locator( '.neco-share-editor__row', { hasText: 'LINE' } ).getByRole( 'button', { name: '前へ' } ).click();
await page.waitForTimeout( 150 );
check( 'moving a service changes the order', ( await shown() ).join( ',' ) === 'x,line,hatena,copy', JSON.stringify( await shown() ) );
await page.getByLabel( 'Facebook' ).check();
await page.waitForTimeout( 150 );
check( 'turned on again at its place', ( await shown() ).join( ',' ) === 'x,facebook,line,hatena,copy', JSON.stringify( await shown() ) );
await page.getByLabel( '見た目' ).selectOption( 'icon' );
await page.waitForTimeout( 200 );
const look = await page.evaluate( () => {
	const box = document.querySelector( '.wp-block-neco-share-buttons' );
	const label = box.querySelector( '.neco-share__label' );
	const btn = box.querySelector( '.neco-share__button' ).getBoundingClientRect();
	return { style: box.dataset.shareStyle, labelW: label.getBoundingClientRect().width, round: Math.abs( btn.width - btn.height ) < 2 };
} );
check( 'icon look: round buttons, labels only for screen readers', look.style === 'icon' && look.labelW <= 1 && look.round, JSON.stringify( look ) );
const attrs = ( await blocks( page ) )[ 0 ].attributes;
check( 'attributes saved', attrs.shareStyle === 'icon' && attrs.services.join( ',' ) === 'x,facebook,line,hatena,copy', JSON.stringify( attrs ) );
const saved = await page.evaluate( () => window.harness.serialize( window.harness.select( 'core/block-editor' ).getBlocks() ) );
check( 'saves a comment only (server-rendered)', /^<!-- wp:neco\/share-buttons \{[^}]*\} \/-->$/.test( saved.trim() ), saved );
check( 'no editor errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
