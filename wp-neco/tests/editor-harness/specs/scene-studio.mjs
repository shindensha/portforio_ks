// シーンスタジオ: the editor itself — drag a layer left / right and resize it, phone
// positions, add an image layer, background image, timeline (seek, bar drag), undo, keyboard
// nudge and saving.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const page = await browser.newPage( { viewport: { width: 1500, height: 1000 } } );
const errors = [];
page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
page.on( 'console', ( m ) => m.type() === 'error' && ! /DevTools|Download the React/.test( m.text() ) && errors.push( m.text() ) );
await page.goto( 'file://' + path.join( here, '..', 'studio.html' ) );
await page.waitForSelector( '.neco-studio .neco-ss__layer' );

const stage = page.locator( '.neco-studio__stage .neco-ss__stage' );
const layerBox = async ( id ) => {
	const s = await stage.boundingBox();
	const l = await page.locator( `.neco-ss__layer[data-layer="${ id }"]` ).boundingBox();
	return { x: ( ( l.x - s.x ) / s.width ) * 100, y: ( ( l.y - s.y ) / s.height ) * 100, w: ( l.width / s.width ) * 100, abs: l, stage: s };
};
const lastSave = () => page.evaluate( () => window.studioRequests.filter( ( r ) => r.method === 'POST' ).pop() );
const near = ( a, b, d = 1.5 ) => Math.abs( a - b ) <= d;

check( 'studio opens with the scene title', ( await page.locator( '.neco-studio__title input' ).inputValue() ) === 'テストのシーン' );
const bg = await page.locator( '.neco-studio__stage .neco-scene__bg.is-active img' ).boundingBox();
const st = await stage.boundingBox();
check( 'background image fills the stage', bg && near( bg.width, st.width, 2 ) && near( bg.height, st.height, 2 ), JSON.stringify( { bg, st } ) );

// Drag the heading to the right half.
let b = await layerBox( 'title' );
await page.mouse.move( b.abs.x + 20, b.abs.y + 10 );
await page.mouse.down();
await page.mouse.move( b.abs.x + 20 + b.stage.width * 0.25, b.abs.y + 10, { steps: 6 } );
await page.mouse.move( b.abs.x + 20 + b.stage.width * 0.45, b.abs.y + 10, { steps: 6 } );
await page.mouse.up();
b = await layerBox( 'title' );
check( 'dragging moves the heading to the right (x 10 → 55 %)', near( b.x, 55, 1.5 ) && near( b.y, 20, 1 ), JSON.stringify( { x: b.x, y: b.y } ) );
check( 'the panel shows the new position', near( Number( await page.getByLabel( '左右の位置（%）' ).inputValue() ), 55, 1 ) );

// Resize with the right handle.
const handle = await page.locator( '.neco-ss__layer.is-selected .neco-ss__resize' ).boundingBox();
await page.mouse.move( handle.x + handle.width / 2, handle.y + handle.height / 2 );
await page.mouse.down();
await page.mouse.move( handle.x - b.stage.width * 0.1, handle.y + 5, { steps: 6 } );
await page.mouse.up();
b = await layerBox( 'title' );
check( 'the right handle changes the width (40 → 30 %)', near( b.w, 30, 1.5 ), JSON.stringify( b.w ) );

// Numbers and the align buttons.
await page.getByRole( 'button', { name: '右端' } ).click();
b = await layerBox( 'title' );
check( '「右端」 puts it at the right edge', near( b.x + b.w, 100, 1 ), JSON.stringify( b ) );
await page.getByLabel( '左右の位置（%）' ).fill( '5' );
b = await layerBox( 'title' );
check( 'typing a number moves it (x 5 %)', near( b.x, 5, 0.6 ) );

// Keyboard nudge (stage focused, not a field).
await page.locator( '.neco-studio__layers h2' ).click();
await page.keyboard.press( 'Shift+ArrowRight' );
b = await layerBox( 'title' );
check( 'Shift + → nudges by 5 %', near( b.x, 10, 0.6 ), JSON.stringify( b.x ) );

// Undo.
await page.keyboard.press( 'Control+z' );
b = await layerBox( 'title' );
check( 'Ctrl+Z undoes the last change', near( b.x, 5, 0.6 ), JSON.stringify( b.x ) );

