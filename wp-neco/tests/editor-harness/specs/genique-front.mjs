// The fourth set on the public page: 見出し付きの囲み枠 (label on the band, the tab, over the
// border, at the side), 著者ボックス, 投稿カード as a list / text only / label on the picture,
// the site-wide H2–H4 decoration (not on headings with a style of their own), a group that
// follows the scroll, the pattern and layer of a hero slide; and in the header: the pattern and
// gradient layer of the title area, the full-screen search and the other logo while overlaid.
import { check } from '../lib.mjs';
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../..' );
const dir = mkdtempSync( path.join( tmpdir(), 'neco-genique-' ) );
const php = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/genique-front.php' ), dir ], { encoding: 'utf8' } );
check( 'page builds (PHP checks pass)', php.status === 0, php.stdout.slice( -400 ) + php.stderr );
const hs = spawnSync( 'php', [ path.join( root, 'tests/php-standalone/header-studio.php' ), dir ], { encoding: 'utf8' } );
check( 'header pages build (PHP checks pass)', hs.status === 0, hs.stdout.slice( -400 ) + hs.stderr );
const runtime = readFileSync( path.join( root, 'plugin/build/header-studio-runtime.js' ), 'utf8' );
for ( const name of [ 'deco', 'search-icon' ] ) {
	const f = path.join( dir, name + '.html' );
	writeFileSync( f, readFileSync( f, 'utf8' ).replace( '</body>', `<script type="module">${ runtime }</script></body>` ) );
}
const browser = await chromium.launch( { executablePath: '/opt/pw-browsers/chromium' } );
const open = async ( name, width ) => {
	const p = await browser.newPage( { viewport: { width, height: 900 } } );
	const errors = [];
	p.on( 'pageerror', ( e ) => errors.push( String( e ) ) );
	await p.goto( 'file://' + path.join( dir, name + '.html' ) );
	await p.waitForTimeout( 300 );
	return { p, errors };
};
const rect = ( p, sel ) => p.evaluate( ( s ) => {
	const r = document.querySelector( s ).getBoundingClientRect();
	return { top: Math.round( r.top ), bottom: Math.round( r.bottom ), left: Math.round( r.left ), right: Math.round( r.right ), width: Math.round( r.width ), height: Math.round( r.height ) };
}, sel );

