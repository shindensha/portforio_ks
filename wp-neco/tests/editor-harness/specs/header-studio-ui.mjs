// ヘッダー・フッタースタジオ: the editor screen — fields send the unsaved settings to the
// preview, fields that only matter for a choice appear with it, the menu editor (add, rename,
// pick a page, sub items, order, delete), presets keep the content, device sizes, tabs,
// SNS, undo and saving.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const root = path.resolve( here, '../..' );
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer( async ( req, res ) => {
	const file = path.join( root, decodeURIComponent( new URL( req.url, 'http://x' ).pathname ) );
	try {
		const body = await readFile( file );
		res.writeHead( 200, { 'content-type': types[ path.extname( file ) ] || 'application/octet-stream' } );
		res.end( body );
	} catch {
		res.writeHead( 404 );
		res.end();
	}
} );
await new Promise( ( resolve ) => server.listen( 0, '127.0.0.1', resolve ) );
const base = `http://127.0.0.1:${ server.address().port }/tests/editor-harness/`;

const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const page = await browser.newPage( { viewport: { width: 1500, height: 950 } } );
const errors = [];
page.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
page.on( 'console', ( m ) => m.type() === 'error' && ! /DevTools|Download the React|favicon|Failed to load resource/.test( m.text() ) && errors.push( m.text() ) );
await page.goto( base + 'header-studio.html' );
await page.waitForSelector( '.neco-hstudio__panels' );

