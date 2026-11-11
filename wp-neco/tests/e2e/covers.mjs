/**
 * Cover-type blocks (Suzaku rebuilds) and WP-NECO レイヤー. Ported test points from the Suzaku
 * suite: pin phases, background parallax, history restore, text only, edge joining and spacing.
 *
 *   node tests/e2e/covers.mjs
 */
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, testImage, wp } from './wp.mjs';

const t = runner( 'WP-NECO covers e2e' );
const browser = await launch();
const cleanup = [];
const IMG = testImage();

const until = async ( fn, timeout = 6000 ) => {
	const end = Date.now() + timeout;
	while ( Date.now() < end ) {
		const v = await fn();
		if ( v ) {
			return v;
		}
		await new Promise( ( r ) => setTimeout( r, 60 ) );
	}
	return false;
};

const scrollTo = async ( page, y ) => {
	await page.evaluate( ( v ) => window.scrollTo( 0, v ), y );
	await page.waitForTimeout( 120 );
};

try {
	const context = await browser.newContext( { viewport: { width: 1440, height: 900 } } );
	await context.addCookies( adminCookies() );
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( error.message ) );

	const postId = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=neco covers e2e', '--porcelain' );
	cleanup.push( postId );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );

	await page.evaluate( ( img ) => {
		const { createBlock } = window.wp.blocks;
		const pic = { id: 1, url: img, alt: 'テスト画像' };
		const fx = ( ...anim ) => ( { v: 1, anim } );
		window.wp.data.dispatch( 'core/block-editor' ).insertBlocks( [
			createBlock( 'neco/shaped-cover', {
				align: 'full',
				heading: 'タイピングする見出し',
				body: '本文',
				buttonText: '詳しく',
				buttonUrl: 'https://example.com/',
				background: pic,
				foreground: pic,
				necoFx: fx( { id: 'rv', trigger: 'inview', effect: 'text.typing' }, { id: 'bg', effect: 'scroll.bg-parallax', params: { strength: 60 } } ),
			} ),
			createBlock( 'neco/shaped-cover', {
				align: 'full',
				layout: 'text-only',
				heading: 'スクロールで現れる文字',
				background: pic,
				topShape: { type: 'wave', height: 72 },
				bottomShape: { type: 'none' },
				necoFx: fx( { id: 'sr', effect: 'scroll.blur-reveal', params: { blur: 12, start: 80, distance: 40 } } ),
			} ),
			createBlock( 'neco/shaped-cover', {
				align: 'full',
				layout: 'text-only',
				heading: 'ホバーで現れる文字',
				background: pic,
				spacing: { desktop: 40, mobile: 12 },
				necoFx: { v: 1, interact: [ { id: 'hv', trigger: 'hover', effect: 'hover.blur-reveal', params: { blur: 10 } } ] },
			} ),
			createBlock( 'neco/split-cover', { align: 'full', image: pic, heading: 'スプリット', body: '半分ずつ', necoFx: fx( { id: 'rv', trigger: 'inview', effect: 'cover.side-in' } ) } ),
			createBlock( 'neco/image-text-box', { image: pic, heading: 'ボックス', body: '重ねたパネル', overlap: 15 } ),
			createBlock( 'neco/pinned', {
				image: pic,
				heading: 'ピン止め',
				pinDefaults: true,
				necoFx: fx( {
					id: 'pn',
					effect: 'scroll.pin',
					params: { distance: 300, distanceMobile: 200, enter: 'fade', enterRatio: 20, middle: 'zoom-in', middleRatio: 60, exit: 'up', exitRatio: 20, strength: 50, mediaOnly: true },
				} ),
			} ),
			createBlock( 'neco/layer', { minHeight: 400 }, [
				createBlock( 'neco/layer-item', { x: 0, y: 0, w: 60, z: 1 }, [ createBlock( 'core/paragraph', { content: '最初の項目（背面）' } ) ] ),
				createBlock( 'neco/layer-item', { x: 40, y: 30, w: 50, z: 5 }, [ createBlock( 'core/paragraph', { content: '二番目（前面）' } ) ] ),
			] ),
			createBlock( 'core/spacer', { height: '900px' } ),
		] );
	}, IMG );
	await page.waitForTimeout( 800 );
	t.check(
		'editor: all blocks valid when inserted',
		await page.evaluate( () => window.wp.data.select( 'core/block-editor' ).getBlocks().filter( ( b ) => ! b.isValid ).map( ( b ) => b.name ) ),
		[]
	);
	await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
	await until( () => page.evaluate( () => ! window.wp.data.select( 'core/editor' ).isSavingPost() && ! window.wp.data.select( 'core/editor' ).isEditedPostDirty() ), 20000 );
	await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );
	await page.waitForTimeout( 800 );
	const reloaded = await page.evaluate( () => {
		const walk = ( list ) => list.flatMap( ( b ) => [ b, ...walk( b.innerBlocks ) ] );
		return walk( window.wp.data.select( 'core/block-editor' ).getBlocks() ).map( ( b ) => `${ b.name }:${ b.isValid }` );
	} );
	t.check( 'editor: valid after save and reload', reloaded.filter( ( x ) => x.endsWith( ':false' ) ), [] );
	t.check( 'editor: block count', reloaded.length, 12 );

	/* ---------------------------------------------------------------- public page, desktop */
	const visitor = await browser.newContext( { viewport: { width: 1280, height: 800 } } );
	const v = await visitor.newPage();
	v.on( 'pageerror', ( error ) => errors.push( error.message ) );
	await v.goto( `${ BASE }/?page_id=${ postId }`, { waitUntil: 'load' } );
	const covers = v.locator( '.wp-block-neco-shaped-cover' );

	const first = await covers.nth( 0 ).evaluate( ( el ) => ( {
		width: Math.round( el.getBoundingClientRect().width ),
		mask: getComputedStyle( el ).maskImage.includes( 'data:image/svg+xml' ),
		media: !! el.querySelector( '.neco-cover__media img' ),
		button: el.querySelector( '.neco-cover__button' )?.getAttribute( 'href' ),
	} ) );
	t.check( 'cover: full width, shaped edge mask, photo and button', first, { width: 1280, mask: true, media: true, button: 'https://example.com/' } );
	t.check(
		'cover: typing splits only the main text (link left intact)',
		await covers.nth( 0 ).evaluate( ( el ) => [ el.querySelectorAll( '.neco-cover__heading .neco-rv-unit' ).length, el.querySelectorAll( '.neco-cover__button .neco-rv-unit' ).length, el.querySelector( '.neco-cover__heading .screen-reader-text' )?.textContent ] ),
		[ 10, 0, 'タイピングする見出し' ]
	);

	const bgBefore = await covers.nth( 0 ).evaluate( ( el ) => el.style.getPropertyValue( '--neco-bgpx-y' ) );
	await scrollTo( v, 300 );
	const bgAfter = await covers.nth( 0 ).evaluate( ( el ) => el.style.getPropertyValue( '--neco-bgpx-y' ) );
	t.check( 'cover: background parallax moves with scroll', bgBefore !== bgAfter && bgAfter !== '', true );

	const second = covers.nth( 1 );
	const joined = await second.evaluate( ( el ) => ( {
		margin: parseFloat( getComputedStyle( el ).marginTop ),
		top: parseFloat( getComputedStyle( el ).getPropertyValue( '--neco-top' ) ) || null,
		textOnly: el.classList.contains( 'is-text-only' ) && ! el.querySelector( '.neco-cover__media' ),
	} ) );
	t.check( 'cover: text only has no photo', joined.textOnly, true );
	t.check( 'cover: shaped edges join (negative margin = edge height)', joined.margin < -40, true );
	const third = await covers.nth( 2 ).evaluate( ( el ) => getComputedStyle( el ).marginTop );
	t.check( 'cover: manual spacing to the previous block', third, '40px' );

	const srTop = await second.evaluate( ( el ) => el.getBoundingClientRect().top + window.scrollY );
	await scrollTo( v, srTop - 800 * 0.9 );
	const pStart = await second.evaluate( ( el ) => parseFloat( el.style.getPropertyValue( '--neco-sr-p' ) ) );
	await scrollTo( v, srTop - 800 * 0.2 );
	const pEnd = await second.evaluate( ( el ) => [ parseFloat( el.style.getPropertyValue( '--neco-sr-p' ) ), getComputedStyle( el.querySelector( '.neco-cover__content' ) ).opacity ] );
	t.check( 'scroll blur reveal: starts hidden, completes after the distance', [ pStart, pEnd[ 0 ], pEnd[ 1 ] ], [ 0, 1, '1' ] );

	const hover = covers.nth( 2 );
	await hover.scrollIntoViewIfNeeded();
	await v.mouse.move( 5, 5 );
	await v.waitForTimeout( 500 );
	const hidden = await hover.evaluate( ( el ) => getComputedStyle( el.querySelector( '.neco-cover__content' ) ).opacity );
	const box = await hover.boundingBox();
	await v.mouse.move( box.x + box.width / 2, box.y + box.height / 2 );
	await v.waitForTimeout( 700 );
	const shown = await hover.evaluate( ( el ) => [ getComputedStyle( el.querySelector( '.neco-cover__content' ) ).opacity, getComputedStyle( el.querySelector( '.neco-cover__bg' ) ).filter ] );
	t.check( 'hover blur reveal: text appears and background blurs on hover', [ hidden, shown[ 0 ], shown[ 1 ] ], [ '0', '1', 'blur(10px)' ] );

	const split = v.locator( '.wp-block-neco-split-cover' );
	await split.scrollIntoViewIfNeeded();
	await until( () => split.evaluate( ( el ) => el.classList.contains( 'is-neco-done' ) ) );
	const splitLayout = await split.evaluate( ( el ) => {
		const m = el.querySelector( '.neco-cover__media' ).getBoundingClientRect();
		const c = el.querySelector( '.neco-cover__content' ).getBoundingClientRect();
		return [ Math.round( m.width ), Math.round( c.width ), Math.round( m.right ) === Math.round( c.left ) ];
	} );
	t.check( 'split: image and text 50/50 without a gap', splitLayout, [ 640, 640, true ] );
	await until( () => split.evaluate( ( el ) => el.classList.contains( 'is-neco-done' ) ) );
	t.check( 'split: side-in entrance finished', await split.evaluate( ( el ) => [ el.dataset.necoRv, getComputedStyle( el.querySelector( '.neco-cover__content' ) ).opacity ] ), [ 'cover-side-in', '1' ] );

	const boxBlock = v.locator( '.wp-block-neco-image-text-box' );
	t.check(
		'box: the text panel overlaps the photo',
		await boxBlock.evaluate( ( el ) => el.querySelector( '.neco-cover__content' ).getBoundingClientRect().left < el.querySelector( '.neco-cover__media' ).getBoundingClientRect().right ),
		true
	);

	const pinned = v.locator( '.wp-block-neco-pinned' );
	const pin = await pinned.evaluate( ( el ) => ( { pinned: el.classList.contains( 'is-neco-pinned' ), height: Math.round( el.getBoundingClientRect().height ) } ) );
	t.check( 'pin: scene length is 300% of the viewport', pin, { pinned: true, height: 2400 } );
	const pinTop = await pinned.evaluate( ( el ) => el.getBoundingClientRect().top + window.scrollY );
	const range = 2400 - 800;
	const frame = async ( p ) => {
		await scrollTo( v, pinTop + range * p );
		return pinned.evaluate( ( el ) => {
			const media = el.querySelector( '.neco-pinned__media' );
			const content = el.querySelector( '.neco-pinned__content' );
			const stage = el.querySelector( '.neco-pinned__stage' ).getBoundingClientRect();
			return {
				stageTop: Math.round( stage.top ),
				mediaO: Number( media.style.opacity ),
				mediaScale: new DOMMatrix( getComputedStyle( media ).transform ).a,
				contentScale: new DOMMatrix( getComputedStyle( content ).transform ).a,
				contentY: new DOMMatrix( getComputedStyle( content ).transform ).f,
			};
		} );
	};
	const start = await frame( 0.05 );
	const middle = await frame( 0.6 );
	const exit = await frame( 0.97 );
	t.check( 'pin: entrance fades in while the stage stays at the top', [ start.stageTop, start.mediaO < 1 ], [ 0, true ] );
	t.check( 'pin: middle zooms only the image (text stays still)', [ middle.mediaO, middle.mediaScale > 1.05, middle.contentScale ], [ 1, true, 1 ] );
	t.check( 'pin: exit moves up and fades', [ exit.contentY < 0, exit.mediaO < 0.5 ], [ true, true ] );

	// History restore: reload in the middle of the scene keeps the right frame.
	await scrollTo( v, pinTop + range * 0.6 );
	await v.reload( { waitUntil: 'load' } );
	await v.waitForTimeout( 400 );
	const restored = await v.locator( '.wp-block-neco-pinned' ).evaluate( ( el ) => [ el.classList.contains( 'is-neco-pinned' ), Number( el.querySelector( '.neco-pinned__media' ).style.opacity ) ] );
	t.check( 'pin: page restored mid-scene shows the middle frame', restored, [ true, 1 ] );

	const layer = await v.locator( '.wp-block-neco-layer' ).evaluate( ( el ) => {
		const [ a, b ] = el.querySelectorAll( ':scope > .wp-block-neco-layer-item' );
		const box = el.getBoundingClientRect();
		const rb = b.getBoundingClientRect();
		return {
			position: getComputedStyle( a ).position,
			left: Math.round( ( ( rb.left - box.left ) / box.width ) * 100 ),
			width: Math.round( ( rb.width / box.width ) * 100 ),
			z: [ getComputedStyle( a ).zIndex, getComputedStyle( b ).zIndex ],
			order: [ a.textContent.trim(), b.textContent.trim() ],
		};
	} );
	t.check( 'layer: items placed by % with z order, DOM order kept', layer, { position: 'absolute', left: 40, width: 50, z: [ '1', '5' ], order: [ '最初の項目（背面）', '二番目（前面）' ] } );
	await visitor.close();

	/* ---------------------------------------------------------------- phone */
	const phone = await browser.newContext( { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } );
	const m = await phone.newPage();
	await m.goto( `${ BASE }/?page_id=${ postId }`, { waitUntil: 'load' } );
	const mobile = await m.evaluate( () => ( {
		overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
		split: ( () => {
			const el = document.querySelector( '.wp-block-neco-split-cover' );
			const media = el.querySelector( '.neco-cover__media' ).getBoundingClientRect();
			const content = el.querySelector( '.neco-cover__content' ).getBoundingClientRect();
			return [ Math.round( media.height ), media.bottom <= content.top + 1 ];
		} )(),
		layer: getComputedStyle( document.querySelector( '.wp-block-neco-layer-item' ) ).position,
		spacing: getComputedStyle( document.querySelectorAll( '.wp-block-neco-shaped-cover' )[ 2 ] ).marginTop,
		hoverText: getComputedStyle( document.querySelectorAll( '.wp-block-neco-shaped-cover' )[ 2 ].querySelector( '.neco-cover__content' ) ).opacity,
		pinHeight: Math.round( document.querySelector( '.wp-block-neco-pinned' ).getBoundingClientRect().height ),
	} ) );
	t.check( 'phone: no sideways page scroll', mobile.overflow, true );
	t.check( 'phone: split stacks image (280px) over text', mobile.split, [ 280, true ] );
	t.check( 'phone: layer items stack in reading order', mobile.layer, 'relative' );
	t.check( 'phone: mobile spacing and touch shows hover text', [ mobile.spacing, mobile.hoverText ], [ '12px', '1' ] );
	t.check( 'phone: mobile pin length (200%)', mobile.pinHeight, 844 * 2 );
	await phone.close();

	/* ---------------------------------------------------------------- reduced motion */
	const calm = await browser.newContext( { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' } );
	const r = await calm.newPage();
	await r.goto( `${ BASE }/?page_id=${ postId }`, { waitUntil: 'load' } );
	const still = await r.evaluate( () => ( {
		pinned: document.querySelector( '.wp-block-neco-pinned' ).classList.contains( 'is-neco-pinned' ),
		typing: document.querySelectorAll( '.neco-rv-unit' ).length,
		split: document.querySelector( '.wp-block-neco-split-cover' ).classList.contains( 'is-neco-armed' ),
	} ) );
	t.check( 'reduced motion: no pin scene, no typing, no entrance', still, { pinned: false, typing: 0, split: false } );
	await calm.close();

	t.check( 'covers: no JavaScript errors', errors, [] );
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