for ( const width of [ 1100, 390 ] ) {
	const label = width > 800 ? 'PC' : 'phone';
	const { p, errors } = await open( 'genique-front', width );

	// ---- 囲み枠 ----
	const box = ( design ) => `.neco-caption.is-design-${ design }`;
	const band = await rect( p, box( 'band' ) + ' .neco-caption__label' );
	const bandBox = await rect( p, box( 'band' ) );
	check( `${ label }: band label spans the top of the box`, band.top - bandBox.top <= 3 && bandBox.width - band.width <= 6, JSON.stringify( { band, bandBox } ) );
	const tab = await rect( p, box( 'tab' ) + ' .neco-caption__label' );
	const tabBody = await rect( p, box( 'tab' ) + ' .neco-caption__body' );
	check( `${ label }: tab label sits above the box, narrower than it`, tab.bottom <= tabBody.top + 2 && tab.width < tabBody.width, JSON.stringify( { tab, tabBody } ) );
	const legend = await p.evaluate( () => {
		const el = document.querySelector( '.neco-caption.is-design-legend' );
		const lab = el.querySelector( '.neco-caption__label' ).getBoundingClientRect();
		const r = el.getBoundingClientRect();
		return { labelTop: Math.round( lab.top ), labelBottom: Math.round( lab.bottom ), boxTop: Math.round( r.top ), boxLeft: Math.round( r.left ), labelLeft: Math.round( lab.left ) };
	} );
	check( `${ label }: legend label lies over the top border`, legend.labelTop < legend.boxTop && legend.labelBottom > legend.boxTop && legend.labelLeft > legend.boxLeft, JSON.stringify( legend ) );
	const side = await p.evaluate( () => {
		const el = document.querySelector( '.neco-caption.is-design-side' );
		const cs = getComputedStyle( el );
		return { left: cs.borderLeftWidth, top: cs.borderTopWidth, style: cs.borderLeftStyle };
	} );
	check( `${ label }: side design has a thick left border`, parseFloat( side.left ) >= 4 && parseFloat( side.left ) > parseFloat( side.top ), JSON.stringify( side ) );
	const lines = await p.evaluate( () => [ 'dashed', 'dotted', 'double' ].map( ( l ) => {
		const el = document.querySelector( '.neco-caption.is-line-' + l );
		const cs = getComputedStyle( el );
		return [ cs.borderTopStyle, cs.borderRightStyle, cs.borderBottomStyle ].includes( l );
	} ) );
	check( `${ label }: line styles are used`, lines.every( Boolean ), JSON.stringify( lines ) );
	const icon = await p.evaluate( () => {
		const lab = document.querySelector( '.neco-caption.has-icon .neco-caption__label' );
		const cs = getComputedStyle( lab, '::before' );
		return { content: cs.content, mask: cs.maskImage || cs.webkitMaskImage, w: cs.width };
	} );
	check( `${ label }: icon before the label`, icon.content !== 'none' && String( icon.mask ).includes( 'url(' ), JSON.stringify( icon ) );
	const tones = await p.evaluate( () => [ ...new Set( [ ...document.querySelectorAll( '.neco-caption' ) ].map( ( el ) => getComputedStyle( el ).borderLeftColor ) ) ].length );
	check( `${ label }: tones give different colors`, tones >= 5, String( tones ) );

	// ---- 投稿カード ----
	const list = await p.evaluate( () => {
		const card = document.querySelector( '.is-neco-list .neco-post-card' );
		const m = card.querySelector( '.neco-post-card__media' ).getBoundingClientRect();
		const b = card.querySelector( '.neco-post-card__body' ).getBoundingClientRect();
		const ex = card.querySelector( '.neco-post-card__excerpt' );
		return { mediaRight: m.right, bodyLeft: b.left, mediaTop: m.top, bodyTop: b.top, mediaW: m.width, cardW: card.getBoundingClientRect().width, excerpt: ex ? getComputedStyle( ex ).display : '' };
	} );
	check( `${ label }: list card has the picture left of the text`, list.mediaRight <= list.bodyLeft + 1 && Math.abs( list.mediaTop - list.bodyTop ) < 40 && list.mediaW < list.cardW * 0.5, JSON.stringify( list ) );
	if ( width < 800 ) {
		check( 'phone: list card hides the excerpt', list.excerpt === 'none', JSON.stringify( list ) );
	}
	const labelIn = await p.evaluate( () => {
		const lab = document.querySelector( '.is-neco-list .neco-post-card__label' ).getBoundingClientRect();
		const m = document.querySelector( '.is-neco-list .neco-post-card__media' ).getBoundingClientRect();
		return lab.left >= m.left && lab.right <= m.right && lab.top >= m.top && lab.bottom <= m.bottom && lab.width > 0;
	} );
	check( `${ label }: category label on the picture`, labelIn );
	const text = await p.evaluate( () => ( { img: document.querySelectorAll( '.is-neco-text img' ).length, items: document.querySelectorAll( '.is-neco-text .neco-post-card' ).length } ) );
	check( `${ label }: text-only cards have no picture`, text.img === 0 && text.items === 3, JSON.stringify( text ) );
	const more = await p.evaluate( () => {
		const m = document.querySelector( '.is-neco-card .neco-post-card__more' );
		return m ? { display: getComputedStyle( m ).display, h: m.getBoundingClientRect().height } : null;
	} );
	check( `${ label }: 「続きを読む」 shows`, more && more.h > 0, JSON.stringify( more ) );

	// ---- 著者ボックス ----
	const author = await p.evaluate( () => {
		const pic = document.querySelector( '.neco-author__picture img' ).getBoundingClientRect();
		const main = document.querySelector( '.neco-author__main' ).getBoundingClientRect();
		return { picW: Math.round( pic.width ), radius: getComputedStyle( document.querySelector( '.neco-author__picture img' ) ).borderRadius, picRight: pic.right, mainLeft: main.left, picBottom: pic.bottom, mainTop: main.top, sns: document.querySelectorAll( '.neco-author__sns a' ).length };
	} );
	check( `${ label }: author picture is round`, author.radius === '50%' || parseFloat( author.radius ) >= author.picW / 2, JSON.stringify( author ) );
	check( `${ label }: author picture beside the text on PC, above it on phones`, width > 800 ? author.picRight <= author.mainLeft + 1 : author.picBottom <= author.mainTop + 1, JSON.stringify( author ) );
	check( `${ label }: author links (site, X, Instagram)`, author.sns === 3, JSON.stringify( author ) );

	// ---- 見出し ----
	const heads = await p.evaluate( () => {
		const cs = ( id, pseudo ) => getComputedStyle( document.getElementById( id ), pseudo );
		return {
			h2: cs( 'h2' ).backgroundImage,
			h3: cs( 'h3' ).borderLeftWidth,
			h4: cs( 'h4', '::before' ).content,
			classic: cs( 'h2-classic' ).backgroundImage,
			own: cs( 'h2-own' ).backgroundImage,
		};
	} );
	check( `${ label }: H2 two-tone line`, heads.h2.includes( 'linear-gradient' ), JSON.stringify( heads ) );
	check( `${ label }: H3 left bar, H4 dot`, heads.h3 === '5px' && heads.h4 !== 'none', JSON.stringify( heads ) );
	check( `${ label }: H2 written straight into the content is decorated too`, heads.classic.includes( 'linear-gradient' ), JSON.stringify( heads ) );
	check( `${ label }: a heading with its own block style is left alone`, heads.own === 'none', JSON.stringify( heads ) );

	// ---- ヒーローの模様 ----
	const slide = await p.evaluate( () => {
		const el = document.getElementById( 'slide' );
		return { after: getComputedStyle( el, '::after' ).backgroundImage, afterO: getComputedStyle( el, '::after' ).opacity, before: getComputedStyle( el, '::before' ).backgroundImage, beforeO: getComputedStyle( el, '::before' ).opacity };
	} );
	check( `${ label }: hero slide pattern and layer`, slide.after.includes( 'radial-gradient' ) && slide.afterO === '0.4' && slide.before.includes( 'linear-gradient' ) && slide.beforeO === '0.5', JSON.stringify( slide ) );

	// ---- 追従 ----
	const sticky = await p.evaluate( () => getComputedStyle( document.getElementById( 'sticky' ) ).position );
	check( `${ label }: sticky group only on wide screens`, width > 800 ? sticky === 'sticky' : sticky !== 'sticky', sticky );
	if ( width > 800 ) {
		await p.evaluate( () => window.scrollTo( 0, 1500 ) );
		await p.waitForTimeout( 200 );
		const s = await rect( p, '#sticky' );
		check( 'PC: the sticky group stays in view after scrolling', s.top >= 0 && s.top < 120, JSON.stringify( s ) );
		await p.evaluate( () => window.scrollTo( 0, 0 ) );
	}

	await p.screenshot( { path: path.join( dir, `genique-${ label }.png` ), fullPage: true } );
	check( `${ label }: no errors`, errors.length === 0, errors.join( '\n' ) );
	await p.close();
}