const frame = () => page.frames().find( ( f ) => f.url().includes( 'hs-preview.html' ) );
const lastSent = async () => {
	await page.waitForTimeout( 450 );
	return frame().evaluate( () => window.got.filter( ( m ) => m.type === 'neco-hs-update' ).pop()?.settings );
};
const panel = async ( title ) => {
	const button = page.locator( '.components-panel__body-toggle', { hasText: title } );
	if ( ( await button.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await button.click();
	}
};
const range = async ( label, value ) => {
	const input = page.getByRole( 'spinbutton', { name: label } );
	await input.fill( String( value ) );
	await input.press( 'Tab' );
};

check( 'studio opens with the preview frame', !! frame() );
const src = await page.locator( '.neco-hstudio-preview iframe' ).getAttribute( 'src' );
check( 'preview opens the page with the preview switch', src.includes( 'hs-preview.html?neco_hs_preview=1' ), src );
let sent = await lastSent();
check( 'preview gets the settings when it is ready', sent && sent.header.height === 80 );
check( 'hint: theme header is shown until switched on', ( await page.locator( '.neco-hstudio__hint' ).textContent() ).includes( 'このヘッダーを使う' ) );
check( 'save is disabled without changes', await page.getByRole( 'button', { name: '保存済み' } ).isDisabled() );

// Switch on and change the bar.
await page.getByLabel( 'このヘッダーを使う' ).check();
await range( '高さ（PC）（px）', 96 );
await page.getByRole( 'radio', { name: 'ロゴ中央', exact: true } ).click();
sent = await lastSent();
check( 'switch, range and choice go to the preview', sent.header.enabled === true && sent.header.height === 96 && sent.header.layout === 'logo-center', JSON.stringify( { e: sent.header.enabled, h: sent.header.height, l: sent.header.layout } ) );
check( 'save is enabled after a change', await page.getByRole( 'button', { name: '保存する' } ).isEnabled() );

// Colors after scrolling sit with the bar colors; the preview shows that state.
check( 'scrolled colors are in the bar section', ( await page.locator( '.neco-hstudio-subhead', { hasText: 'スクロールした後の色' } ).count() ) === 1 );
await page.locator( '.neco-hstudio-color', { hasText: 'スクロールした後の背景色' } ).locator( '.neco-hstudio-color__text' ).fill( '#222222' );
await page.waitForTimeout( 500 );
const scrolledMsg = await frame().evaluate( () => window.got.filter( ( m ) => m.type === 'neco-hs-state' ).pop() );
check( 'preview switches to the scrolled look', scrolledMsg?.state === 'scrolled' && ( await page.locator( '.neco-hstudio-preview__state' ).count() ) === 1, JSON.stringify( scrolledMsg ) );
await page.getByRole( 'button', { name: 'ページの一番上の見た目に戻す' } ).click();
await page.waitForTimeout( 300 );
const topMsg = await frame().evaluate( () => window.got.filter( ( m ) => m.type === 'neco-hs-state' ).pop() );
check( 'back to the top look', topMsg?.state === 'top' && topMsg.scroll === true && ( await page.locator( '.neco-hstudio-preview__state' ).count() ) === 0 );
await page.locator( '.neco-hstudio-color', { hasText: 'スクロールした後の背景色' } ).getByRole( 'button', { name: 'クリア' } ).click();
check( 'scrolled colors left the scroll section', ( await page.getByText( 'スクロールした後の背景色' ).count() ) === 1 );

// Fields that depend on a choice.
check( 'border color hidden while the border is off', ( await page.getByText( '罫線の色' ).count() ) === 0 );
await page.getByLabel( '下に罫線を引く' ).check();
check( 'border color appears with the border', ( await page.getByText( '罫線の色' ).count() ) === 1 );
await page.locator( '.neco-hstudio-color', { hasText: '罫線の色' } ).locator( '.neco-hstudio-color__text' ).fill( '#ff0000' );
sent = await lastSent();
check( 'typed color goes to the preview', sent.header.border === true && sent.header.borderColor === '#ff0000' );
await page.locator( '.neco-hstudio-color', { hasText: '背景色' } ).first().locator( '.neco-hstudio-swatches button[title="青"]' ).click();
sent = await lastSent();
check( 'palette color goes to the preview', sent.header.bg === '#0e4ea3', sent.header.bg );

// Logo.
await panel( 'サイトロゴ' );
await page.getByRole( 'radio', { name: '白一色' } ).first().click();
await range( 'ロゴの幅（PC）（px）', 200 );
sent = await lastSent();
check( 'logo tone and width', sent.header.logo.tone === 'white' && sent.header.logo.width === 200 );

// Menu editor.
await panel( 'ヘッダーメニュー' );
const items = page.locator( '.neco-hstudio-menu.depth-0 > ol > li' );
const before = await items.count();
await page.getByRole( 'button', { name: '項目を追加', exact: true } ).click();
check( 'add a menu item', ( await items.count() ) === before + 1 );
const added = items.nth( before );
await added.getByLabel( '表示名' ).fill( '採用' );
await added.getByRole( 'button', { name: 'ページから選ぶ' } ).click();
await added.getByRole( 'button', { name: /採用情報/ } ).click();
sent = await lastSent();
let last = sent.header.menu.items[ before ];
check( 'rename and pick a page for the link', last.label === '採用' && last.url === '/recruit/', JSON.stringify( last ) );
await added.getByLabel( '表示する言語' ).selectOption( 'en' );
await added.getByRole( 'button', { name: 'サブ項目を追加' } ).click();
sent = await lastSent();
last = sent.header.menu.items[ before ];
check( 'language and a sub item', last.lang === 'en' && last.children.length === 1 );
await added.locator( '.neco-hstudio-menu__head' ).first().getByRole( 'button', { name: '上へ' } ).click();
sent = await lastSent();
check( 'move an item up', sent.header.menu.items[ before - 1 ].label === '採用' );
await items.nth( before - 1 ).locator( '.neco-hstudio-menu__head' ).first().getByRole( 'button', { name: '削除' } ).click();
sent = await lastSent();
check( 'delete an item', sent.header.menu.items.length === before && ! sent.header.menu.items.some( ( i ) => i.label === '採用' ) );
await page.locator( '.neco-hstudio-field select', { has: page.locator( 'option[value="flip"]' ) } ).selectOption( 'flip' );
await page.getByRole( 'radio', { name: '丸い枠' } ).click();
sent = await lastSent();
check( 'hover effect and item shape', sent.header.menu.hover === 'flip' && sent.header.menu.shape === 'pill' );
check( 'border width appears with a shape', ( await page.getByRole( 'spinbutton', { name: '罫線の太さ（px）' } ).count() ) === 1 );

// Scroll and phone menu.
await panel( 'スクロールしたとき' );
check( 'hide animation hidden for "sticky"', ( await page.getByText( '隠すときのアニメーション' ).count() ) === 0 );
await page.getByLabel( 'ヘッダーの動き' ).selectOption( 'smart' );
await page.getByRole( 'radio', { name: 'スライド＋フェード' } ).click();
await panel( 'スマホのメニュー' );
await page.getByLabel( 'メニューの開き方' ).selectOption( 'circle' );
check( 'panel width only for slide menus', ( await page.getByRole( 'spinbutton', { name: 'メニューの幅（vw）' } ).count() ) === 0 );
await range( 'メニューの背景の不透明度（%）', 70 );
sent = await lastSent();
check( 'scroll mode, hide animation, phone menu', sent.header.scroll.mode === 'smart' && sent.header.scroll.hideAnimation === 'slide-fade' && sent.header.mobile.panel === 'circle' && sent.header.mobile.panelOpacity === 70 );

// Header area: gradient from two colors and a direction, entrances.
await panel( 'ページタイトルエリア' );
await page.getByRole( 'radio', { name: 'グラデーション' } ).click();
const grad = page.locator( '.neco-hstudio-gradient' );
check( 'gradient made from colors (no CSS needed)', ( await grad.getByText( '始まりの色' ).count() ) === 1 && ( await grad.getByText( '終わりの色' ).count() ) === 1 && ! ( await grad.locator( 'details' ).evaluate( ( d ) => d.open ) ) );
await grad.locator( '.neco-hstudio-color', { hasText: '始まりの色' } ).locator( '.neco-hstudio-swatches button[title="青"]' ).click();
await grad.locator( '.neco-hstudio-color', { hasText: '終わりの色' } ).locator( '.neco-hstudio-color__text' ).fill( '#ff0000' );
await grad.getByRole( 'radio', { name: '左から右へ' } ).click();
sent = await lastSent();
check( 'two colors and an arrow make the gradient', sent.header.hero.gradient === 'linear-gradient(90deg, #0e4ea3, #ff0000)', sent.header.hero.gradient );
await grad.getByRole( 'spinbutton', { name: '角度（度）' } ).fill( '200' );
await grad.getByRole( 'spinbutton', { name: '角度（度）' } ).press( 'Tab' );
sent = await lastSent();
check( 'angle can be typed', sent.header.hero.gradient === 'linear-gradient(200deg, #0e4ea3, #ff0000)', sent.header.hero.gradient );
await grad.getByRole( 'radio', { name: '中心から外へ（円形）' } ).click();
sent = await lastSent();
check( 'round gradient', sent.header.hero.gradient === 'radial-gradient(circle at center, #0e4ea3, #ff0000)', sent.header.hero.gradient );
const preview = await grad.locator( '.neco-hstudio-gradient__preview' ).evaluate( ( el ) => getComputedStyle( el ).backgroundImage );
check( 'gradient sample shows it', preview.startsWith( 'radial-gradient' ), preview );
const groups = await page.getByLabel( 'タイトルの登場' ).evaluate( ( el ) => ( { groups: el.querySelectorAll( 'optgroup' ).length, options: el.querySelectorAll( 'option' ).length } ) );
check( 'title entrances from the standard editor, in groups', groups.groups >= 7 && groups.options >= 70, JSON.stringify( groups ) );
await page.getByLabel( 'タイトルの登場' ).selectOption( 'bounce-in-up' );
await page.getByLabel( '1文字ずつ順番に出す' ).check();
await range( '登場の速さ（短いほど速い）（ミリ秒）', 1500 );
sent = await lastSent();
check( 'title entrance, letters, speed', sent.header.hero.titleAnimation === 'bounce-in-up' && sent.header.hero.titleSplit === true && sent.header.hero.titleDuration === 1500 );
await page.locator( '.neco-hstudio-entrance', { has: page.getByLabel( 'タイトルの登場' ) } ).getByRole( 'button', { name: 'プレビューでもう一度見る' } ).click();
await page.waitForTimeout( 200 );
check( 'play again asks the preview', await frame().evaluate( () => window.got.some( ( m ) => m.type === 'neco-hs-replay' ) ) );
const picker = page.getByRole( 'radiogroup', { name: '下端の形' } );
const tiles = await picker.getByRole( 'radio' ).count();
check( 'shapes shown as pictures (built-in + drawn)', tiles === 15, String( tiles ) );
const pic = await picker.getByRole( 'radio', { name: 'ねこの足跡' } ).locator( '.neco-hstudio-shapes__pic' ).evaluate( ( el ) => getComputedStyle( el ).maskImage || getComputedStyle( el ).webkitMaskImage );
check( 'shape picture is the mask itself', pic.includes( 'data:image/svg+xml' ), pic.slice( 0, 60 ) );
await picker.getByRole( 'radio', { name: '重なる三角' } ).click();
sent = await lastSent();
check( 'layered triangles can be chosen', sent.header.hero.shape === 'triangles' );
await picker.getByRole( 'radio', { name: 'ねこの足跡' } ).click();
check( 'no accent width until an accent color is set', ( await page.getByRole( 'spinbutton', { name: 'アクセントの太さ（px）' } ).count() ) === 0 );
await page.locator( '.neco-hstudio-color', { hasText: 'アクセントカラー' } ).locator( '.neco-hstudio-color__text' ).fill( '#ffcc00' );
await range( 'アクセントの太さ（px）', 16 );
sent = await lastSent();
check( 'drawn shape with an accent color', sent.header.hero.shape === 'paws' && sent.header.hero.accent === '#ffcc00' && sent.header.hero.accentWidth === 16, JSON.stringify( { s: sent.header.hero.shape, a: sent.header.hero.accent, w: sent.header.hero.accentWidth } ) );
check( 'old "shape color" setting is gone', ( await page.getByText( '下端の形の色' ).count() ) === 0 );

// Preset keeps the content.
const menuBefore = JSON.stringify( sent.header.menu.items );
const presetCount = await page.locator( '.neco-hstudio__preset select option' ).count();
check( 'nine presets to choose from', presetCount === 10, String( presetCount ) );
await page.locator( '.neco-hstudio__preset select' ).selectOption( 'blueprint' );
sent = await lastSent();
check( 'preset changes the look', sent.header.hero.shape === 'waves' && sent.header.overlayHero === true && sent.footer.shape === 'waves' );
check( 'preset keeps menus and switches', JSON.stringify( sent.header.menu.items ) === menuBefore && sent.header.enabled === true );

// Device and page.
await page.getByRole( 'radio', { name: 'スマホ' } ).click();
const width = await page.locator( '.neco-hstudio-preview__frame' ).evaluate( ( el ) => el.style.width );
check( 'phone size frame', width === '390px', width );
await page.getByRole( 'radio', { name: 'PC' } ).click();
const pc = await page.locator( '.neco-hstudio-preview__frame' ).evaluate( ( el ) => ( { w: el.style.width, t: el.style.transform } ) );
check( 'PC frame is scaled to fit', pc.w === '1366px' && /scale\(0\.\d+\)/.test( pc.t ), JSON.stringify( pc ) );
await page.locator( '.neco-hstudio__stagebar select' ).selectOption( { label: '固定ページ：会社概要' } );
await page.waitForTimeout( 600 );
check( 'another page in the preview', frame().url().includes( 'page=about' ) && frame().url().includes( 'neco_hs_preview=1' ), frame().url() );
sent = await lastSent();
check( 'new page gets the unsaved settings', sent && sent.header.hero.shape === 'waves' );

// Footer tab.
await page.getByRole( 'tab', { name: 'フッター' } ).click();
await page.waitForTimeout( 300 );
const scrolled = await frame().evaluate( () => window.got.filter( ( m ) => m.type === 'neco-hs-scroll' ).pop() );
check( 'footer tab scrolls the preview to the footer', scrolled?.to === 'footer', JSON.stringify( scrolled ) );
await page.getByLabel( 'このフッターを使う' ).check();
await panel( 'フッターメニュー' );
await page.getByRole( 'radio', { name: '横一列' } ).click();
check( 'separator choice appears for a row', ( await page.getByLabel( '項目の区切り（横一列のとき）' ).count() ) === 1 );
await page.getByRole( 'button', { name: 'まとまり（列）を追加' } ).click();
await page.getByLabel( '見出し 3' ).fill( '会社' );
await page.getByLabel( '表示されるときの動き' ).selectOption( 'clip-up' );
await page.getByLabel( '列ごとに順番に出す' ).check();
await panel( 'SNS・コピーライト' );
await page.getByLabel( 'コピーライト' ).fill( '© {year} ねこ株式会社' );
sent = await lastSent();
check( 'footer settings', sent.footer.animation === 'clip-up' && sent.footer.stagger === true && sent.footer.enabled && sent.footer.menuDisplay === 'row' && sent.footer.groups[ 2 ]?.title === '会社' && sent.footer.copyright === '© {year} ねこ株式会社' );

// Common: SNS.
await page.getByRole( 'tab', { name: '共通（SNS）' } ).click();
await page.getByRole( 'button', { name: 'SNSを追加' } ).click();
const rows = page.locator( '.neco-hstudio-sns__row' );
await rows.last().getByLabel( 'URL' ).fill( 'https://youtube.com/@neco' );
sent = await lastSent();
check( 'add an SNS link', sent.sns.length === 3 && sent.sns[ 2 ].service === 'facebook' && sent.sns[ 2 ].url === 'https://youtube.com/@neco', JSON.stringify( sent.sns ) );

// Save.
await page.getByRole( 'button', { name: '保存する' } ).click();
await page.waitForSelector( '.components-notice.is-success' );
const save = await page.evaluate( () => window.hsRequests.filter( ( r ) => r.method === 'POST' && r.path.startsWith( '/wp-neco/v1/header-studio?' ) ).pop() );
check( 'save sends all settings', save && save.body.settings.header.enabled === true && save.body.settings.footer.enabled === true && save.body.settings.header.hero.shape === 'waves' && save.body.settings.sns.length === 3 );
check( 'saved state', await page.getByRole( 'button', { name: '保存済み' } ).isDisabled() );
check( 'hint disappears when both are on', ( await page.locator( '.neco-hstudio__hint' ).count() ) === 0 );

// Undo unsaved changes.
await page.getByRole( 'tab', { name: 'ヘッダー' } ).click();
await range( '高さ（PC）（px）', 140 );
await page.getByRole( 'button', { name: '変更を取り消す' } ).click();
sent = await lastSent();
check( 'undo goes back to the saved settings', sent.header.height === save.body.settings.header.height && sent.header.height !== 140 && ( await page.getByRole( 'button', { name: '保存済み' } ).isDisabled() ), String( sent.header.height ) );

check( 'no errors in the studio', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
server.close();
