/**
 * Block end-to-end checks (M1). Creates its own pages and removes them.
 *
 *   node tests/e2e/blocks.mjs
 */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, wp, wpEval } from './wp.mjs';

const t = runner( 'WP-NECO blocks e2e' );
const browser = await launch();
const cleanup = [];

const savePost = async ( page ) => {
	await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
	await page.waitForFunction(
		() => ! window.wp.data.select( 'core/editor' ).isSavingPost() && ! window.wp.data.select( 'core/editor' ).isEditedPostDirty(),
		null,
		{ timeout: 20000 }
	);
};
const invalidBlocks = ( page ) =>
	page.evaluate( () => {
		const walk = ( blocks ) => blocks.flatMap( ( b ) => [ ...( b.isValid ? [] : [ b.name ] ), ...walk( b.innerBlocks ) ] );
		return walk( window.wp.data.select( 'core/block-editor' ).getBlocks() );
	} );

try {
	const context = await browser.newContext( { viewport: { width: 1440, height: 900 } } );
	await context.addCookies( adminCookies() );
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );

	/* ================================================================ neco/container (F10) */
	const postId = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=neco container e2e', '--porcelain' );
	cleanup.push( postId );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );

	const containerId = await page.evaluate( () => {
		const { createBlock } = window.wp.blocks;
		const cols = [ 'A', 'B', 'C' ].map( ( label ) =>
			createBlock( 'core/group', {}, [ createBlock( 'core/paragraph', { content: `列${ label }の文章` } ) ] )
		);
		const block = createBlock( 'neco/container', { ratios: { base: [ 1, 1, 1 ], mobile: [ 1 ] } }, cols );
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( block );
		window.wp.data.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
		return block.clientId;
	} );
	const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
	const handles = canvas.locator( `#block-${ containerId } > .neco-container__handle` );
	await handles.first().waitFor( { timeout: 10000 } );
	t.check( 'container: one handle per column boundary', await handles.count(), 2 );
	t.check( 'container: handle is a separator with a value', await handles.first().getAttribute( 'aria-valuenow' ), '50' );

	// Drag the first boundary to the right.
	const box = await handles.first().boundingBox();
	await page.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
	const dragTarget = await page.evaluate( ({x,y}) => {const el=document.elementFromPoint(x,y);return {tag:el?.tagName,cls:el?.className,text:el?.textContent?.slice(0,100)};}, {x:box.x+box.width/2,y:box.y+box.height/2});
	await page.mouse.down();
	await page.mouse.move( box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 6 } );
	await page.mouse.up();
	const dragged = await page.evaluate( ( id ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).ratios.base, containerId );
	if ( dragged[0] === dragged[1] ) { console.log('Container drag target',dragTarget,box); if(process.env.NECO_AUDIT_ARTIFACTS)await page.screenshot({path:process.env.NECO_AUDIT_ARTIFACTS+'/container-drag.png'}); }
	t.ok( `container: drag widens column 1 (${ dragged })`, dragged[ 0 ] > dragged[ 1 ] && Math.abs( dragged[ 0 ] + dragged[ 1 ] - 2 ) < 0.02 && dragged[ 2 ] === 1 );

	// Undo returns to the previous ratios in one step.
	await page.keyboard.press( 'Control+z' );
	t.check( 'container: undo restores the ratios', await page.evaluate( ( id ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).ratios.base, containerId ), [ 1, 1, 1 ] );

	// Keyboard: focus the second handle, ArrowLeft three times (5% each).
	await handles.nth( 1 ).focus();
	await page.keyboard.press( 'ArrowLeft' );
	await page.keyboard.press( 'ArrowLeft' );
	await page.keyboard.press( 'ArrowLeft' );
	t.check( 'container: keyboard moves the boundary', await page.evaluate( ( id ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).ratios.base, containerId ), [ 1, 0.7, 1.3 ] );

	// Numeric input sets the same attribute.
	await page.evaluate( ( id ) => window.wp.data.dispatch( 'core/block-editor' ).selectBlock( id ), containerId );
	await page.getByLabel( '列の比率' ).fill( '1:2:1' );
	t.check( 'container: numeric input', await page.evaluate( ( id ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).ratios.base, containerId ), [ 1, 2, 1 ] );

	// Tablet inherits PC until it gets its own ratios.
	await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).setDeviceType( 'Tablet' ) );
	await page.waitForTimeout( 500 );
	t.ok( 'container: tablet shows inheritance switch', await page.getByLabel( 'タブレット では大きい画面の比率を使う' ).isChecked() );
	await page.getByLabel( '列の比率' ).fill( '1:1' );
	t.check(
		'container: tablet ratios stored separately',
		await page.evaluate( ( id ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).ratios, containerId ),
		{ base: [ 1, 2, 1 ], mobile: [ 1 ], tablet: [ 1, 1 ] }
	);
	await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).setDeviceType( 'Desktop' ) );

	await savePost( page );
	const saved = wpEval( `echo get_post( ${ postId } )->post_content;` );
	t.ok( 'container: saved with column variables', saved.includes( '--neco-cols-base:minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr)' ) && saved.includes( '--neco-cols-tablet' ) );

	// Reload: blocks are valid (saved markup matches the save function).
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );
	await page.waitForTimeout( 800 );
	t.check( 'container: no invalid blocks after reload', await invalidBlocks( page ), [] );

	// Public page: PC uses 1:2:1, phone stacks; reading order is the DOM order.
	const visitor = await browser.newContext( { viewport: { width: 1280, height: 900 } } );
	const vpage = await visitor.newPage();
	await vpage.goto( `${ BASE }/?page_id=${ postId }`, { waitUntil: 'load' } );
	const pc = await vpage.$eval( '.wp-block-neco-container', ( el ) => getComputedStyle( el ).gridTemplateColumns.split( ' ' ).map( parseFloat ) );
	t.ok( `container: PC columns follow 1:2:1 (${ pc.map( Math.round ) })`, pc.length === 3 && Math.abs( pc[ 1 ] / pc[ 0 ] - 2 ) < 0.05 );
	t.check( 'container: DOM order = reading order', await vpage.$$eval( '.wp-block-neco-container p', ( ps ) => ps.map( ( p ) => p.textContent ) ), [ '列Aの文章', '列Bの文章', '列Cの文章' ] );
	await vpage.setViewportSize( { width: 900, height: 900 } );
	t.check( 'container: tablet uses its own ratios', await vpage.$eval( '.wp-block-neco-container', ( el ) => getComputedStyle( el ).gridTemplateColumns.split( ' ' ).length ), 2 );
	await vpage.setViewportSize( { width: 390, height: 844 } );
	t.check( 'container: phone stacks', await vpage.$eval( '.wp-block-neco-container', ( el ) => getComputedStyle( el ).gridTemplateColumns.split( ' ' ).length ), 1 );
	t.check( 'container: no horizontal scroll on phone', await vpage.evaluate( () => document.documentElement.scrollWidth <= window.innerWidth ), true );
	t.ok( 'container: handles never reach the public page', ! ( await vpage.$( '.neco-container__handle' ) ) );
	await visitor.close();

	/* ================================================================ neco/smart-embed (F02) */
	const embedPost = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=neco embed e2e', '--porcelain' );
	cleanup.push( embedPost );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ embedPost }&action=edit` );
	const embedId = await page.evaluate( () => {
		const block = window.wp.blocks.createBlock( 'neco/smart-embed' );
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( block );
		window.wp.data.dispatch( 'core/block-editor' ).selectBlock( block.clientId );
		return block.clientId;
	} );
	const embedBlock = canvas.locator( `#block-${ embedId }` );
	await embedBlock.locator( 'input[type="url"]' ).fill( 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' );
	await embedBlock.getByRole( 'button', { name: '埋め込む' } ).click();
	await embedBlock.locator( '.neco-embed__facade' ).waitFor( { timeout: 15000 } );
	t.check( 'embed: YouTube detected in the editor', await page.evaluate( ( id ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).kind, embedId ), 'youtube' );

	// A URL that cannot be looked up becomes a plain link; the URL is kept.
	const linkId = await page.evaluate( () => {
		const block = window.wp.blocks.createBlock( 'neco/smart-embed' );
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( block );
		return block.clientId;
	} );
	const linkBlock = canvas.locator( `#block-${ linkId }` );
	await linkBlock.locator( 'input[type="url"]' ).fill( 'https://unreachable.invalid/some/page' );
	await linkBlock.getByRole( 'button', { name: '埋め込む' } ).click();
	await linkBlock.locator( '.neco-embed__link' ).waitFor( { timeout: 20000 } );
	t.check( 'embed: failed lookup keeps the URL as a link', await page.evaluate( ( id ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ), linkId ).then( ( a ) => [ a.kind, a.url ] ), [ 'link', 'https://unreachable.invalid/some/page' ] );
	await savePost( page );
	t.check( 'embed: valid after save', await invalidBlocks( page ), [] );

	// Public page: nothing is requested from the provider until the visitor clicks.
	const embedVisitor = await browser.newContext( { viewport: { width: 1280, height: 900 } } );
	const thirdParty = [];
	await embedVisitor.route( /youtube|ytimg|googlevideo|vimeo/, ( route ) => {
		thirdParty.push( route.request().url() );
		return route.fulfill( { status: 200, contentType: 'text/html', body: '<html></html>' } );
	} );
	const epage = await embedVisitor.newPage();
	await epage.goto( `${ BASE }/?page_id=${ embedPost }`, { waitUntil: 'load' } );
	await epage.waitForTimeout( 500 );
	t.check( 'embed: no request to the provider before the click', thirdParty, [] );
	t.check( 'embed: facade links to the original page', await epage.$eval( '.neco-embed__facade', ( a ) => a.getAttribute( 'href' ) ), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' );
	await epage.click( '.neco-embed__facade' );
	await epage.waitForSelector( '.neco-embed__frame iframe', { timeout: 5000 } );
	t.check( 'embed: click loads the privacy-enhanced player', await epage.$eval( '.neco-embed__frame iframe', ( f ) => f.src ), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1' );
	t.ok( 'embed: link fallback rendered', await epage.$( 'a.neco-embed__link[href="https://unreachable.invalid/some/page"]' ) );
	await embedVisitor.close();

	// Without JavaScript the facade is a working link.
	const noJs = await browser.newContext( { javaScriptEnabled: false } );
	const npage = await noJs.newPage();
	await npage.goto( `${ BASE }/?page_id=${ embedPost }`, { waitUntil: 'load' } );
	t.ok( 'embed: without JavaScript the facade is a normal link', await npage.$( 'a.neco-embed__facade[href^="https://www.youtube.com/"]' ) );
	await noJs.close();

	/* ================================================================ neco/hero (F06) */
	const heroPost = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=neco hero e2e', '--porcelain' );
	cleanup.push( heroPost );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ heroPost }&action=edit` );
	await page.evaluate( () => {
		const { createBlock } = window.wp.blocks;
		const slides = [ '一枚目', '二枚目', '三枚目' ].map( ( text, i ) =>
			createBlock( 'neco/hero-slide', { overlayColor: [ '#203040', '#402030', '#304020' ][ i ] }, [
				createBlock( 'core/heading', { level: 2, content: `${ text }の見出し` } ),
				createBlock( 'core/buttons', {}, [ createBlock( 'core/button', { text: `${ text }のボタン`, url: '#' } ) ] ),
			] )
		);
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks(
			createBlock( 'neco/hero', { autoplay: true, interval: 2000, align: 'full' }, slides )
		);
	} );
	await savePost( page );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ heroPost }&action=edit` );
	await page.waitForTimeout( 800 );
	t.check( 'hero: valid after save and reload', await invalidBlocks( page ), [] );

	const heroVisitor = await browser.newContext( { viewport: { width: 1280, height: 900 } } );
	const hpage = await heroVisitor.newPage();
	await hpage.goto( `${ BASE }/?page_id=${ heroPost }`, { waitUntil: 'load' } );
	const activeText = () => hpage.$eval( '.neco-hero-slide.is-active h2', ( h ) => h.textContent );
	await hpage.waitForSelector( '.wp-block-neco-hero.is-neco-carousel' );
	t.check( 'hero: first slide active', await activeText(), '一枚目の見出し' );
	t.check( 'hero: hidden slides are inert', await hpage.$$eval( '.neco-hero-slide', ( s ) => s.map( ( el ) => el.hasAttribute( 'inert' ) ) ), [ false, true, true ] );
	t.ok( 'hero: carousel semantics', ( await hpage.getAttribute( '.wp-block-neco-hero', 'aria-roledescription' ) ) === 'カルーセル' );
	t.ok( 'hero: pause button present while autoplaying', await hpage.$( '.neco-hero__pause[aria-pressed="false"]' ) );
	// Autoplay pauses while the pointer is over the hero; move it away first.
	await hpage.mouse.move( 5, 890 );
	await hpage.waitForTimeout( 2600 );
	t.check( 'hero: autoplay advances', await activeText(), '二枚目の見出し' );
	await hpage.click( '.neco-hero__pause' );
	await hpage.mouse.move( 5, 890 );
	t.check( 'hero: pause pressed', await hpage.getAttribute( '.neco-hero__pause', 'aria-pressed' ), 'true' );
	await hpage.waitForTimeout( 2600 );
	t.check( 'hero: stays while paused', await activeText(), '二枚目の見出し' );
	await hpage.click( '.neco-hero__next' );
	t.check( 'hero: next button', await activeText(), '三枚目の見出し' );
	t.check( 'hero: dots follow', await hpage.$$eval( '.neco-hero__dot', ( d ) => d.map( ( el ) => el.getAttribute( 'aria-current' ) ) ), [ 'false', 'false', 'true' ] );
	await hpage.focus( '.neco-hero__next' );
	await hpage.keyboard.press( 'ArrowRight' );
	t.check( 'hero: arrow key wraps to the first slide', await activeText(), '一枚目の見出し' );
	t.ok( 'hero: change announced to screen readers', ( await hpage.$eval( '.wp-block-neco-hero [aria-live]', ( el ) => el.textContent ) ).includes( '1 / 3' ) );
	await heroVisitor.close();

	const heroReduced = await browser.newContext( { reducedMotion: 'reduce' } );
	const rpage = await heroReduced.newPage();
	await rpage.goto( `${ BASE }/?page_id=${ heroPost }`, { waitUntil: 'load' } );
	await rpage.waitForTimeout( 2600 );
	t.check( 'hero: reduced motion keeps the first slide', await rpage.$eval( '.neco-hero-slide.is-active h2', ( h ) => h.textContent ), '一枚目の見出し' );
	t.ok( 'hero: no autoplay control under reduced motion', ! ( await rpage.$( '.neco-hero__pause' ) ) );
	await heroReduced.close();

	const heroNoJs = await browser.newContext( { javaScriptEnabled: false } );
	const npage2 = await heroNoJs.newPage();
	await npage2.goto( `${ BASE }/?page_id=${ heroPost }`, { waitUntil: 'load' } );
	t.check( 'hero: without JavaScript every slide is readable', await npage2.$$eval( '.neco-hero-slide h2', ( hs ) => hs.map( ( h ) => getComputedStyle( h ).visibility ) ), [ 'visible', 'visible', 'visible' ] );
	await heroNoJs.close();

	const heroMobile = await browser.newContext( { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } );
	const mpage2 = await heroMobile.newPage();
	await mpage2.goto( `${ BASE }/?page_id=${ heroPost }`, { waitUntil: 'load' } );
	t.check( 'hero: no horizontal scroll on phone', await mpage2.evaluate( () => document.documentElement.scrollWidth <= window.innerWidth ), true );
	await heroMobile.close();

	/* ================================================================ neco/card */
	const cardPost = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=neco card e2e', '--porcelain' );
	cleanup.push( cardPost );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ cardPost }&action=edit` );
	await page.evaluate( () => {
		const { createBlock } = window.wp.blocks;
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks(
			createBlock( 'neco/card', { layout: 'horizontal', stretchedLink: true }, [
				createBlock( 'core/heading', { level: 3, content: '<a href="https://example.com/service">サービス</a>' } ),
				createBlock( 'core/paragraph', { content: '説明文' } ),
			] )
		);
	} );
	await savePost( page );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ cardPost }&action=edit` );
	await page.waitForTimeout( 600 );
	t.check( 'card: valid after save and reload', await invalidBlocks( page ), [] );
	const cardVisitor = await browser.newContext( { viewport: { width: 1280, height: 900 } } );
	const cpage = await cardVisitor.newPage();
	await cpage.goto( `${ BASE }/?page_id=${ cardPost }`, { waitUntil: 'load' } );
	const linkArea = await cpage.$eval( '.wp-block-neco-card h3 a', ( a ) => {
		const after = getComputedStyle( a, '::after' );
		return after.position;
	} );
	t.check( 'card: heading link covers the card', linkArea, 'absolute' );
	await cardVisitor.close();

	/* ================================================================ neco/heading */
	const headingPost = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=neco heading e2e', '--porcelain' );
	cleanup.push( headingPost );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ headingPost }&action=edit` );

	// Transforms to and from core/heading keep the text and the level.
	const transformed = await page.evaluate( () => {
		const { createBlock, switchToBlockType } = window.wp.blocks;
		const core = createBlock( 'core/heading', { level: 3, content: '変換<em>テスト</em>' } );
		const neco = switchToBlockType( core, 'neco/heading' )?.[ 0 ];
		const back = neco ? switchToBlockType( neco, 'core/heading' )?.[ 0 ] : null;
		return [ neco?.name, neco?.attributes.level, neco?.attributes.content, back?.name, back?.attributes.level, String( back?.attributes.content ) ];
	} );
	t.check( 'heading: transform from and back to core/heading', transformed, [ 'neco/heading', 3, '変換<em>テスト</em>', 'core/heading', 3, '変換<em>テスト</em>' ] );

	const headingIds = await page.evaluate( () => {
		const { createBlock } = window.wp.blocks;
		const blocks = [
			createBlock( 'neco/heading', { content: '概要', design: 'ring-number' } ),
			createBlock( 'neco/heading', { content: '背景', level: 3, design: 'ring-number' } ),
			createBlock( 'neco/heading', { content: '課題', level: 3, design: 'ring-number' } ),
			createBlock( 'neco/heading', { content: '方針', design: 'step-label' } ),
			createBlock( 'neco/heading', { content: '手順', level: 3, design: 'ring-number' } ),
			createBlock( 'neco/heading', { content: '特別', level: 3, design: 'ring-number', number: 'A' } ),
			createBlock( 'neco/heading', { content: 'ラベル付き', design: 'level-label' } ),
			createBlock( 'core/spacer', { height: '1600px' } ),
			createBlock( 'neco/heading', { content: '線が伸びる見出し', design: 'underline' } ),
			createBlock( 'neco/heading', { content: '一文字ずつ', design: 'left-line' } ),
		];
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( blocks );
		return blocks.filter( ( b ) => b.name === 'neco/heading' ).map( ( b ) => b.clientId );
	} );
	const [ firstHeading ] = headingIds;
	const drawHeading = headingIds[ 7 ];
	const charsHeading = headingIds[ 8 ];

	// Inspector: design picker and entrance animation.
	await page.evaluate( ( id ) => window.wp.data.dispatch( 'core/block-editor' ).selectBlock( id ), drawHeading );
	await page.locator( '.neco-heading-picker__item[aria-label="アクセント下線"]' ).waitFor( { timeout: 10000 } );
	t.check(
		'heading: picker marks the current design',
		await page.locator( '.neco-heading-picker__item[aria-label="アクセント下線"]' ).getAttribute( 'aria-pressed' ),
		'true'
	);
	const pickerRule = await page.$eval( '.neco-heading-picker__item[aria-label="アクセント下線"] .wp-block-neco-heading', ( el ) => getComputedStyle( el, '::after' ).height );
	t.check( 'heading: picker preview uses the real design', pickerRule, '2px' );
	const chooseAnimation = async ( value ) => {
		const panel = page.getByRole( 'button', { name: '登場アニメーション' } );
		if ( ( await panel.getAttribute( 'aria-expanded' ) ) !== 'true' ) {
			await panel.click();
		}
		await page.getByLabel( '文字と装飾の動き' ).selectOption( value );
	};
	await chooseAnimation( 'draw' );
	await page.evaluate( ( id ) => window.wp.data.dispatch( 'core/block-editor' ).selectBlock( id ), charsHeading );
	await chooseAnimation( 'chars' );
	const fxSaved = await page.evaluate(
		( ids ) => ids.map( ( id ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).necoFx?.anim?.[ 0 ]?.effect ),
		[ drawHeading, charsHeading ]
	);
	t.check( 'heading: animation is stored as a Motion effect', fxSaved, [ 'heading.draw', 'heading.chars' ] );
	t.check(
		'heading: editor canvas gets the effect for preview',
		await canvas.locator( `#block-${ drawHeading }` ).getAttribute( 'data-neco-rv' ),
		'heading-draw'
	);
	await page.evaluate( ( id ) => window.wp.data.dispatch( 'core/block-editor' ).selectBlock( id ), firstHeading );
	await page.locator( '.neco-heading-picker__item[aria-label="リボン"]' ).click();
	t.check(
		'heading: choosing a design updates the block',
		await page.evaluate( ( id ) => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).design, firstHeading ),
		'ribbon'
	);
	await page.evaluate( ( id ) => window.wp.data.dispatch( 'core/block-editor' ).updateBlockAttributes( id, { design: 'ring-number' } ), firstHeading );

	await savePost( page );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ headingPost }&action=edit` );
	await page.waitForTimeout( 600 );
	t.check( 'heading: valid after save and reload', await invalidBlocks( page ), [] );
	t.check(
		'heading: attributes kept after reload',
		await page.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.filter( ( b ) => b.name === 'neco/heading' )
				.map( ( b ) => `${ b.attributes.level }:${ b.attributes.design }:${ b.attributes.content }` )
				.slice( 0, 3 )
		),
		[ '2:ring-number:概要', '3:ring-number:背景', '3:ring-number:課題' ]
	);

	const headingVisitor = await browser.newContext( { viewport: { width: 1280, height: 900 } } );
	const gpage = await headingVisitor.newPage();
	await gpage.goto( `${ BASE }/?page_id=${ headingPost }`, { waitUntil: 'load' } );
	const names = await gpage.$$eval( 'main .wp-block-neco-heading', ( els ) => els.map( ( el ) => el.tagName ) );
	t.check( 'heading: plain h2/h3 elements on the page', names.slice( 0, 7 ), [ 'H2', 'H3', 'H3', 'H2', 'H3', 'H3', 'H2' ] );
	const snapshot = await gpage.locator( 'main' ).ariaSnapshot();
	const headingNames = [ ...snapshot.matchAll( /heading "([^"]*)" \[level=\d\]/g ) ].map( ( m ) => m[ 1 ] ).filter( ( n ) => n !== 'neco heading e2e' );
	// Counter text is not in Chrome's accessibility tree; a custom number (attr) is, and the
	// decorative level label is hidden with CSS alt text.
	t.check( 'heading: accessible names (custom number read, level label hidden)', headingNames.slice( 0, 7 ), [ '概要', '背景', '課題', '方針', '手順', 'A 特別', 'ラベル付き' ] );
	t.check(
		'heading: automatic numbering restarts H3 on each H2',
		await gpage.$$eval( 'main .wp-block-neco-heading', ( els ) =>
			els.slice( 0, 6 ).map( ( el ) => {
				const cs = getComputedStyle( el );
				return `${ cs.counterReset }|${ cs.counterIncrement }|${ getComputedStyle( el, '::before' ).content }`;
			} )
		),
		[
			'neco-h3 0 neco-h4 0|neco-h2 1|counter(neco-h2)',
			'neco-h4 0|neco-h3 1|counter(neco-h3)',
			'neco-h4 0|neco-h3 1|counter(neco-h3)',
			'neco-h3 0 neco-h4 0|neco-h2 1|"STEP " counter(neco-h2)',
			'neco-h4 0|neco-h3 1|counter(neco-h3)',
			'neco-h4 0|neco-h3 1|"A"',
		]
	);

	// Entrance animations (Motion): armed below the fold, played when scrolled into view.
	const draw = gpage.locator( 'main .wp-block-neco-heading' ).nth( 7 );
	// Below the fold the entrance waits either "pending" (kept at its place and hidden with
	// visibility, used when the observer runs) or "armed" (its starting state, opacity 0).
	const waiting = ( el ) => {
		const text = el.querySelector( '.neco-heading__text' );
		const own = getComputedStyle( el );
		const inner = getComputedStyle( text );
		return {
			state: [ 'is-neco-pending', 'is-neco-armed' ].filter( ( c ) => el.classList.contains( c ) ),
			hidden: own.visibility === 'hidden' || inner.visibility === 'hidden' || inner.opacity === '0',
			done: el.classList.contains( 'is-neco-done' ),
		};
	};
	const before = await draw.evaluate( waiting );
	t.check( 'heading anim: waits below the fold, hidden (pending or armed)', { waiting: before.state.length === 1, hidden: before.hidden, done: before.done }, { waiting: true, hidden: true, done: false } );
	await draw.scrollIntoViewIfNeeded();
	await gpage.waitForFunction( () => document.querySelectorAll( 'main .wp-block-neco-heading.is-neco-done' ).length >= 2, null, { timeout: 8000 } );
	t.check(
		'heading anim: finished with text and line fully visible',
		await draw.evaluate( ( el ) => [ getComputedStyle( el.querySelector( '.neco-heading__text' ) ).opacity, getComputedStyle( el, '::after' ).opacity, getComputedStyle( el, '::after' ).scale, getComputedStyle( el ).visibility, el.classList.contains( 'is-neco-pending' ) ] ),
		[ '1', '1', 'none', 'visible', false ]
	);
	const chars = gpage.locator( 'main .wp-block-neco-heading' ).nth( 8 );
	t.check(
		'heading anim: one unit per character, text read once',
		await chars.evaluate( ( el ) => [ el.querySelectorAll( '.neco-rv-unit' ).length, el.querySelector( '.screen-reader-text' )?.textContent ] ),
		[ 5, '一文字ずつ' ]
	);
	await headingVisitor.close();

	const reduced = await browser.newContext( { viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' } );
	const grpage = await reduced.newPage();
	await grpage.goto( `${ BASE }/?page_id=${ headingPost }`, { waitUntil: 'load' } );
	t.check(
		'heading anim: reduced motion shows headings without animation',
		await grpage.locator( 'main .wp-block-neco-heading' ).nth( 7 ).evaluate( ( el ) => [ el.classList.contains( 'is-neco-armed' ), getComputedStyle( el.querySelector( '.neco-heading__text' ) ).opacity ] ),
		[ false, '1' ]
	);
	await reduced.close();

	t.check( 'blocks: no JavaScript errors', errors, [] );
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
	await browser.close();
	t.done();
}