// ---- ページタイトルエリアの模様・重ねる層 ----
for ( const width of [ 1280, 390 ] ) {
	const label = width > 800 ? 'PC' : 'phone';
	const { p, errors } = await open( 'deco', width );
	const deco = await p.evaluate( () => {
		const layer = document.querySelector( '.neco-hs__hero-layer' );
		const pat = document.querySelector( '.neco-hs__hero-pattern' );
		const hero = document.querySelector( '.neco-hs__hero-bg' ).getBoundingClientRect();
		const pr = pat.getBoundingClientRect();
		return { layer: getComputedStyle( layer ).backgroundImage, layerO: getComputedStyle( layer ).opacity, pat: getComputedStyle( pat ).backgroundImage, patO: getComputedStyle( pat ).opacity, covers: Math.abs( pr.width - hero.width ) < 2 && Math.abs( pr.height - hero.height ) < 2 };
	} );
	check( `${ label }: title area gradient layer`, deco.layer.includes( 'linear-gradient' ) && deco.layerO === '0.5', JSON.stringify( deco ) );
	check( `${ label }: title area dot pattern over the whole area`, deco.pat.includes( 'radial-gradient' ) && deco.patO === '0.4' && deco.covers, JSON.stringify( deco ) );
	const title = await p.evaluate( () => {
		const t = document.querySelector( '.neco-hs__title' );
		const x = t.getBoundingClientRect();
		const top = document.elementFromPoint( x.left + x.width / 2, x.top + x.height / 2 );
		return t.contains( top );
	} );
	check( `${ label }: the title stays above the pattern`, title );
	if ( width > 800 ) {
		await p.waitForTimeout( 1500 );
		await p.screenshot( { path: path.join( dir, 'deco-PC.png' ) } );
		for ( const pat of [ 'stripes', 'grid', 'check' ] ) {
			const q = await browser.newPage( { viewport: { width: 1280, height: 600 } } );
			await q.goto( 'file://' + path.join( dir, `deco-${ pat }.html` ) );
			const bg = await q.evaluate( () => getComputedStyle( document.querySelector( '.neco-hs__hero-pattern' ) ).backgroundImage );
			check( `PC: pattern ${ pat } draws`, bg.includes( 'gradient' ), bg );
			await q.screenshot( { path: path.join( dir, `deco-${ pat }.png` ) } );
			await q.close();
		}
	}
	check( `${ label }: no errors on the decorated header`, errors.length === 0, errors.join( '\n' ) );
	await p.close();
}

