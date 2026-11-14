// WP-NECO シーン block in the editor: pick a scene, see it drawn at a chosen position.
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [ [ 'neco/scene', {} ] ] );
await page.evaluate( () => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
} );
await page.waitForTimeout( 400 );
check( 'placeholder offers the scenes and 「新しいシーンを作る」', ( await page.locator( '.neco-scene-block__placeholder select option' ).allTextContents() ).includes( 'テストのシーン' ) && ( await page.getByRole( 'button', { name: '新しいシーンを作る' } ).count() ) > 0 );
await page.locator( '.neco-scene-block__placeholder select' ).selectOption( { label: 'テストのシーン' } );
await page.waitForTimeout( 400 );
check( 'choosing stores the scene id', ( await blocks( page ) )[ 0 ].attributes.sceneId === 1 );
const shown = () => page.evaluate( () => [ ...document.querySelectorAll( '.is-root-container .neco-ss__layer' ) ].map( ( l ) => l.textContent ) );
check( 'the scene is drawn in the editor (at 50 %: first text only)', JSON.stringify( await shown() ) === JSON.stringify( [ '最初から' ] ), JSON.stringify( await shown() ) );
await page.getByRole( 'slider', { name: 'エディターで見せる位置（%）' } ).fill( '80' );
await page.waitForTimeout( 200 );
check( 'moving the preview position shows later layers', ( await shown() ).includes( '後半だけ' ), JSON.stringify( await shown() ) );
const pos = await page.evaluate( () => {
	const stage = document.querySelector( '.is-root-container .neco-ss__stage' ).getBoundingClientRect();
	const l = [ ...document.querySelectorAll( '.is-root-container .neco-ss__layer' ) ].find( ( e ) => e.textContent === '後半だけ' ).getBoundingClientRect();
	return ( l.left - stage.left ) / stage.width;
} );
check( 'layers keep their position in the editor (x 55 %)', Math.abs( pos - 0.55 ) < 0.01, String( pos ) );
check( 'toolbar has 「シーンスタジオで編集」', ( await page.getByRole( 'button', { name: 'シーンスタジオで編集' } ).count() ) > 0 );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
