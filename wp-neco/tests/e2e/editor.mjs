/**
 * Editor and header end-to-end checks (Motion panel, page display panel, header runtime,
 * post-list screen). Creates its own fixtures and removes them.
 *
 *   node tests/e2e/editor.mjs
 */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, wp, wpEval } from './wp.mjs';

const t = runner( 'WP-NECO editor e2e' );
const browser = await launch();
const cleanup = [];

try {
	const context = await browser.newContext( { viewport: { width: 1440, height: 900 } } );
	await context.addCookies( adminCookies() );
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );

	/* ---------- Motion panel ---------- */
	const postId = wp( 'post', 'create', '--post_type=page', '--post_status=draft', '--post_title=neco editor e2e', '--porcelain' );
	cleanup.push( postId );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );

	t.check(
		'editor: necoFx declared on core blocks',
		await page.evaluate( () => [ 'core/paragraph', 'core/image', 'core/group' ].every( ( name ) => window.wp.blocks.getBlockType( name )?.attributes?.necoFx ) ),
		true
	);
	t.check( 'editor: necoHeader declared on group', await page.evaluate( () => Boolean( window.wp.blocks.getBlockType( 'core/group' ).attributes.necoHeader ) ), true );
	t.ok( 'editor: effect dictionary available', await page.evaluate( () => window.necoMotion?.effects?.length > 100 ) );

	const clientId = await page.evaluate( () => {
		const block = window.wp.blocks.createBlock( 'core/paragraph', {
			content: 'エフェクトの確認',
			necoFx: { v: 1, anim: [ { id: 'rv', trigger: 'inview', effect: 'reveal.zoom-in' } ], static: { filter: 'sepia' } },
		} );
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( block );
		window.wp.data.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
		return block.clientId;
	} );
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	await canvas.locator( `#block-${ clientId }` ).waitFor();
	const preview = await canvas.locator( `#block-${ clientId }` ).evaluate( ( el ) => ( {
		classes: el.className,
		rv: el.dataset.necoRv,
		filter: el.style.getPropertyValue( '--neco-st-filter' ),
		opacity: getComputedStyle( el ).opacity,
	} ) );
	t.ok( 'preview: effect classes on the block', preview.classes.includes( 'neco-fx' ) && preview.classes.includes( 'neco-rv' ) && preview.classes.includes( 'neco-st-filter' ) );
	t.check( 'preview: entrance key', preview.rv, 'zoom-in' );
	t.check( 'preview: filter variable', preview.filter, 'sepia(0.75)' );
	t.check( 'preview: canvas is still (not hidden)', preview.opacity, '1' );

	// The panel appears in the Styles tab of the block inspector.
	await page.evaluate( () => window.wp.data.dispatch( 'core/edit-post' )?.openGeneralSidebar?.( 'edit-post/block' ) );
	const stylesTab = page.getByRole( 'tab', { name: /スタイル|Styles/ } );
	if ( await stylesTab.count() ) {
		await stylesTab.first().click();
	}
	const panel = page.getByRole( 'button', { name: '動き・エフェクト（WP-NECO）' } );
	await panel.waitFor( { timeout: 10000 } );
	t.ok( 'panel: shown for the selected block', await panel.isVisible() );
	if ( ( await panel.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await panel.click();
	}
	await page.getByRole( 'button', { name: '動きを確認' } ).first().click();
	await page.waitForTimeout( 100 );
	t.ok( 'panel: preview button plays the entrance', ( await canvas.locator( `#block-${ clientId }` ).getAttribute( 'class' ) ).includes( 'is-neco-in' ) );

	// Change the filter through the UI and save.
	await page.getByLabel( 'フィルター' ).selectOption( 'grayscale' );
	await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
	await page.waitForFunction( () => ! window.wp.data.select( 'core/editor' ).isSavingPost() && ! window.wp.data.select( 'core/editor' ).isEditedPostDirty(), null, { timeout: 20000 } );
	const saved = wpEval( `echo get_post( ${ postId } )->post_content;` );
	t.ok( 'save: necoFx stored in the block comment', saved.includes( '"necoFx"' ) && saved.includes( '"filter":"grayscale"' ) );
	t.ok( 'save: saved HTML not changed by effects', ! saved.includes( 'neco-fx' ) );

	/* ---------- Page display panel ---------- */
	await page.evaluate( () => window.wp.data.dispatch( 'core/edit-post' )?.openGeneralSidebar?.( 'edit-post/document' ) );
	const displayPanel = page.getByRole( 'button', { name: '表示（WP-NECO）' } );
	await displayPanel.waitFor( { timeout: 10000 } );
	if ( ( await displayPanel.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await displayPanel.click();
	}
	await page.getByLabel( 'ヘッダー', { exact: true } ).selectOption( 'hide' );
	t.ok( 'display: logo control disabled while header is hidden', await page.getByLabel( 'ロゴ・サイト名' ).isDisabled() );
	await page.getByLabel( 'ページのタイトル' ).selectOption( 'hide' );
	await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
	await page.waitForFunction( () => ! window.wp.data.select( 'core/editor' ).isSavingPost() && ! window.wp.data.select( 'core/editor' ).isEditedPostDirty(), null, { timeout: 20000 } );
	t.check(
		'display: saved to page meta',
		JSON.parse( wpEval( `echo wp_json_encode( get_post_meta( ${ postId }, '_neco_page', true )['display'] ?? null );` ) ),
		{ header: 'hide', title: 'hide' }
	);

	// Reload: the values come back in the panel.
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );
	await page.evaluate( () => window.wp.data.dispatch( 'core/edit-post' )?.openGeneralSidebar?.( 'edit-post/document' ) );
	const displayAgain = page.getByRole( 'button', { name: '表示（WP-NECO）' } );
	await displayAgain.waitFor();
	if ( ( await displayAgain.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
		await displayAgain.click();
	}
	t.check( 'display: value restored after reload', await page.getByLabel( 'ヘッダー', { exact: true } ).inputValue(), 'hide' );
	t.check( 'editor: no JavaScript errors', errors, [] );

	/* ---------- Post list screen ---------- */
	await page.goto( `${ BASE }/wp-admin/admin.php?page=wp-neco-post-list`, { waitUntil: 'domcontentloaded' } );
	t.ok( 'post list screen: opens', await page.getByRole( 'heading', { name: '記事一覧の作成' } ).isVisible() );

	/* ---------- Header runtime ---------- */
	const header = wpEval( `
		$markup = str_replace( '<!-- wp:group {"className":"neco-header",', '<!-- wp:group {"className":"neco-header","necoHeader":{"sticky":true,"shrink":true,"hideOnScroll":"all"},', file_get_contents( get_template_directory() . '/parts/header.html' ) );
		$id = wp_insert_post( array( 'post_type' => 'wp_template_part', 'post_status' => 'publish', 'post_name' => 'header', 'post_title' => 'Header', 'post_content' => $markup ) );
		wp_set_object_terms( $id, get_stylesheet(), 'wp_theme' );
		wp_set_object_terms( $id, 'header', 'wp_template_part_area' );
		echo $id;
	` );
	cleanup.push( header );
	const longPage = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=neco header e2e', `--post_content=<!-- wp:spacer {"height":"300vh"} --><div style="height:300vh" aria-hidden="true" class="wp-block-spacer"></div><!-- /wp:spacer -->`, '--porcelain' );
	cleanup.push( longPage );

	const visitor = await browser.newContext( { viewport: { width: 1280, height: 800 } } );
	const vpage = await visitor.newPage();
	await vpage.goto( `${ BASE }/?page_id=${ longPage }`, { waitUntil: 'load' } );
	await vpage.waitForFunction( () => document.documentElement.style.getPropertyValue( '--neco-header-offset' ) !== '' );
	t.ok( 'header: offset variable set', parseInt( await vpage.evaluate( () => document.documentElement.style.getPropertyValue( '--neco-header-offset' ) ), 10 ) > 30 );
	t.check( 'header: sticky position', await vpage.$eval( 'header.wp-block-template-part', ( el ) => getComputedStyle( el ).position ), 'sticky' );
	await vpage.mouse.wheel( 0, 900 );
	await vpage.waitForTimeout( 400 );
	t.ok( 'header: scrolled class after scrolling', await vpage.$eval( '.neco-header', ( el ) => el.classList.contains( 'is-neco-scrolled' ) ) );
	t.ok( 'header: hidden while scrolling down', await vpage.$eval( '.neco-header', ( el ) => el.classList.contains( 'is-neco-hidden' ) ) );
	await vpage.mouse.wheel( 0, -300 );
	await vpage.waitForTimeout( 400 );
	t.ok( 'header: shown again when scrolling up', await vpage.$eval( '.neco-header', ( el ) => ! el.classList.contains( 'is-neco-hidden' ) ) );
	await visitor.close();
	await context.close();
} catch ( error ) {
	t.ok( 'suite completed without exception', false );
	throw error;
} finally {
	for ( const id of cleanup ) {
		try {
			wp( 'post', 'delete', id, '--force' );
		} catch {
			// Already gone.
		}
	}
	await browser.close();
	t.done();
}