// Phone: own position, PC unchanged.
await page.getByRole( 'button', { name: 'スマホ', exact: true } ).click();
await page.getByLabel( '左右の位置（%）' ).fill( '20' );
b = await layerBox( 'title' );
check( 'phone view: own position (x 20 %)', near( b.x, 20, 0.8 ), JSON.stringify( b.x ) );
await page.getByRole( 'button', { name: 'PC', exact: true } ).click();
b = await layerBox( 'title' );
check( 'PC position is kept (x 5 %)', near( b.x, 5, 0.6 ), JSON.stringify( b.x ) );

// Timeline: a layer that comes in at 70 % is faint at 50 % and shown at 80 %.
const ghost = () => page.locator( '.neco-ss__layer[data-layer="late"]' ).evaluate( ( e ) => e.classList.contains( 'is-ghost' ) );
await page.locator( '.neco-studio-timeline__ruler' ).click( { position: { x: 10, y: 10 } } );
check( 'clicking the timeline moves the position (near 0 %)', /^[0-3]%$/.test( ( await page.locator( '.neco-studio-timeline__now' ).innerText() ).trim() ) );
check( 'the late text is only an outline before 70 %', await ghost() );
const ruler = await page.locator( '.neco-studio-timeline__ruler' ).boundingBox();
await page.mouse.click( ruler.x + ruler.width * 0.85, ruler.y + 10 );
check( 'and shown at 85 %', ! ( await ghost() ) );

// Drag the late text's bar earlier (70 → about 30 %).
const bar = await page.locator( '.neco-studio-timeline__bar[data-layer="late"]' ).boundingBox();
await page.mouse.move( bar.x + bar.width / 2, bar.y + bar.height / 2 );
await page.mouse.down();
await page.mouse.move( bar.x + bar.width / 2 - ruler.width * 0.2, bar.y + bar.height / 2, { steps: 5 } );
await page.mouse.move( bar.x + bar.width / 2 - ruler.width * 0.4, bar.y + bar.height / 2, { steps: 5 } );
await page.mouse.up();
const at = Number( await page.getByLabel( '始まる位置（%）' ).first().inputValue() );
check( 'dragging a timeline bar moves the entrance (≈30 %)', near( at, 30, 3 ), String( at ) );

// Add an image layer with a URL.
await page.getByRole( 'button', { name: '画像', exact: true } ).click();
const url = await page.evaluate( () => window.studioImage( '#3a3' ) );
await page.getByLabel( '画像のURL' ).first().fill( url );
const added = await page.locator( '.neco-studio__stage .neco-ss__layer.is-type-image img' ).count();
check( 'a new image layer shows its image on the stage', added === 1 );

// Scene settings: add a background image at 60 %.
await page.locator( '.neco-studio__stage .neco-ss__stage' ).click( { position: { x: 5, y: 5 } } );
await page.getByRole( 'button', { name: '背景を追加' } ).click();
const bgUrl = await page.evaluate( () => window.studioImage( '#33d' ) );
await page.locator( '.neco-studio-bg[data-bg="1"]' ).getByLabel( '画像のURL' ).first().fill( bgUrl );
await page.locator( '.neco-studio-bg[data-bg="1"]' ).getByRole( 'slider', { name: '切り替える位置（%）' } ).fill( '60' );
await page.mouse.click( ruler.x + ruler.width * 0.7, ruler.y + 10 );
const activeSrc = await page.locator( '.neco-studio__stage .neco-scene__bg.is-active img' ).getAttribute( 'src' );
check( 'the second background is shown after its switch point', activeSrc === bgUrl );
check( 'the timeline shows two background markers', ( await page.locator( '.neco-studio-timeline__marker' ).count() ) === 2 );

// Save.
await page.locator( '.neco-studio__title input' ).fill( '保存のテスト' );
await page.getByRole( 'button', { name: '保存', exact: true } ).click();
await page.waitForTimeout( 300 );
const saved = await lastSave();
const title = saved?.body?.data?.layers?.find( ( l ) => l.id === 'title' );
check( 'save sends title and scene data', saved?.body?.title === '保存のテスト' && saved.body.data.layers.length === 3 && saved.body.data.backgrounds.length === 2, JSON.stringify( saved?.body?.title ) );
check( 'saved positions: PC x 5 %, phone x 20 %, width 30 %', near( title.pc.x, 5, 0.6 ) && near( title.sp.x, 20, 0.6 ) && near( title.pc.w, 30, 1.5 ), JSON.stringify( title ) );
check( '「保存しました」 is shown', ( await page.locator( '.neco-studio__status' ).innerText() ).includes( '保存しました' ) );
check( 'no studio errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