// ---- 検索アイコン・重なっているときの別ロゴ ----
{
	const { p, errors } = await open( 'search-icon', 1280 );
	const logos = () => p.evaluate( () => [ ...document.querySelectorAll( '.neco-hs__logo img' ) ].map( ( i ) => ( { over: i.classList.contains( 'neco-hs__logo-over' ), shown: getComputedStyle( i ).display !== 'none' } ) ) );
	let l = await logos();
	check( 'logo: the other logo shows while the header is overlaid', l.length === 2 && l.find( ( x ) => x.over ).shown && ! l.find( ( x ) => ! x.over ).shown, JSON.stringify( l ) );
	await p.mouse.wheel( 0, 900 );
	await p.waitForTimeout( 400 );
	l = await logos();
	check( 'logo: back to the usual logo after scrolling', ! l.find( ( x ) => x.over ).shown && l.find( ( x ) => ! x.over ).shown, JSON.stringify( l ) );
	await p.evaluate( () => window.scrollTo( 0, 0 ) );
	await p.waitForTimeout( 300 );
	const btn = p.locator( '.neco-hs__search-btn' );
	check( 'search: icon button shown, dialog closed', ( await btn.isVisible() ) && ! ( await p.evaluate( () => document.getElementById( 'neco-hs-search' ).open ) ) );
	await btn.click();
	await p.waitForTimeout( 400 );
	const opened = await p.evaluate( () => {
		const d = document.getElementById( 'neco-hs-search' );
		const r = d.getBoundingClientRect();
		const c = d.querySelector( '.neco-hs__search-close' ).getBoundingClientRect();
		const f = d.querySelector( '.neco-hs__search-big' ).getBoundingClientRect();
		return { open: d.open, focus: document.activeElement && document.activeElement.matches( '.neco-hs__search-big input[type="search"]' ), full: Math.abs( r.width - window.innerWidth ) <= 1 && Math.abs( r.height - window.innerHeight ) <= 1 && r.left === 0 && r.top === 0, closeIn: c.right <= window.innerWidth && c.top >= 0, centered: Math.abs( ( f.left + f.right ) / 2 - window.innerWidth / 2 ) <= 2 };
	} );
	check( 'search: the button opens a full-screen search with the field focused', opened.open && opened.focus && opened.full, JSON.stringify( opened ) );
	check( 'search: close button inside the screen, field centered', opened.closeIn && opened.centered, JSON.stringify( opened ) );
	await p.screenshot( { path: path.join( dir, 'search-open.png' ) } );
	await p.keyboard.press( 'Escape' );
	await p.waitForTimeout( 300 );
	const closed = await p.evaluate( () => ( { open: document.getElementById( 'neco-hs-search' ).open, focus: document.activeElement && document.activeElement.classList.contains( 'neco-hs__search-btn' ) } ) );
	check( 'search: Escape closes it and returns to the button', ! closed.open && closed.focus, JSON.stringify( closed ) );
	await btn.click();
	await p.waitForTimeout( 300 );
	await p.locator( '.neco-hs__search-close' ).click();
	await p.waitForTimeout( 300 );
	check( 'search: the close button closes it', ! ( await p.evaluate( () => document.getElementById( 'neco-hs-search' ).open ) ) );
	await btn.click();
	await p.waitForTimeout( 300 );
	await p.mouse.click( 20, 880 );
	await p.waitForTimeout( 300 );
	check( 'search: a click outside the form closes it', ! ( await p.evaluate( () => document.getElementById( 'neco-hs-search' ).open ) ) );
	await btn.click();
	await p.waitForTimeout( 300 );
	await p.locator( '.neco-hs__search-big input[type="search"]' ).click();
	await p.waitForTimeout( 200 );
	check( 'search: a click in the field keeps it open', await p.evaluate( () => document.getElementById( 'neco-hs-search' ).open ) );
	const rss = await p.evaluate( () => !! document.querySelector( '.neco-hs__sns a[aria-label="RSS"] svg' ) );
	check( 'sns: RSS icon in the header', rss );
	check( 'search page: no errors', errors.length === 0, errors.join( '\n' ) );
	await p.close();
}
console.log( 'screenshots in ' + dir );
await browser.close();
