// ひな形からサイトを作る: the wizard operated with the keyboard only, a connection lost
// while the drafts are created (the server made them, the answer never came), a reload,
// and the retry with the same request id (no page made twice); then cancel / apply.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const page = await browser.newPage( { viewport: { width: 1400, height: 1000 } } );
const errors = [];
page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
page.on( 'console', ( m ) => m.type() === 'error' && ! /DevTools|Download the React|act\(/.test( m.text() ) && errors.push( m.text() ) );
const url = 'file://' + path.join( here, '..', 'site-builder.html' );
await page.goto( url );
await page.evaluate( () => {
	window.localStorage.clear();
	window.sessionStorage.clear();
} );
await page.reload();
await page.waitForSelector( '.neco-sb__template' );

// Keyboard only: focus moves with Tab, buttons are pressed with Enter / Space.
const tabTo = async ( test, limit = 80 ) => {
	for ( let i = 0; i < limit; i++ ) {
		await page.keyboard.press( 'Tab' );
		if ( await page.evaluate( test ) ) {
			return true;
		}
	}
	return false;
};
const focusedText = () => ( document.activeElement?.textContent || '' ).trim();
const button = ( label ) => new Function( `return (document.activeElement?.textContent || '').trim() === ${ JSON.stringify( label ) }` );
const field = ( label ) =>
	new Function(
		`const el = document.activeElement; const id = el && el.id; const l = id && document.querySelector('label[for="' + id + '"]'); return !!l && l.textContent.trim().startsWith(${ JSON.stringify( label ) });`
	);

// Step 1: the full scope (3 pages) chosen with the arrow keys of the radio group.
check( 'step 1 reached the scope radios by Tab', await tabTo( () => document.activeElement?.getAttribute( 'name' ) === 'scope' ) );
await page.keyboard.press( 'ArrowDown' );
check( 'arrow key chooses 3 pages', await page.evaluate( () => document.querySelectorAll( 'input[name="scope"]' )[ 1 ].checked ) );
check( 'Tab reaches 「素材を入れる」', await tabTo( button( '素材を入れる' ) ) );
await page.keyboard.press( 'Enter' );
await page.waitForSelector( '.neco-sb__field' );

// Step 2: only the required texts — the contact way is still missing.
for ( const [ label, value ] of [ [ '店名', '猫と珈琲 こはる' ], [ 'キャッチコピー', '路地裏の、ひと息つける場所。' ], [ '紹介文', '自家焙煎のコーヒーのお店です。' ] ] ) {
	check( `Tab reaches 「${ label }」`, await tabTo( field( label ) ) );
	await page.keyboard.type( value );
}
check( 'the phone sample shows the typed name', ( await page.locator( '.neco-sb-sample.is-phone .neco-sb-sample__bar' ).textContent() ).includes( '猫と珈琲 こはる' ) );
// Leave out the cards (their three texts are required when kept).
check( 'Tab reaches the 「こだわり」 section checkbox', await tabTo( () => document.activeElement?.type === 'checkbox' && document.activeElement.closest( '.components-checkbox-control' )?.textContent.includes( 'こだわり' ) ) );
await page.keyboard.press( 'Space' );
check( 'Tab reaches 「確認する」', await tabTo( button( '確認する' ) ) );
await page.keyboard.press( 'Enter' );
await page.waitForSelector( '.neco-sb__table' );
check( 'missing contact way is listed', ( await page.locator( '.components-notice' ).textContent() ).includes( '予約URL、電話番号、メールアドレスのいずれか' ) );
check( 'build is disabled while something is missing', await page.locator( 'button:has-text("下書きを作成する")' ).isDisabled() );
check( 'Tab reaches the link to the missing field', await tabTo( () => ( document.activeElement?.textContent || '' ).includes( 'を入れる' ) ) );
await page.keyboard.press( 'Enter' );
await page.waitForTimeout( 150 );
check( 'the link focuses the missing field', await page.evaluate( () => document.activeElement?.closest( '.neco-sb__field' )?.textContent.includes( '予約ページのURL' ) ) );
check( 'Tab reaches the phone field', await tabTo( field( '電話番号' ) ) );
await page.keyboard.type( '03-1234-5678' );
check( 'Tab reaches 「確認する」 again', await tabTo( button( '確認する' ) ) );
await page.keyboard.press( 'Enter' );
await page.waitForFunction( () => ! document.querySelector( '.components-notice.is-warning' ) && document.querySelector( '.neco-sb__table' ) );
check( 'plan lists 3 draft pages', ( await page.locator( '.neco-sb__table tbody tr' ).count() ) === 3 );

// The connection drops while the drafts are made.
await page.evaluate( () => ( window.failNext = 'build' ) );
check( 'Tab reaches 「下書きを作成する」', await tabTo( button( '下書きを作成する' ) ) );
await page.keyboard.press( 'Enter' );
await page.waitForSelector( '.components-notice.is-error' );
const firstRequest = await page.evaluate( () => JSON.parse( window.localStorage.getItem( 'neco-site-builder' ) ).request );
check( 'server made 3 pages although the answer was lost', ( await page.evaluate( () => Object.keys( window.sbDb().pages ).length ) ) === 1 && ( await page.evaluate( ( r ) => Object.keys( window.sbDb().pages[ r ] || {} ).length, firstRequest ) ) === 3 );

// Reload (the user closes the tab or refreshes): the confirmation comes back.
await page.reload();
await page.waitForSelector( '.neco-sb__table tbody tr' );
check( 'after reload the confirmation step is shown again (not empty)', ( await page.locator( '.neco-sb__table tbody tr' ).count() ) === 3 );
check( 'same request id kept', ( await page.evaluate( () => JSON.parse( window.localStorage.getItem( 'neco-site-builder' ) ).request ) ) === firstRequest );
check( 'materials kept', ( await page.locator( '.neco-sb-sample.is-pc .neco-sb-sample__bar' ).textContent() ).includes( '猫と珈琲 こはる' ) );
check( 'Tab reaches 「下書きを作成する」 after reload', await tabTo( button( '下書きを作成する' ) ) );
await page.keyboard.press( 'Enter' );
await page.waitForSelector( 'text=下書きを作りました' );
const rows = await page.locator( '.neco-sb__table tbody tr' ).allTextContents();
check( 'retry shows the 3 pages as the continuation', rows.length === 3 && rows.every( ( r ) => r.includes( '前回の続き' ) ), JSON.stringify( rows ) );
check( 'no page made twice', ( await page.evaluate( ( r ) => Object.values( window.sbDb().pages[ r ] ).map( ( p ) => p.id ) , firstRequest ) ).length === 3 && ( await page.evaluate( () => window.sbDb().next ) ) === 103 );

// Cancel keeps an edited draft.
const about = await page.evaluate( ( r ) => window.sbDb().pages[ r ].about.id, firstRequest );
await page.evaluate( ( id ) => window.sbEdit( id ), about );
check( 'Tab reaches 「取り消す」', await tabTo( () => ( document.activeElement?.textContent || '' ).startsWith( '取り消す' ) ) );
await page.keyboard.press( 'Enter' );
await page.waitForSelector( 'text=ページの下書きを削除しました' );
const notice = await page.locator( '.components-notice' ).first().textContent();
check( 'cancel removed 2 unedited drafts and kept the edited one', notice.includes( '2 ページ' ) && notice.includes( '店舗案内' ), notice );
check( 'Tab reaches 「別のサイトを作る」', await tabTo( button( '別のサイトを作る' ) ) );
await page.keyboard.press( 'Enter' );
check( 'restart begins with a new request id', ( await page.evaluate( () => JSON.parse( window.localStorage.getItem( 'neco-site-builder' ) || '{}' ).request ) ) !== firstRequest );

// Apply: publish and menu, explicit choices.
await page.locator( 'button:has-text("素材を入れる")' ).click();
await page.waitForSelector( '.neco-sb__field' );
const fill = async ( label, value ) => page.getByLabel( label, { exact: false } ).first().fill( value );
await fill( '店名', 'テスト店' );
await fill( 'キャッチコピー', 'ようこそ' );
await fill( '紹介文', '紹介' );
await fill( 'メールアドレス', 'shop@example.com' );
await page.locator( '.neco-sb__sections .components-checkbox-control', { hasText: 'こだわり' } ).locator( 'input' ).uncheck();
await page.locator( 'button:has-text("確認する")' ).click();
await page.locator( 'button:has-text("下書きを作成する")' ).click();
await page.waitForSelector( 'text=下書きを作りました' );
check( 'apply is disabled until something is chosen', await page.locator( 'button:has-text("適用する")' ).isDisabled() );
await page.getByLabel( 'ページを公開する' ).check();
await page.getByLabel( '新しいメニューを作る', { exact: false } ).check();
await page.locator( 'button:has-text("適用する")' ).click();
await page.waitForSelector( 'text=適用しました' );
check( 'applied pages are published', ( await page.locator( '.neco-sb__table tbody tr' ).allTextContents() ).every( ( r ) => r.includes( '公開' ) ) );
check( 'menu link shown', await page.locator( 'text=作ったメニューを開く' ).isVisible() );
check( 'no page errors', errors.length === 0, errors.join( '\n' ) );
await browser.close();
