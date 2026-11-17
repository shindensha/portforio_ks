// ヘッダー・フッタースタジオ: the public header and footer — fixed / transparent / scrolled bar,
// shrink, hide on scroll, reading progress, header area scroll effect, hover and dropdowns,
// the phone menu (open, focus, Esc, sub menus, animations), the notice, back-to-top, the
// footer coming in, logo tone and the presets.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-hs-' ) );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/header-studio.php' ), dir ], { encoding: 'utf8' } );
check( 'header studio markup builds (PHP checks pass)', php.status === 0, php.stdout + php.stderr );
const runtime = readFileSync( path.join( root, 'plugin/build/header-studio-runtime.js' ), 'utf8' );
for ( const file of readdirSync( dir ).filter( ( f ) => f.endsWith( '.html' ) ) ) {
	const html = readFileSync( path.join( dir, file ), 'utf8' ).replace( '</body>', `<script type="module">${ runtime }</script></body>` );
	writeFileSync( path.join( dir, file ), html );
}
const url = ( name ) => 'file://' + path.join( dir, name + '.html' );
const shots = process.env.NECO_SHOTS || '';

const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const open = async ( name, width = 1280, height = 800 ) => {
	const p = await browser.newPage( { viewport: { width, height } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	p.on( 'console', ( m ) => m.type() === 'error' && ! /ERR_FILE_NOT_FOUND|Failed to load resource/.test( m.text() ) && errors.push( m.text() ) );
	await p.goto( url( name ) );
	await p.waitForTimeout( 250 );
	return { p, errors };
};
const scroll = async ( p, y ) => {
	await p.evaluate( ( y ) => window.scrollTo( 0, y ), y );
	await p.waitForTimeout( 450 );
};
const state = ( p ) =>
	p.evaluate( () => {
		const hs = document.querySelector( '.neco-hs' );
		const bar = hs.querySelector( '.neco-hs__bar' );
		const inner = hs.querySelector( '.neco-hs__inner' );
		const hero = hs.querySelector( '.neco-hs__hero' );
		const cs = getComputedStyle( bar );
		return {
			cls: hs.className,
			position: cs.position,
			bg: cs.backgroundColor,
			color: cs.color,
			opacity: Number( cs.opacity ),
			transform: cs.transform,
			barTop: Math.round( bar.getBoundingClientRect().top ),
			barBottom: Math.round( bar.getBoundingClientRect().bottom ),
			innerH: Math.round( inner.getBoundingClientRect().height ),
			heroTop: hero ? Math.round( hero.getBoundingClientRect().top + window.scrollY ) : null,
			read: Number( hs.style.getPropertyValue( '--hs-read' ) || 0 ),
			p: Number( hs.style.getPropertyValue( '--hs-p' ) || 0 ),
			navShown: getComputedStyle( hs.querySelector( '.neco-hs__nav' ) ).display !== 'none',
			toggleShown: getComputedStyle( hs.querySelector( '.neco-hs__toggle' ) ).display !== 'none',
		};
	} );

// ---------- PC: transparent, sticky, shrink, progress, parallax ----------
{
	const { p, errors } = await open( 'default' );
	let s = await state( p );
	check( 'bar is fixed (sticky)', s.position === 'fixed', s.position );
	check( 'transparent over the header area at the top', s.bg === 'rgba(0, 0, 0, 0)' && ! s.cls.includes( 'is-scrolled' ), s.bg );
	check( 'header area starts under the bar (overlay)', s.heroTop === 0, String( s.heroTop ) );
	check( 'PC shows the menu, not the toggle', s.navShown && ! s.toggleShown );
	const title = await p.evaluate( () => {
		const t = document.querySelector( '.neco-hs__title' );
		return { size: getComputedStyle( t ).fontSize, top: t.getBoundingClientRect().top, color: getComputedStyle( t ).color };
	} );
	check( 'title size and color', title.size === '40px' && title.color === 'rgb(255, 255, 255)', JSON.stringify( title ) );
	if ( shots ) {
		await p.screenshot( { path: path.join( shots, 'hs-default-top.png' ) } );
	}
	await scroll( p, 260 );
	s = await state( p );
	check( 'scrolled: solid background', s.cls.includes( 'is-scrolled' ) && s.bg === 'rgba(255, 255, 255, 0.95)', s.bg );
	check( 'scrolled: dark text', s.color === 'rgb(30, 30, 30)', s.color );
	check( 'scrolled: bar shrinks to 60px', s.innerH === 60, String( s.innerH ) );
	check( 'reading progress moves', s.read > 0 && s.read < 1, String( s.read ) );
	check( 'header area scroll progress (--hs-p)', s.p > 0, String( s.p ) );
	const bgMove = await p.evaluate( () => getComputedStyle( document.querySelector( '.neco-hs__hero-bg' ) ).transform );
	check( 'parallax moves the background', bgMove !== 'none' && ! bgMove.endsWith( ', 0)' ), bgMove );
	if ( shots ) {
		await p.screenshot( { path: path.join( shots, 'hs-default-scrolled.png' ) } );
	}
	await scroll( p, 0 );

	// The studio preview can show the scrolled bar without scrolling.
	await p.evaluate( () => {
		document.documentElement.dataset.necoHsState = 'scrolled';
		window.dispatchEvent( new Event( 'scroll' ) );
	} );
	await p.waitForTimeout( 400 );
	const forced = await state( p );
	check( 'forced scrolled look at the top (studio preview)', forced.cls.includes( 'is-scrolled' ) && forced.bg === 'rgba(255, 255, 255, 0.95)', forced.bg );
	await p.evaluate( () => {
		delete document.documentElement.dataset.necoHsState;
		window.dispatchEvent( new Event( 'scroll' ) );
	} );
	await p.waitForTimeout( 400 );
	check( 'back to the top look', ! ( await state( p ) ).cls.includes( 'is-scrolled' ) );

	// Hover underline and dropdown.
	const link = p.locator( '.neco-hs__menu > li:first-child > a' );
	await link.hover();
	await p.waitForTimeout( 450 );
	const under = await p.evaluate( () => getComputedStyle( document.querySelector( '.neco-hs__menu > li:first-child > a' ), '::after' ).transform );
	check( 'hover: underline grows', under === 'matrix(1, 0, 0, 1, 0, 0)' || under === 'none', under );
	await p.locator( '.neco-hs__menu > li.has-sub' ).hover();
	await p.waitForTimeout( 400 );
	const sub = await p.evaluate( () => {
		const el = document.querySelector( '.neco-hs__menu > li.has-sub > .neco-hs__sub' );
		return { opacity: getComputedStyle( el ).opacity, visibility: getComputedStyle( el ).visibility };
	} );
	check( 'hover opens the dropdown', sub.opacity === '1' && sub.visibility === 'visible', JSON.stringify( sub ) );
	await p.mouse.move( 640, 600 );
	await p.waitForTimeout( 400 );
	const closed = await p.evaluate( () => getComputedStyle( document.querySelector( '.neco-hs__menu > li.has-sub > .neco-hs__sub' ) ).visibility );
	check( 'dropdown closes when the mouse leaves', closed === 'hidden', closed );
	await p.click( '.neco-hs__menu .neco-hs__sub-toggle' );
	await p.waitForTimeout( 350 );
	const clickOpen = await p.evaluate( () => ( { open: document.querySelector( '.neco-hs__menu > li.has-sub' ).classList.contains( 'is-open' ), expanded: document.querySelector( '.neco-hs__menu .neco-hs__sub-toggle' ).getAttribute( 'aria-expanded' ) } ) );
	check( 'dropdown opens by its button (keyboard / touch)', clickOpen.open && clickOpen.expanded === 'true' );

	// Notice.
	check( 'notice bar shown', await p.locator( '.neco-hs__notice' ).count() === 1 );
	const before = ( await state( p ) ).barBottom;
	await p.click( '.neco-hs__notice-close' );
	await p.waitForTimeout( 200 );
	const after = await state( p );
	check( 'notice closes and the bar gets shorter', ( await p.locator( '.neco-hs__notice' ).count() ) === 0 && after.barBottom < before, `${ before } → ${ after.barBottom }` );
	await p.reload();
	await p.waitForTimeout( 250 );
	check( 'closed notice stays closed', ( await p.locator( '.neco-hs__notice' ).count() ) === 0 );

	// Back to top and footer.
	check( 'back-to-top hidden at the top', await p.evaluate( () => ! document.querySelector( '.neco-hf__top' ).classList.contains( 'is-visible' ) ) );
	const footerReady = await p.evaluate( () => document.querySelector( '.neco-hf' ).className );
	check( 'footer waits to come in', footerReady.includes( 'is-anim-ready' ) && ! footerReady.includes( 'is-in' ), footerReady );
	await scroll( p, 99999 );
	await p.waitForTimeout( 300 );
	const foot = await p.evaluate( () => ( { cls: document.querySelector( '.neco-hf' ).className, top: document.querySelector( '.neco-hf__top' ).classList.contains( 'is-visible' ), op: getComputedStyle( document.querySelector( '.neco-hf__inner' ) ).opacity } ) );
	check( 'footer comes in', foot.cls.includes( 'is-in' ), foot.cls );
	check( 'back-to-top shows after scrolling', foot.top );
	const shape = await p.evaluate( () => {
		const f = document.querySelector( '.neco-hf' );
		const bg = getComputedStyle( f.querySelector( '.neco-hf__bg' ) );
		const mask = bg.maskImage || bg.webkitMaskImage || '';
		return { mask: mask.includes( 'data:image/svg+xml' ) && mask.includes( 'linear-gradient' ), pad: getComputedStyle( f ).paddingTop, bg: bg.backgroundColor, svg: decodeURIComponent( getComputedStyle( f ).getPropertyValue( '--hf-shape-mask' ) ).includes( 'scale(1 -1)' ) };
	} );
	check( 'footer top edge is a mask of its background (shape upside down)', shape.mask && shape.svg && shape.pad === '124px' && shape.bg === 'rgb(14, 26, 43)', JSON.stringify( shape ) );
	if ( shots ) {
		await p.screenshot( { path: path.join( shots, 'hs-default-footer.png' ) } );
	}
	await p.click( '.neco-hf__top' );
	await p.waitForTimeout( 1500 );
	check( 'back-to-top scrolls up', ( await p.evaluate( () => window.scrollY ) ) < 5 );
	check( 'no errors on the page (PC)', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}

// ---------- Phone: menu panel ----------
{
	const { p, errors } = await open( 'default', 390, 760 );
	await p.evaluate( () => localStorage.clear() );
	let s = await state( p );
	check( 'phone hides the menu and shows the toggle', ! s.navShown && s.toggleShown );
	check( 'phone bar height', s.innerH === 64, String( s.innerH ) );
	const toggleBox = await p.locator( '.neco-hs__toggle' ).boundingBox();
	check( 'toggle size', Math.round( toggleBox.width ) === 52 && Math.round( toggleBox.height ) === 52, JSON.stringify( toggleBox ) );
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 1100 );
	const opened = await p.evaluate( () => {
		const panel = document.getElementById( 'neco-hs-panel' );
		const inner = panel.querySelector( '.neco-hs__panel-inner' );
		const toggle = document.querySelector( '.neco-hs__toggle' );
		return {
			hidden: panel.hidden,
			open: document.querySelector( '.neco-hs' ).classList.contains( 'is-panel-open' ),
			expanded: toggle.getAttribute( 'aria-expanded' ),
			label: toggle.getAttribute( 'aria-label' ),
			left: Math.round( inner.getBoundingClientRect().left ),
			focusInPanel: panel.contains( document.activeElement ),
			locked: document.documentElement.style.overflow === 'hidden',
			itemOpacity: getComputedStyle( panel.querySelector( '.neco-hs__pmenu > li:last-child' ) ).opacity,
			toggleAbove: document.elementFromPoint( toggle.getBoundingClientRect().left + 20, toggle.getBoundingClientRect().top + 20 )?.closest( '.neco-hs__toggle' ) === toggle,
		};
	} );
	check( 'toggle opens the phone menu', ! opened.hidden && opened.open && opened.expanded === 'true' && opened.label === 'メニューを閉じる', JSON.stringify( opened ) );
	check( 'slides in from the right to 80% width', opened.left === 78, String( opened.left ) );
	check( 'focus moves into the menu, page is locked', opened.focusInPanel && opened.locked );
	check( 'items come in one by one', opened.itemOpacity === '1', opened.itemOpacity );
	check( 'toggle stays on top to close', opened.toggleAbove );
	if ( shots ) {
		await p.screenshot( { path: path.join( shots, 'hs-phone-open.png' ) } );
	}
	// Focus stays inside.
	for ( let i = 0; i < 25; i++ ) {
		await p.keyboard.press( 'Tab' );
	}
	const trapped = await p.evaluate( () => document.getElementById( 'neco-hs-panel' ).contains( document.activeElement ) || document.activeElement === document.querySelector( '.neco-hs__toggle' ) );
	check( 'focus is kept in the menu', trapped );
	// Sub menu.
	await p.click( '.neco-hs__pmenu .neco-hs__sub-toggle' );
	await p.waitForTimeout( 200 );
	const subShown = await p.evaluate( () => getComputedStyle( document.querySelector( '.neco-hs__pmenu .neco-hs__sub' ) ).display );
	check( 'sub menu opens in the phone menu', subShown === 'block', subShown );
	await p.keyboard.press( 'Escape' );
	await p.waitForTimeout( 800 );
	const shut = await p.evaluate( () => ( {
		hidden: document.getElementById( 'neco-hs-panel' ).hidden,
		expanded: document.querySelector( '.neco-hs__toggle' ).getAttribute( 'aria-expanded' ),
		focus: document.activeElement === document.querySelector( '.neco-hs__toggle' ),
		locked: document.documentElement.style.overflow === 'hidden',
	} ) );
	check( 'Esc closes and returns focus to the toggle', shut.hidden && shut.expanded === 'false' && shut.focus && ! shut.locked, JSON.stringify( shut ) );
	s = await state( p );
	check( 'title is the phone size', ( await p.evaluate( () => getComputedStyle( document.querySelector( '.neco-hs__title' ) ).fontSize ) ) === '26px' );
	check( 'no errors on the page (phone)', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}

// ---------- Smart hide, circle menu, text toggle ----------
{
	const { p, errors } = await open( 'smart' );
	await scroll( p, 700 );
	await scroll( p, 900 );
	let s = await state( p );
	check( 'smart: hides when going down', s.cls.includes( 'is-hidden' ) && s.opacity === 0, `${ s.cls } ${ s.opacity }` );
	await scroll( p, 800 );
	s = await state( p );
	check( 'smart: comes back when going up', ! s.cls.includes( 'is-hidden' ) && s.opacity === 1, `${ s.cls } ${ s.opacity }` );
	await scroll( p, 0 );
	s = await state( p );
	check( 'smart: shown at the top', ! s.cls.includes( 'is-hidden' ) );
	await p.setViewportSize( { width: 390, height: 760 } );
	await p.waitForTimeout( 200 );
	check( 'text toggle says MENU', ( await p.locator( '.neco-hs__toggle-text' ).textContent() ) === 'MENU' );
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 800 );
	const circle = await p.evaluate( () => ( { clip: getComputedStyle( document.querySelector( '.neco-hs__panel-inner' ) ).clipPath, text: document.querySelector( '.neco-hs__toggle-text' ).textContent } ) );
	check( 'circle menu spreads from the button', circle.clip.startsWith( 'circle(150%' ), circle.clip );
	check( 'text toggle says CLOSE when open', circle.text === 'CLOSE' );
	if ( shots ) {
		await p.screenshot( { path: path.join( shots, 'hs-phone-circle.png' ) } );
	}
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 800 );
	check( 'toggle closes the menu', await p.evaluate( () => document.getElementById( 'neco-hs-panel' ).hidden ) );
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 300 );
	await p.setViewportSize( { width: 1280, height: 800 } );
	await p.waitForTimeout( 300 );
	check( 'menu closes when the screen gets wide', await p.evaluate( () => ! document.querySelector( '.neco-hs' ).classList.contains( 'is-panel-open' ) ) );
	check( 'no errors on the page (smart)', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}

// ---------- Static bar, black logo, notice pushing the page ----------
{
	const { p, errors } = await open( 'static' );
	let s = await state( p );
	check( 'static bar is in the flow', s.position === 'relative' && ! s.cls.includes( 'is-overlay' ), s.position );
	check( 'header area below the bar', s.heroTop >= s.barBottom - 1, `${ s.heroTop } / ${ s.barBottom }` );
	const filter = await p.evaluate( () => getComputedStyle( document.querySelector( '.neco-hs__logo-img' ) ).filter );
	check( 'logo shown in black', filter === 'brightness(0)', filter );
	await scroll( p, 400 );
	s = await state( p );
	check( 'static bar scrolls away', s.barBottom < 0, String( s.barBottom ) );
	check( 'no errors on the page (static)', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}

// ---------- Left title lines up with the body text; entrances ----------
for ( const width of [ 1280, 1600, 390 ] ) {
	const { p, errors } = await open( 'left', width, 800 );
	await p.waitForTimeout( 1800 );
	const pos = await p.evaluate( () => {
		const range = document.createRange();
		const title = document.querySelector( '.neco-hs__title' );
		range.selectNodeContents( title );
		const text = document.querySelector( 'main p' );
		const logo = document.querySelector( '.neco-hs__logo' ).getBoundingClientRect().left;
		return { title: Math.round( title.getBoundingClientRect().left ), body: Math.round( text.getBoundingClientRect().left ), logo: Math.round( logo ), crumbs: Math.round( document.querySelector( '.neco-hs__crumbs ol' ).getBoundingClientRect().right ), bodyRight: Math.round( text.getBoundingClientRect().right ) };
	} );
	check( `left title starts where the body text starts (${ width }px)`, Math.abs( pos.title - pos.body ) <= 1, JSON.stringify( pos ) );
	if ( width >= 1024 ) {
		check( `"content width" bar: logo on the same line (${ width }px)`, Math.abs( pos.logo - pos.body ) <= 1, JSON.stringify( pos ) );
	}
	check( `breadcrumbs end where the body text ends (${ width }px)`, Math.abs( pos.crumbs - pos.bodyRight ) <= 1, JSON.stringify( pos ) );
	if ( width === 1280 ) {
		const split = await p.evaluate( () => {
			const t = document.querySelector( '.neco-hs__title' );
			const chars = t.querySelectorAll( '.neco-hs-ch' );
			return { split: t.classList.contains( 'is-split' ), n: chars.length, label: t.getAttribute( 'aria-label' ), text: t.textContent, anim: getComputedStyle( chars[ 2 ] ).animationName, delay: getComputedStyle( chars[ 2 ] ).animationDelay, op: getComputedStyle( t ).opacity };
		} );
		check( 'title letters come in one by one', split.split && split.n === [ ...split.text ].length && split.label === split.text && split.anim === 'neco-hs-in' && split.delay === '0.24s' && split.op === '1', JSON.stringify( split ) );
		const bar = await p.evaluate( () => getComputedStyle( document.querySelector( '.neco-hs__inner' ) ).animationName );
		check( 'bar comes in on page load', bar === 'neco-hs-in', bar );
		const shape = await p.evaluate( () => {
			const hs = document.querySelector( '.neco-hs' );
			const st = getComputedStyle( hs.querySelector( '.neco-hs__hero-surface' ) );
			return { cls: hs.classList.contains( 'has-shape' ), mask: ( st.maskImage || st.webkitMaskImage || '' ).includes( 'data:image/svg+xml' ), paths: ( getComputedStyle( hs ).getPropertyValue( '--hs-shape-mask' ).match( /%3Cpath/g ) || [] ).length };
		} );
		check( 'layered slants: the header area is masked (3 layers)', shape.cls && shape.mask && shape.paths === 3, JSON.stringify( shape ) );
		// Footer: hidden until it comes into view, then each column animates.
		const before = await p.evaluate( () => getComputedStyle( document.querySelector( '.neco-hf__group' ) ).visibility );
		await scroll( p, 99999 );
		await p.waitForTimeout( 400 );
		const after = await p.evaluate( () => ( { v: getComputedStyle( document.querySelector( '.neco-hf__group' ) ).visibility, a: getComputedStyle( document.querySelector( '.neco-hf__group:nth-child(2)' ) ).animationName, d: getComputedStyle( document.querySelector( '.neco-hf__group:nth-child(2)' ) ).animationDelay } ) );
		check( 'footer columns come in one by one', before === 'hidden' && after.v === 'visible' && after.a === 'neco-hs-in' && after.d === '0.24s', JSON.stringify( { before, after } ) );
		if ( shots ) {
			await scroll( p, 0 );
			await p.screenshot( { path: path.join( shots, 'hs-left.png' ) } );
		}
	}
	if ( width === 390 ) {
		await p.click( '.neco-hs__toggle' );
		await p.waitForTimeout( 150 );
		const item = await p.evaluate( () => ( { a: getComputedStyle( document.querySelector( '.neco-hs__pmenu > li:nth-child(2)' ) ).animationName, d: getComputedStyle( document.querySelector( '.neco-hs__pmenu > li:nth-child(2)' ) ).animationDelay } ) );
		check( 'phone menu items use the chosen entrance, one by one', item.a === 'neco-hs-in' && item.d === '0.22s', JSON.stringify( item ) );
	}
	check( `no errors (left ${ width })`, errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}

// ---------- Drawn shapes, accent colors, the page showing through ----------
{
	const { p, errors } = await open( 'mask' );
	await p.waitForTimeout( 1400 );
	const m = await p.evaluate( () => {
		const hs = document.querySelector( '.neco-hs' );
		const hero = hs.querySelector( '.neco-hs__hero' ).getBoundingClientRect();
		const accent = hs.querySelector( '.neco-hs__hero-accent' );
		const ac = getComputedStyle( accent );
		const surface = getComputedStyle( hs.querySelector( '.neco-hs__hero-surface' ) );
		// What is under a point near the bottom of the header area, in the cut-away part.
		const probe = document.elementsFromPoint( 40, hero.bottom - 4 ).map( ( el ) => el.className || el.tagName );
		const f = document.querySelector( '.neco-hf' );
		return {
			cls: hs.className.includes( 'has-accent' ),
			accentBg: ac.backgroundColor,
			accentMask: ( ac.maskImage || ac.webkitMaskImage || '' ).includes( 'data:image/svg+xml' ),
			surfaceMaskPos: surface.maskPosition || surface.webkitMaskPosition,
			paws: decodeURIComponent( getComputedStyle( hs ).getPropertyValue( '--hs-shape-mask' ) ).split( '<path' ).length - 1,
			footerAccent: getComputedStyle( f.querySelector( '.neco-hf__accent' ) ).backgroundColor,
			puzzle: decodeURIComponent( getComputedStyle( f ).getPropertyValue( '--hf-shape-mask' ) ).includes( 'scale(1 -1)' ),
			probe,
		};
	} );
	check( 'drawn shape (paws) used as the header mask', m.paws === 20, String( m.paws ) );
	check( 'accent color layer under the edge', m.cls && m.accentBg === 'rgb(255, 204, 0)' && m.accentMask && /14px/.test( m.surfaceMaskPos ), JSON.stringify( m ) );
	check( 'footer: drawn shape upside down with its accent', m.puzzle && m.footerAccent === 'rgb(255, 51, 102)', JSON.stringify( m ) );
	if ( shots ) {
		await p.screenshot( { path: path.join( shots, 'hs-mask.png' ) } );
		await scroll( p, 99999 );
		await p.waitForTimeout( 900 );
		await p.screenshot( { path: path.join( shots, 'hs-mask-footer.png' ) } );
	}
	check( 'no errors (mask)', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}

// ---------- Presets ----------
for ( const name of [ 'blueprint', 'simple', 'center', 'dark', 'natural', 'corporate', 'pop', 'minimal', 'sunset' ] ) {
	const { p, errors } = await open( 'preset-' + name );
	const look = await p.evaluate( () => {
		const hs = document.querySelector( '.neco-hs' );
		const logo = hs.querySelector( '.neco-hs__logo' ).getBoundingClientRect();
		const link = hs.querySelector( '.neco-hs__menu > li > a' );
		return {
			cls: hs.className,
			paths: ( getComputedStyle( hs ).getPropertyValue( '--hs-shape-mask' ).match( /%3Cpath/g ) || [] ).length,
			logoCenter: Math.round( logo.left + logo.width / 2 ),
			radius: getComputedStyle( link ).borderTopLeftRadius,
			hero: !! hs.querySelector( '.neco-hs__hero' ),
			footerBg: getComputedStyle( document.querySelector( '.neco-hf__bg' ) ).backgroundColor,
		};
	} );
	if ( name === 'blueprint' ) {
		check( 'blueprint: layered waves and white logo over the area', look.paths === 3 && look.cls.includes( 'logo-over-white' ) && look.cls.includes( 'is-overlay' ), look.cls );
		check( 'blueprint: footer in deep blue', look.footerBg === 'rgb(11, 47, 99)', look.footerBg );
	} else if ( name === 'simple' ) {
		check( 'simple: no header area, white bar', ! look.hero && ( await state( p ) ).bg === 'rgb(255, 255, 255)' );
	} else if ( name === 'center' ) {
		check( 'center: logo in the middle', Math.abs( look.logoCenter - 640 ) <= 2, String( look.logoCenter ) );
	} else if ( name === 'dark' ) {
		check( 'dark: pill menu items', look.radius === '999px', look.radius );
	} else {
		await p.waitForTimeout( 1800 );
		const shown = await p.evaluate( () => {
			const t = document.querySelector( '.neco-hs__title' );
			return t ? Number( getComputedStyle( t ).opacity ) : 1;
		} );
		check( `${ name }: title shows after its entrance`, shown === 1, String( shown ) );
	}
	if ( shots ) {
		await p.screenshot( { path: path.join( shots, `hs-${ name }.png` ) } );
		await p.setViewportSize( { width: 390, height: 760 } );
		await p.waitForTimeout( 200 );
		await p.screenshot( { path: path.join( shots, `hs-${ name }-phone.png` ) } );
	}
	check( `no errors (${ name })`, errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}

// ---------- Phone menu extras: items per screen, search, spacing, whole-screen cover; back to top ----------
{
	const { p, errors } = await open( 'mobile-extras', 1280, 800 );
	const navText = await p.evaluate( () => document.querySelector( '.neco-hs__nav' ).textContent );
	check( 'PC menu: shows the PC-only item, not the phone-only one', navText.includes( 'PCだけの項目' ) && ! navText.includes( 'スマホだけの項目' ), navText );
	await p.evaluate( () => window.scrollTo( 0, 1500 ) );
	await p.waitForTimeout( 500 );
	const top = await p.evaluate( () => {
		const t = document.querySelector( '.neco-hf__top' );
		const r = t.getBoundingClientRect();
		return { visible: t.classList.contains( 'is-visible' ), left: Math.round( r.left ), w: Math.round( r.width ), read: Number( t.style.getPropertyValue( '--hf-read' ) ), ring: !! t.querySelector( '.neco-hf__top-ring' ) };
	} );
	check( 'back-to-top: bottom left, large, with the reading ring filling as the page is read', top.visible && top.left === 20 && top.w === 60 && top.ring && top.read > 0.05 && top.read < 1, JSON.stringify( top ) );
	await p.setViewportSize( { width: 390, height: 760 } );
	await p.evaluate( () => window.scrollTo( 0, 0 ) );
	await p.waitForTimeout( 300 );
	await p.click( '.neco-hs__toggle' );
	await p.waitForTimeout( 1100 );
	const m = await p.evaluate( () => {
		const panel = document.getElementById( 'neco-hs-panel' );
		const inner = panel.querySelector( '.neco-hs__panel-inner' ).getBoundingClientRect();
		const items = [ ...panel.querySelectorAll( '.neco-hs__pmenu > li' ) ].map( ( li ) => li.getBoundingClientRect() );
		const search = panel.querySelector( '.neco-hs__psearch' );
		return {
			text: panel.querySelector( '.neco-hs__pmenu' ).textContent,
			search: !! search && getComputedStyle( search ).display !== 'none' && search.getBoundingClientRect().width > 200,
			gap: Math.round( items[ 1 ].top - items[ 0 ].bottom ),
			cover: { left: Math.round( inner.left ), top: Math.round( inner.top ), w: Math.round( inner.width ), h: Math.round( inner.height ) },
		};
	} );
	check( 'phone menu: shows the phone-only item, not the PC-only one', m.text.includes( 'スマホだけの項目' ) && ! m.text.includes( 'PCだけの項目' ), m.text );
	check( 'phone menu: site search is shown', m.search, JSON.stringify( m ) );
	check( 'phone menu: items are 24px apart', m.gap === 24, String( m.gap ) );
	check( 'phone menu: covers the whole screen (opened from the top)', m.cover.left === 0 && m.cover.top === 0 && m.cover.w === 390 && m.cover.h === 760, JSON.stringify( m.cover ) );
	await p.fill( '.neco-hs__psearch input', 'テスト' );
	const action = await p.evaluate( () => document.querySelector( '.neco-hs__psearch' ).getAttribute( 'action' ) );
	check( 'phone menu: the search form sends to the site', !! action, String( action ) );
	if ( shots ) {
		await p.screenshot( { path: path.join( shots, 'hs-mobile-extras-phone.png' ) } );
	}
	check( 'no errors (mobile extras)', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}

// ---------- Wide screens: edge shapes keep their proportions (height follows the width) ----------
{
	const { p, errors } = await open( 'mask', 1920, 900 );
	const h = await p.evaluate( () => {
		const probe = ( root ) => {
			const d = document.createElement( 'div' );
			d.style.height = root === 'hs' ? 'var(--hs-shape-h)' : 'var(--hf-shape-h)';
			document.querySelector( root === 'hs' ? '.neco-hs' : '.neco-hf' ).appendChild( d );
			const v = d.getBoundingClientRect().height;
			d.remove();
			return Math.round( v );
		};
		return { header: probe( 'hs' ), footer: probe( 'hf' ), width: document.documentElement.clientWidth };
	} );
	// Header shape 110px, footer 90px at 1440px: on 1920px they grow by 1920 / 1440.
	check( '1920px: header shape grows with the width (proportions of 1440px kept)', Math.abs( h.header - ( 110 * h.width ) / 1440 ) <= 2, JSON.stringify( h ) );
	check( '1920px: footer shape grows with the width', Math.abs( h.footer - ( 90 * h.width ) / 1440 ) <= 2, JSON.stringify( h ) );
	await p.setViewportSize( { width: 1280, height: 900 } );
	await p.waitForTimeout( 200 );
	const n = await p.evaluate( () => {
		const d = document.createElement( 'div' );
		d.style.height = 'var(--hs-shape-h)';
		document.querySelector( '.neco-hs' ).appendChild( d );
		return Math.round( d.getBoundingClientRect().height );
	} );
	check( '1280px: the set height (110px) stays', n === 110, String( n ) );
	check( 'no errors (wide)', errors.length === 0, errors.join( ' | ' ) );
	await p.close();
}

await browser.close();
