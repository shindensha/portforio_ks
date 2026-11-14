// シーンスタジオ with a slider: slide strip (switch, add, duplicate, move, delete), each
// slide has its own layers and background, slider settings, entrance list from the
// standard editor, saving.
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
await page.goto( 'file://' + path.join( here, '..', 'studio.html' ) + '?kind=slider' );
await page.waitForSelector( '.neco-studio .neco-ss__layer' );
const texts = () => page.evaluate( () => [ ...document.querySelectorAll( '.neco-studio__stage .neco-ss__layer' ) ].map( ( l ) => l.textContent ) );
const slideButtons = page.locator( '.neco-studio__slides button', { hasText: /^スライド \d+$/ } );

check( 'slider opens on slide 1', ( await slideButtons.count() ) === 2 && JSON.stringify( await texts() ) === '["一枚目"]' );
const aspect = await page.locator( '.neco-studio__stage .neco-ss__stage' ).evaluate( ( e ) => e.getBoundingClientRect().width / e.getBoundingClientRect().height );
check( 'stage proportion follows the slider height (60vh of a 1440×900 screen)', Math.abs( aspect - 1440 / 540 ) < 0.05, String( aspect ) );
check( 'with nothing selected the slider settings show', ( await page.locator( '[data-panel="slider"]' ).count() ) === 1 );
await slideButtons.nth( 1 ).click();
check( 'slide 2 shows its own layer', JSON.stringify( await texts() ) === '["二枚目"]' );
const bgColor = await page.locator( '.neco-studio__stage .neco-scene__bg.is-active' ).evaluate( ( e ) => getComputedStyle( e ).backgroundColor );
check( 'and its own background', bgColor === 'rgb(51, 170, 51)', bgColor );

// Edit slide 2's layer: slide 1 is unchanged.
await page.locator( '.neco-ss__layer' ).first().click();
await page.getByLabel( '左右の位置（%）' ).fill( '60' );
await slideButtons.nth( 0 ).click();
await page.locator( '.neco-ss__layer' ).first().click();
check( 'slide 1 keeps its own position', Number( await page.getByLabel( '左右の位置（%）' ).inputValue() ) === 10 );

// Entrances from the standard editor.
const options = await page.locator( '[data-panel="layer"] select' ).filter( { has: page.locator( 'option[value="bounce-in"]' ) } ).first().locator( 'option' ).count();
check( 'many entrances to choose from (standard editor ones included)', options >= 70, String( options ) );

// Add, duplicate, move, delete slides.
await page.locator( '.neco-studio__stage .neco-ss__stage' ).click( { position: { x: 5, y: 5 } } );
await page.getByRole( 'button', { name: 'スライドを追加' } ).click();
check( 'add → 3 slides, the new one selected after slide 1', ( await slideButtons.count() ) === 3 && ( await page.locator( '.neco-studio__slides button[aria-pressed="true"]' ).innerText() ) === 'スライド 2' && ( await texts() )[ 0 ].includes( 'スライド 3 の見出し' ) );
await page.getByRole( 'button', { name: 'このスライドを複製' } ).click();
check( 'duplicate → 4 slides', ( await slideButtons.count() ) === 4 );
await page.getByRole( 'button', { name: '← 前へ移動' } ).click();
check( 'move to the front', ( await page.locator( '.neco-studio__slides button[aria-pressed="true"]' ).innerText() ) === 'スライド 2' );
await page.getByRole( 'button', { name: 'このスライドを削除' } ).click();
check( 'delete → 3 slides', ( await slideButtons.count() ) === 3 );

// Settings.
await page.locator( '.neco-studio__stage .neco-ss__stage' ).click( { position: { x: 5, y: 5 } } );
await page.getByLabel( '切り替え方' ).selectOption( 'flip' );
await page.getByLabel( '高さ（PC）' ).selectOption( '100svh' );
const aspect2 = await page.locator( '.neco-studio__stage .neco-ss__stage' ).evaluate( ( e ) => e.getBoundingClientRect().width / e.getBoundingClientRect().height );
check( 'changing the height changes the stage proportion', Math.abs( aspect2 - 1.6 ) < 0.05, String( aspect2 ) );

await page.getByRole( 'button', { name: '保存', exact: true } ).click();
await page.waitForTimeout( 300 );
const saved = await page.evaluate( () => window.studioRequests.filter( ( r ) => r.method === 'POST' ).pop()?.body?.data );
check( 'save sends a slider with 3 slides and the settings', saved?.kind === 'slider' && saved.slides.length === 3 && saved.slider.transition === 'flip' && saved.slider.height === '100svh', JSON.stringify( saved?.slider ) );
check( 'slide 2 of the original kept x 60 % on save', saved.slides.some( ( sl ) => sl.layers.some( ( l ) => l.id === 'b' && l.pc.x === 60 ) ) );
check( 'no studio errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
