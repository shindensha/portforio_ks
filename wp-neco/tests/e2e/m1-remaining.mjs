/** Regression checks for the M1 additions, including editor operations and public output. */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, wp } from './wp.mjs';
const t = runner( 'WP-NECO M1 additions' );
const browser = await launch();
let id;
try {
	const context = await browser.newContext( {
		viewport: { width: 1440, height: 1000 },
	} );
	await context.addCookies( adminCookies() );
	const page = await context.newPage();
	id = wp(
		'post',
		'create',
		'--post_type=page',
		'--post_status=publish',
		'--post_title=M1 regression',
		'--porcelain'
	);
	await openEditor(
		page,
		`${ BASE }/wp-admin/post.php?post=${ id }&action=edit`
	);
	const cid = await page.evaluate( () => {
		const w = window.wp;
		const b = w.blocks.createBlock(
			'core/group',
			{
				style: {
					spacing: { padding: { top: '20px', bottom: '20px' } },
				},
				necoId: 'm1probe1',
			},
			[
				w.blocks.createBlock( 'core/paragraph', {
					content: '調整を検証する本文',
				} ),
			]
		);
		w.data.dispatch( 'core/block-editor' ).resetBlocks( [ b ] );
		w.data.dispatch( 'core/block-editor' ).selectBlock( b.clientId );
		return b.clientId;
	} );
	const attrs = () =>
		page.evaluate(
			( cid ) =>
				window.wp.data
					.select( 'core/block-editor' )
					.getBlockAttributes( cid ),
			cid
		);
	const handle = page.locator(
		'.neco-drag__handle[data-neco-size="paddingTop"]'
	);
	await handle.waitFor();
	t.check(
		'drag: handles are exposed as keyboard sliders',
		await handle.getAttribute( 'role' ),
		'slider'
	);
	await handle.focus();
	await handle.press( 'Alt+ArrowUp' );
	await page.waitForTimeout( 100 );
	const changed = ( await attrs() ).style.spacing.padding.top;
	t.ok( 'drag: keyboard changes the padding', changed !== '20px' );
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).undo()
	);
	t.check(
		'drag: one undo restores padding',
		( await attrs() ).style.spacing.padding.top,
		'20px'
	);
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).setDeviceType( 'Mobile' )
	);
	await handle.focus();
	await handle.press( 'Alt+ArrowUp' );
	await page.waitForTimeout( 100 );
	t.check(
		'drag: mobile leaves PC padding intact',
		( await attrs() ).style.spacing.padding.top,
		'20px'
	);
	t.ok(
		'drag: mobile value stored separately',
		Boolean( ( await attrs() ).necoSize?.mobile?.paddingTop )
	);
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).savePost()
	);
	await page.waitForFunction(
		() =>
			! window.wp.data.select( 'core/editor' ).isSavingPost() &&
			! window.wp.data.select( 'core/editor' ).isEditedPostDirty()
	);
	await openEditor(
		page,
		`${ BASE }/wp-admin/post.php?post=${ id }&action=edit`
	);
	t.ok(
		'save: reloaded block is valid',
		await page.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.every( ( b ) => b.isValid )
		)
	);
	await context.close();
	const visitor = await browser.newContext( {
		viewport: { width: 390, height: 844 },
	} );
	const front = await visitor.newPage();
	await front.goto( `${ BASE }/?page_id=${ id }`, { waitUntil: 'load' } );
	t.check(
		'public: page fits mobile viewport',
		await front.evaluate(
			() => document.documentElement.scrollWidth <= innerWidth
		),
		true
	);
	t.ok(
		'public: device size styles printed',
		( await front.content() ).includes( 'neco-b-m1probe1' )
	);
	await visitor.close();
	// Store a known provider's markup without contacting it; intercept browser requests too.
	const embed = {
		url: 'https://soundcloud.com/neco/track',
		kind: 'oembed',
		provider: 'SoundCloud',
		facade: true,
		html: '<iframe src="https://w.soundcloud.com/player/?url=probe" title="Test audio"></iframe>',
	};
	wp(
		'post',
		'update',
		id,
		'--post_content=<!-- wp:neco/smart-embed ' +
			JSON.stringify( embed ) +
			' /-->'
	);
	const embeds = await browser.newContext();
	const requests = [];
	await embeds.route( '**/*soundcloud.com/**', ( route ) => {
		requests.push( route.request().url() );
		return route.fulfill( {
			body: '<p>Provider fixture</p>',
			contentType: 'text/html',
		} );
	} );
	const e = await embeds.newPage();
	await e.goto( `${ BASE }/?page_id=${ id }`, { waitUntil: 'load' } );
	t.check(
		'oembed: provider untouched before activation',
		requests.length,
		0
	);
	t.check(
		'oembed: no active iframe before activation',
		await e.locator( 'iframe' ).count(),
		0
	);
	await e.locator( '.neco-embed__facade' ).click();
	await e.locator( '.neco-embed__oembed iframe' ).waitFor();
	t.check(
		'oembed: activation creates a labelled frame',
		await e.locator( 'iframe' ).getAttribute( 'title' ),
		'Test audio'
	);
	await embeds.close();
} catch ( error ) {
	t.ok( `suite completed: ${ error.message }`, false );
	throw error;
} finally {
	if ( id ) wp( 'post', 'delete', id, '--force' );
	await browser.close();
	t.done();
}
