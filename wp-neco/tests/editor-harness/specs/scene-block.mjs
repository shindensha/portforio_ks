// WP-NECO シーン block in the editor: pick a scene, see it drawn at a chosen position.
import { open, blocks, check } from '../lib.mjs';

const { browser, page, errors } = await open( [ [ 'neco/scene', {} ] ] );
await page.evaluate( () => {
	const h = window.harness;
	h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
} );
await page.waitForTimeout( 400 );
check( 'placeholder offers the scenes and 「新しいシーンを作る」', ( await page.locator( '.neco-scene-block__placeholder select option' ).allTextContents() ).includes( 'テストのシーン（シーン）' ) && ( await page.getByRole( 'button', { name: '新しいシーンを作る' } ).count() ) > 0 );
await page.locator( '.neco-scene-block__placeholder select' ).selectOption( { label: 'テストのシーン（シーン）' } );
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

// The slider variation: lists sliders only, shows a slide, block height and slide choice.
{
	const { browser, page, errors } = await open( [ [ 'neco/scene', { listKind: 'slider', align: 'full' } ] ] );
	await page.evaluate( () => {
		const h = window.harness;
		h.dispatch( 'core/block-editor' ).selectBlock( h.select( 'core/block-editor' ).getBlocks()[ 0 ].clientId );
	} );
	await page.waitForTimeout( 400 );
	const opts = await page.locator( '.neco-scene-block__placeholder select option' ).allTextContents();
	check( 'slider block lists only sliders', opts.includes( 'テストのスライダー（スライダー）' ) && ! opts.some( ( o ) => o.includes( 'テストのシーン' ) ), JSON.stringify( opts ) );
	check( 'placeholder offers 「新しいスライダーを作る」', ( await page.getByRole( 'button', { name: '新しいスライダーを作る' } ).count() ) > 0 );
	await page.locator( '.neco-scene-block__placeholder select' ).selectOption( { label: 'テストのスライダー（スライダー）' } );
	await page.waitForTimeout( 400 );
	const shownText = () => page.evaluate( () => [ ...document.querySelectorAll( '.is-root-container .neco-ss__layer' ) ].map( ( l ) => l.textContent ).join() );
	check( 'the first slide is drawn', ( await shownText() ) === '一枚目' );
	await page.getByLabel( 'エディターで見せるスライド' ).selectOption( { value: '1' } );
	await page.waitForTimeout( 200 );
	check( 'choosing slide 2 draws it', ( await shownText() ) === '二枚目' );
	const ratio = () => page.locator( '.is-root-container .neco-ss__stage' ).evaluate( ( e ) => e.getBoundingClientRect().width / e.getBoundingClientRect().height );
	const r1 = await ratio();
	await page.getByLabel( '高さ（PC）' ).selectOption( '360px' );
	await page.waitForTimeout( 200 );
	const r2 = await ratio();
	check( 'block height overrides the studio height (60vh → 360px)', Math.abs( r1 - 1440 / 540 ) < 0.05 && Math.abs( r2 - 4 ) < 0.05, `${ r1 } → ${ r2 }` );
	check( 'height saved on the block', ( await blocks( page ) )[ 0 ].attributes.height === '360px' );
	check( 'no editor errors (slider block)', errors.length === 0, errors.join( ' | ' ) );
	await browser.close();
}
