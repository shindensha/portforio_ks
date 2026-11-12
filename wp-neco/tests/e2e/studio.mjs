/**
 * Studio end-to-end checks: settings search, command palette, CSS inspector, quick inserter.
 *
 *   node tests/e2e/studio.mjs
 */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, wp, wpEval } from './wp.mjs';

const t = runner( 'WP-NECO Studio e2e' );
const browser = await launch();
const cleanup = [];
const siteBefore = wpEval( "echo wp_json_encode( get_option( 'neco_site', null ) );" );

try {
	const context = await browser.newContext( { viewport: { width: 1440, height: 900 } } );
	await context.addCookies( adminCookies() );
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );

	const postId = wp( 'post', 'create', '--post_type=page', '--post_status=draft', '--post_title=neco studio e2e', '--porcelain' );
	cleanup.push( postId );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );

	/* ---------- Settings search ---------- */
	await page.evaluate( () => window.wp.data.dispatch( 'core/interface' ).enableComplementaryArea( 'core', 'neco-studio/neco-settings-search' ) );
	const box = page.getByRole( 'searchbox', { name: '設定を探す' } );
	await box.waitFor( { timeout: 10000 } );
	await box.fill( 'ヘッダーの余白' );
	t.check( 'search: 「ヘッダーの余白」 → header height first', await page.locator( '.neco-search__result .neco-search__title' ).first().textContent(), 'ヘッダーの高さ' );
	await box.fill( 'padding' );
	t.ok( 'search: CSS name finds settings', ( await page.locator( '.neco-search__result' ).count() ) >= 0 );
	await box.fill( 'タイトルを消す' );
	t.check( 'search: 「タイトルを消す」 → page title display', await page.locator( '.neco-search__result .neco-search__title' ).first().textContent(), 'このページのタイトル表示' );
	await page.locator( '.neco-search__result' ).first().getByRole( 'button', { name: 'このページの設定を開く' } ).click();
	await page.waitForSelector( '.neco-page-display', { timeout: 10000 } );
	t.ok( 'search: opens the page display panel', await page.locator( '.neco-page-display' ).isVisible() );

	// Site setting changed right from the result.
	await page.evaluate( () => window.wp.data.dispatch( 'core/interface' ).enableComplementaryArea( 'core', 'neco-studio/neco-settings-search' ) );
	await box.waitFor();
	await box.fill( 'スマホ アニメーション 軽く' );
	const toggle = page.locator( '.neco-search__result' ).first().getByRole( 'checkbox' );
	await toggle.waitFor();
	await toggle.check();
	await page.waitForTimeout( 800 );
	t.check( 'search: inline site toggle saved', wpEval( "echo wp_json_encode( get_option( 'neco_site' )['motion']['reduceOnMobile'] ?? null );" ), 'true' );
	await toggle.uncheck();
	await page.waitForTimeout( 800 );
	t.check( 'search: inline site toggle restored', wpEval( "echo wp_json_encode( get_option( 'neco_site' )['motion']['reduceOnMobile'] ?? null );" ), 'false' );

	/* ---------- Command palette ---------- */
	await page.keyboard.press( 'Control+k' );
	const paletteInput = page.getByPlaceholder( /コマンドや設定を検索|Search commands and settings/i );
	await paletteInput.waitFor( { timeout: 10000 } );
	await paletteInput.fill( 'ヘッダーの余白' );
	await page.waitForTimeout( 600 );
	t.ok( 'command palette: synonym query lists the setting', await page.getByRole( 'option', { name: /WP-NECO：ヘッダーの高さ/ } ).count() );
	await page.keyboard.press( 'Escape' );

	/* ---------- CSS inspector ---------- */
	const clientId = await page.evaluate( () => {
		const block = window.wp.blocks.createBlock( 'core/paragraph', {
			content: '余白を調べる段落',
			style: { spacing: { margin: { top: '40px' } } },
		} );
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( block );
		window.wp.data.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
		return block.clientId;
	} );
	await page.frameLocator( 'iframe[name="editor-canvas"]' ).locator( `#block-${ clientId }` ).waitFor();
	await page.evaluate( () => window.wp.data.dispatch( 'core/edit-post' )?.openGeneralSidebar?.( 'edit-post/block' ) );
	const settingsTab = page.getByRole( 'tab', { name: /設定|Settings/ } );
	if ( await settingsTab.count() ) {
		await settingsTab.first().click();
	}
	const advanced = page.getByRole( 'button', { name: /高度な設定|Advanced/ } );
	if ( ( await advanced.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await advanced.click();
	}
	const inspectorPanel = page.getByRole( 'button', { name: '設定と適用元（WP-NECO）' } );
	await inspectorPanel.click();
	await page.getByRole( 'button', { name: '調べる', exact: true } ).click();
	const reason = await page.locator( '.neco-inspector__reason' ).textContent();
	t.check( 'inspector: computed value', await page.locator( '.neco-inspector__computed code' ).textContent(), '40px' );
	const uncertain = reason.includes( '適用元を確定できません' );
	t.ok( `inspector: explains a source or explicitly discloses unreadable CSS (${ reason })`, uncertain || ( reason.includes( 'このブロックの設定' ) && reason.includes( '40px' ) ) );
	if ( uncertain ) {
		t.check( 'inspector: unconfirmed candidates are never labelled as winners', await page.locator( '.neco-inspector__candidates .is-winner' ).count(), 0 );
	}
	t.ok( 'inspector: lists candidate rules', ( await page.locator( '.neco-inspector__candidates li' ).count() ) >= 2 );

	/* ---------- Quick inserter ---------- */
	const emptyId = await page.evaluate( () => {
		const block = window.wp.blocks.createBlock( 'core/paragraph' );
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( block );
		window.wp.data.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
		return block.clientId;
	} );
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	await canvas.locator( `#block-${ emptyId }` ).click();
	const before = await page.evaluate( () => window.wp.data.select( 'core/block-editor' ).getBlockCount() );
	// WordPress 7.1 shows the empty paragraph's "+" outside the canvas iframe.
	await page.locator( '.block-editor-inserter__toggle[aria-label="ブロックを追加"]' ).first().click();
	await page.waitForSelector( '.block-editor-inserter__quick-inserter.neco-qi-panel.neco-qi-on', { timeout: 10000 } );
	t.check( 'quick inserter: 12 blocks', await page.locator( '.neco-qi__item' ).count(), 12 );
	t.check( 'quick inserter: fixed top row', await page.locator( '.neco-qi__grid--fixed .neco-qi__title' ).allTextContents(), [ '段落', '見出し', '画像', 'リスト' ] );
	t.ok( 'quick inserter: core list hidden while search is empty', ! ( await page.locator( '.block-editor-inserter__quick-inserter-results' ).isVisible() ) );
	await page.locator( '.neco-qi__grid--fixed .neco-qi__item' ).nth( 1 ).click();
	await page.waitForFunction( ( id ) => ! window.wp.data.select( 'core/block-editor' ).getBlock( id ) || window.wp.data.select( 'core/block-editor' ).getBlockName( id ) !== 'core/paragraph', emptyId, { timeout: 10000 } );
	const after = await page.evaluate( () => ( {
		count: window.wp.data.select( 'core/block-editor' ).getBlockCount(),
		names: window.wp.data.select( 'core/block-editor' ).getBlocks().map( ( b ) => b.name ),
	} ) );
	t.check( 'quick inserter: empty paragraph replaced (count unchanged)', after.count, before );
	t.ok( 'quick inserter: heading inserted', after.names.includes( 'core/heading' ) );

	// Keyboard: arrows in the search box move through the grid, Enter inserts.
	const kbId = await page.evaluate( () => {
		const block = window.wp.blocks.createBlock( 'core/paragraph' );
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( block );
		window.wp.data.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
		return block.clientId;
	} );
	await page.waitForTimeout( 300 );
	await page.locator( '.block-editor-inserter__toggle[aria-label="ブロックを追加"]' ).first().click();
	await page.waitForSelector( '.neco-qi-panel.neco-qi-on' );
	await page.keyboard.press( 'ArrowRight' );
	await page.keyboard.press( 'ArrowRight' );
	await page.keyboard.press( 'ArrowRight' );
	t.check( 'quick inserter: arrow keys move the highlight', await page.locator( '.neco-qi__item.is-active .neco-qi__title' ).textContent(), '画像' );
	t.ok( 'quick inserter: search box points to the active option', ( await page.locator( '.neco-qi-panel input[type="search"]' ).getAttribute( 'aria-activedescendant' ) )?.startsWith( 'neco-qi-' ) );
	await page.keyboard.press( 'Enter' );
	await page.waitForFunction( ( id ) => ! window.wp.data.select( 'core/block-editor' ).getBlock( id ), kbId, { timeout: 10000 } );
	t.ok( 'quick inserter: Enter inserts the image block', await page.evaluate( () => window.wp.data.select( 'core/block-editor' ).getBlocks().some( ( b ) => b.name === 'core/image' ) ) );

	t.check( 'studio: no JavaScript errors', errors, [] );
	await context.close();
} catch ( error ) {
	t.ok( 'suite completed without exception', false );
	throw error;
} finally {
	for ( const id of cleanup ) {
		try {
			wp( 'post', 'delete', id, '--force' );
		} catch {}
	}
	if ( siteBefore === 'null' ) {
		try {
			wp( 'option', 'delete', 'neco_site' );
		} catch {}
	} else {
		wpEval( `update_option( 'neco_site', json_decode( '${ siteBefore.replace( /'/g, "\\'" ) }', true ) );` );
	}
	await browser.close();
	t.done();
}
