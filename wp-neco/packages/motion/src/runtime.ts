/**
 * WP-NECO Motion runtime (design §7.2.5).
 *
 * Loaded as a script module only on pages that use a scripted effect.
 * - Content is visible until an element is armed here; any failure disarms it again.
 * - Entrances play once when the element enters the viewport (or on load).
 * - Loops run only while the element is visible.
 * - Parallax uses one passive scroll listener and one requestAnimationFrame loop.
 * - prefers-reduced-motion, mobile switches and history restores are respected.
 */

import { openLightbox } from '../../blocks/shared/lightbox';
import {
	createScrub,
	parseSceneTimeline,
	sceneLocal,
	type Scrubber,
} from './scrub';
import {
	setupFlip,
	setupLens,
	setupMagnetic,
	setupSpecial,
	startSpecial,
} from './special';

interface Config {
	simplifyMobile?: boolean;
	mobileMax?: number;
	revealStart?: number;
}

interface ParallaxItem {
	el: HTMLElement;
	x: number;
	y: number;
	r: number;
	s: number;
	o: 'none' | 'in' | 'out' | 'inout';
}

interface BgItem {
	el: HTMLElement;
	strength: number;
}

interface RevealScrollItem {
	el: HTMLElement;
	start: number;
	distance: number;
}

interface PinPhase {
	type: string;
	ratio: number;
}

interface PinItem {
	el: HTMLElement;
	stage: HTMLElement;
	media: HTMLElement | null;
	content: HTMLElement | null;
	enter: PinPhase;
	middle: PinPhase;
	exit: PinPhase;
	strength: number;
	mediaOnly: boolean;
}

interface Look {
	x: number;
	y: number;
	s: number;
	r: number;
	o: number;
	blur: number;
}

const MAX_UNITS = 400;
const INTERACTIVE =
	'a, button, input, select, textarea, [tabindex], [contenteditable]';

function readConfig(): Config {
	const node = document.getElementById(
		'wp-script-module-data-@neco/motion/runtime'
	);
	if ( ! node?.textContent ) {
		return {};
	}
	try {
		return JSON.parse( node.textContent ) as Config;
	} catch {
		return {};
	}
}

const config = readConfig();
const reduceQuery = window.matchMedia( '(prefers-reduced-motion: reduce)' );
const isMobile = window.matchMedia(
	`(max-width: ${ config.mobileMax ?? 781 }px)`
).matches;
const navigation = performance.getEntriesByType( 'navigation' )[ 0 ] as
	| PerformanceNavigationTiming
	| undefined;
const restoredFromHistory = navigation?.type === 'back_forward';

function offOnThisDevice( el: HTMLElement, group: string ): boolean {
	if ( ! isMobile ) {
		return false;
	}
	return ( el.dataset.necoOff ?? '' ).split( ' ' ).includes( group );
}

/**
 * Milliseconds from a computed custom property such as "800ms" or "0.6s".
 * @param el
 * @param name
 * @param fallback
 */
function readTime( el: Element, name: string, fallback: number ): number {
	const raw = getComputedStyle( el ).getPropertyValue( name ).trim();
	const match = /^(-?[\d.]+)(ms|s)$/.exec( raw );
	if ( ! match ) {
		return fallback;
	}
	const value = parseFloat( match[ 1 ] );
	return match[ 2 ] === 's' ? value * 1000 : value;
}

/* ------------------------------------------------------------------ Text splitting */

type Segment = { segment: string };

function segments( text: string, mode: string ): string[] {
	const Segmenter = ( Intl as any ).Segmenter;
	if ( Segmenter ) {
		const granularity = mode === 'words' ? 'word' : 'grapheme';
		const segmenter = new Segmenter(
			document.documentElement.lang || 'ja',
			{
				granularity,
			}
		);
		return Array.from(
			segmenter.segment( text ) as Iterable< Segment >,
			( s ) => s.segment
		);
	}
	return mode === 'words' ? text.split( /(\s+)/ ) : Array.from( text );
}

/**
 * Wraps characters or words in spans so each can animate. Screen readers get the original
 * text once from a visually hidden copy; the animated copy is hidden from them.
 * Elements with links or controls are not split (they would become unreachable).
 *
 * @param el
 * @param mode
 * @return Number of animated units, 0 when the element was left as is.
 */
function splitText( el: HTMLElement, mode: string ): number {
	if ( mode === 'children' ) {
		// Container blocks: each direct child appears in turn. No DOM is added.
		const children = Array.from( el.children ).slice(
			0,
			MAX_UNITS
		) as HTMLElement[];
		children.forEach( ( child, i ) => {
			child.classList.add( 'neco-rv-unit', 'neco-rv-child' );
			child.style.setProperty( '--neco-i', String( i ) );
		} );
		el.dataset.necoUnits = String( children.length );
		return children.length;
	}
	if ( el.querySelector( INTERACTIVE ) ) {
		return 0;
	}
	const original = el.textContent ?? '';
	const units = segments( original, mode === 'words' ? 'words' : 'chars' );
	if ( units.filter( ( u ) => u.trim() ).length > MAX_UNITS ) {
		return 0;
	}

	const walker = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
	const nodes: Text[] = [];
	while ( walker.nextNode() ) {
		nodes.push( walker.currentNode as Text );
	}

	let index = 0;
	for ( const node of nodes ) {
		const text = node.nodeValue ?? '';
		if ( ! text.trim() ) {
			continue;
		}
		const fragment = document.createDocumentFragment();
		for ( const part of segments(
			text,
			mode === 'words' ? 'words' : 'chars'
		) ) {
			if ( ! part.trim() ) {
				fragment.appendChild( document.createTextNode( part ) );
				continue;
			}
			const span = document.createElement( 'span' );
			span.className = 'neco-rv-unit';
			span.style.setProperty( '--neco-i', String( index++ ) );
			span.textContent = part;
			fragment.appendChild( span );
		}
		node.replaceWith( fragment );
	}

	// One accessible copy of the text.
	const hidden = document.createElement( 'span' );
	hidden.className = 'screen-reader-text';
	hidden.textContent = original;
	const wrapper = document.createElement( 'span' );
	wrapper.setAttribute( 'aria-hidden', 'true' );
	while ( el.firstChild ) {
		wrapper.appendChild( el.firstChild );
	}
	el.append( hidden, wrapper );
	el.dataset.necoUnits = String( index );
	return index;
}

/* ------------------------------------------------------------------ Entrances */

const revealObserver =
	'IntersectionObserver' in window
		? new IntersectionObserver(
				( entries ) => {
					for ( const entry of entries ) {
						const el = entry.target as HTMLElement;
						// Elements the page has already scrolled past play right away.
						if (
							entry.isIntersecting ||
							entry.boundingClientRect.bottom < 0
						) {
							// Waiting elements sit at their resting place (only hidden), so
							// the observer sees where they really are.
							reveal( el );
						}
					}
				},
				{
					rootMargin: `0px 0px -${
						100 - ( config.revealStart ?? 85 )
					}% 0px`,
				}
		  )
		: null;

/**
 * Play a waiting entrance now (take the starting state, then play).
 *
 * @param el Element.
 */
function reveal( el: HTMLElement ): void {
	revealObserver?.unobserve( el );
	if ( el.classList.contains( 'is-neco-pending' ) ) {
		el.classList.remove( 'is-neco-pending' );
		el.classList.add( 'is-neco-armed' );
		void el.offsetWidth;
	}
	play( el );
}

/**
 * Entrances that are already on the screen when the page opens play at once, including
 * the lower part of the first screen (the observer only starts them above the
 * "revealStart" line, which is meant for scrolling).
 */
function revealFirstScreen(): void {
	const height = window.innerHeight || document.documentElement.clientHeight;
	document
		.querySelectorAll< HTMLElement >( '.neco-rv.is-neco-pending' )
		.forEach( ( el ) => {
			const rect = el.getBoundingClientRect();
			if ( rect.top < height && rect.bottom > 0 && rect.height > 0 ) {
				reveal( el );
			}
		} );
}

function finish( el: HTMLElement ): void {
	el.classList.add( 'is-neco-in', 'is-neco-done' );
	el.classList.remove( 'is-neco-armed', 'is-neco-pending' );
	// Jump any entrance transition that is still running to its end, so the final state
	// never depends on the animation clock (it is frozen while a page is not rendered).
	for ( const animation of el.getAnimations?.( { subtree: true } ) ?? [] ) {
		const property =
			( animation as CSSTransition ).transitionProperty ?? '';
		if (
			property.startsWith( '--neco-rv-' ) ||
			property === 'clip-path' ||
			property === 'letter-spacing'
		) {
			animation.finish();
		}
	}
}

const finishTimers = new WeakMap< HTMLElement, number >();

function play( el: HTMLElement ): void {
	if ( el.classList.contains( 'is-neco-in' ) ) {
		return;
	}
	el.classList.add( 'is-neco-in' );
	const units = Number( el.dataset.necoUnits ?? 0 );
	const total =
		readTime( el, '--neco-rv-dur', 800 ) +
		readTime( el, '--neco-rv-delay', 0 ) +
		Math.max( 0, units - 1 ) * readTime( el, '--neco-rv-stagger', 50 );
	finishTimers.set(
		el,
		window.setTimeout( () => finish( el ), total + 120 )
	);
}

function setupReveal( el: HTMLElement ): void {
	if ( ! el.dataset.necoRv ) {
		return;
	}
	if ( offOnThisDevice( el, 'rv' ) || restoredFromHistory ) {
		return; // Stays visible as authored.
	}
	if ( reduceQuery.matches && el.dataset.necoReduced === 'static' ) {
		return;
	}
	if ( isMobile && config.simplifyMobile ) {
		el.dataset.necoRv = 'fade';
		delete el.dataset.necoSplit;
	}
	const split = el.dataset.necoSplit;
	if ( split ) {
		// Blocks can name the part to split (for example the heading of a cover).
		const target =
			split === 'children'
				? el
				: el.querySelector< HTMLElement >(
						'[data-neco-split-target]'
				  ) ?? el;
		const units = splitText( target, split );
		if ( units === 0 ) {
			delete el.dataset.necoSplit;
		} else {
			el.dataset.necoUnits = String( units );
		}
	}

	el.classList.add( 'is-neco-armed' );
	if ( el.dataset.necoTrigger === 'slide' && setupSlideTimeline( el ) ) {
		return;
	}
	if ( el.dataset.necoTrigger === 'scene' && setupSceneTimeline( el ) ) {
		return;
	}
	if (
		el.dataset.necoTrigger === 'load' ||
		el.dataset.necoTrigger === 'slide' ||
		el.dataset.necoTrigger === 'scene' ||
		! revealObserver
	) {
		// Reading layout applies the armed state, so the transition starts from it.
		// No requestAnimationFrame: content must not depend on frames being rendered.
		void el.offsetWidth;
		play( el );
		return;
	}
	// Entrances that start outside the element's box (slides from 100%, light speed, …)
	// would be moved out of a clipping parent (a hero, a cover) while waiting, and the
	// observer would never see them enter. Until they are reached they only stay hidden at
	// their resting place ("pending"); the starting state is applied when they play.
	el.classList.remove( 'is-neco-armed' );
	el.classList.add( 'is-neco-pending' );
	revealObserver.observe( el );
}

/* ------------------------------------------------------------------ Timelines (§7.2.6) */

/**
 * Back to the armed (hidden) state so the entrance can play again.
 * @param el
 */
function rearm( el: HTMLElement ): void {
	window.clearTimeout( finishTimers.get( el ) );
	el.classList.remove( 'is-neco-in', 'is-neco-done' );
	el.classList.add( 'is-neco-armed' );
	void el.offsetWidth;
}

const sceneTimers = new WeakMap< HTMLElement, number >();

/**
 * Entrances inside a hero slide play each time the slide is shown (the hero dispatches
 * "neco:slide"). Returns false when the element is not in a carousel (then it plays on load).
 * @param el
 */
function setupSlideTimeline( el: HTMLElement ): boolean {
	const slide = el.closest< HTMLElement >( '.neco-hero-slide' );
	const hero = slide?.closest< HTMLElement >( '.wp-block-neco-hero' );
	if ( ! slide || ! hero ) {
		return false;
	}
	const slides = Array.from(
		hero.querySelectorAll< HTMLElement >( '.neco-hero-slide' )
	);
	if ( slides.length < 2 ) {
		return false;
	}
	hero.addEventListener( 'neco:slide', ( event ) => {
		const shown = ( event as CustomEvent ).detail?.slide;
		if ( shown === slide ) {
			rearm( el );
			play( el );
		} else if ( el.classList.contains( 'is-neco-in' ) ) {
			// Ready to replay when this slide comes back.
			window.setTimeout( () => rearm( el ), 900 );
		}
	} );
	// The first slide is shown when the page loads.
	if ( slides.indexOf( slide ) === 0 ) {
		play( el );
	}
	return true;
}

/**
 * Entrances inside a scroll scene (data-neco-tl "start end mode out", percent of the scene):
 * - "scrub" (default): the entrance follows the scroll between start and end and runs
 *   backwards when scrolling back; with an exit percent it runs backwards again from there.
 * - "time": plays over time when the start is passed, goes back above it (and after the exit).
 * --neco-tl-p (0…1) is set in both modes for scrubbed styles. When the scene does not run
 * (no JavaScript, reduced motion, simplified on phones) the element stays shown.
 * Returns false outside a scene (then it plays on load).
 * @param el
 */
function setupSceneTimeline( el: HTMLElement ): boolean {
	const scene = el.closest< HTMLElement >( '.wp-block-neco-scroll-scene' );
	if ( ! scene ) {
		return false;
	}
	const tl = parseSceneTimeline( el.dataset.necoTl );
	let scrubber: Scrubber | null = null;
	const apply = ( progress: number ) => {
		const running = scene.classList.contains( 'is-neco-running' );
		const percent = progress * 100;
		const local = running ? sceneLocal( percent, tl ) : 1;
		el.style.setProperty( '--neco-tl-p', local.toFixed( 3 ) );
		if ( tl.mode === 'scrub' && running ) {
			if ( ! scrubber ) {
				window.clearTimeout( finishTimers.get( el ) );
				scrubber = createScrub( el );
			}
			if ( scrubber ) {
				scrubber.set( local );
				return;
			}
		} else if ( scrubber ) {
			scrubber.destroy();
			scrubber = null;
			el.classList.add( 'is-neco-in', 'is-neco-done' );
			el.classList.remove( 'is-neco-armed' );
		}
		const shown = running
			? percent >= tl.start && ( tl.out === null || percent < tl.out )
			: true;
		if ( shown && ! el.classList.contains( 'is-neco-in' ) ) {
			window.clearTimeout( sceneTimers.get( el ) );
			play( el );
		} else if ( ! shown && el.classList.contains( 'is-neco-in' ) ) {
			window.clearTimeout( sceneTimers.get( el ) );
			sceneTimers.set(
				el,
				window.setTimeout( () => rearm( el ), 60 )
			);
		}
	};
	scene.addEventListener( 'neco:scene-progress', ( event ) =>
		apply( Number( ( event as CustomEvent ).detail?.progress ) || 0 )
	);
	apply( Number( scene.dataset.necoProgress ?? 0 ) );
	return true;
}

/* ------------------------------------------------------------------ Loops */

const loopObserver =
	'IntersectionObserver' in window
		? new IntersectionObserver( ( entries ) => {
				for ( const entry of entries ) {
					entry.target.classList.toggle(
						'is-neco-visible',
						entry.isIntersecting
					);
				}
		  } )
		: null;

function setupLoop( el: HTMLElement ): void {
	if ( ! el.dataset.necoLp || reduceQuery.matches ) {
		return;
	}
	if (
		offOnThisDevice( el, 'lp' ) ||
		( isMobile && config.simplifyMobile )
	) {
		return;
	}
	if ( loopObserver ) {
		loopObserver.observe( el );
	} else {
		el.classList.add( 'is-neco-visible' );
	}
}

/* ------------------------------------------------------------------ Scroll */

const parallaxItems: ParallaxItem[] = [];
const bgItems: BgItem[] = [];
const revealScrollItems: RevealScrollItem[] = [];
const pinItems: PinItem[] = [];

function setupScrollScenes( el: HTMLElement ): void {
	if ( reduceQuery.matches || ( isMobile && config.simplifyMobile ) ) {
		if ( isMobile && config.simplifyMobile && el.dataset.necoPin ) {
			el.style.setProperty( '--neco-pin-len-m', '0px' );
		}
		return;
	}
	if ( el.dataset.necoSr && ! offOnThisDevice( el, 'sr' ) ) {
		try {
			const v = JSON.parse( el.dataset.necoSr );
			revealScrollItems.push( {
				el,
				start: Number( v.start ) || 0,
				distance: Math.max( 5, Number( v.distance ) || 40 ),
			} );
			el.classList.add( 'is-neco-sr' );
		} catch {}
	}
	const stage = el.querySelector< HTMLElement >(
		':scope > .neco-pinned__stage'
	);
	if ( ! el.dataset.necoPin || ! stage || offOnThisDevice( el, 'pin' ) ) {
		return;
	}
	try {
		const v = JSON.parse( el.dataset.necoPin );
		if ( isMobile && v.pinOnMobile === false ) {
			return;
		}
		// Activate the sticky stage; its scroll length was reserved before initialization.
		el.classList.add( 'is-neco-pinned' );
		pinItems.push( {
			el,
			stage,
			media: stage.querySelector( '.neco-pinned__media' ),
			content: stage.querySelector( '.neco-pinned__content' ),
			enter: {
				type: String( v.enter ),
				ratio: Number( v.enterRatio ) || 0,
			},
			middle: {
				type: String( v.middle ),
				ratio: Number( v.middleRatio ) || 0,
			},
			exit: { type: String( v.exit ), ratio: Number( v.exitRatio ) || 0 },
			strength: ( Number( v.strength ) || 0 ) / 100,
			mediaOnly: v.mediaOnly === true,
		} );
	} catch {}
}

const still = (): Look => ( { x: 0, y: 0, s: 1, r: 0, o: 1, blur: 0 } );

/**
 * Look of an entrance/exit at amount a (1 = fully away, 0 = in place).
 * @param type
 * @param a
 * @param k
 */
function edgeLook( type: string, a: number, k: number ): Look {
	const look = still();
	const d = 8 + 32 * k; // vh / vw travelled
	if ( type !== 'none' ) {
		look.o = 1 - a;
	}
	switch ( type ) {
		case 'zoom-in':
			look.s = 1 - ( 0.15 + 0.5 * k ) * a;
			break;
		case 'zoom-out':
			look.s = 1 + ( 0.15 + 0.8 * k ) * a;
			break;
		case 'up':
			look.y = d * a;
			break;
		case 'down':
			look.y = -d * a;
			break;
		case 'left':
			look.x = d * a;
			break;
		case 'right':
			look.x = -d * a;
			break;
		case 'blur':
			look.blur = ( 4 + 20 * k ) * a;
			break;
	}
	return look;
}

/**
 * Look of the middle phase at progress m (0 → 1).
 * @param type
 * @param m
 * @param k
 */
function middleLook( type: string, m: number, k: number ): Look {
	const look = still();
	const zoom = 0.1 + 0.6 * k;
	const travel = 4 + 16 * k; // vh / vw
	const c = ( m - 0.5 ) * 2 * travel;
	switch ( type ) {
		case 'zoom-in':
			look.s = 1 + zoom * m;
			break;
		case 'zoom-out':
			look.s = 1 + zoom * ( 1 - m );
			break;
		case 'up':
			// Moves at a constant, pre-enlarged scale so no edge shows.
			look.s = 1.02 + ( travel * 2 ) / 100;
			look.y = -c;
			break;
		case 'down':
			look.s = 1.02 + ( travel * 2 ) / 100;
			look.y = c;
			break;
		case 'left':
			look.s = 1.02 + ( travel * 2 ) / 100;
			look.x = -c;
			break;
		case 'right':
			look.s = 1.02 + ( travel * 2 ) / 100;
			look.x = c;
			break;
		case 'rotate':
			look.r = ( 4 + 26 * k ) * ( m - 0.5 ) * 2;
			look.s = 1.15 + 0.2 * k;
			break;
		case 'blur':
			look.blur = ( 2 + 16 * k ) * m;
			break;
	}
	return look;
}

function combine( a: Look, b: Look ): Look {
	return {
		x: a.x + b.x,
		y: a.y + b.y,
		s: a.s * b.s,
		r: a.r + b.r,
		o: a.o * b.o,
		blur: a.blur + b.blur,
	};
}

function applyLook( el: HTMLElement | null, look: Look ): void {
	if ( ! el ) {
		return;
	}
	el.style.transform = `translate(${ look.x.toFixed(
		3
	) }vw, ${ look.y.toFixed( 3 ) }vh) scale(${ look.s.toFixed(
		4
	) }) rotate(${ look.r.toFixed( 2 ) }deg)`;
	el.style.opacity = look.o.toFixed( 3 );
	el.style.filter =
		look.blur > 0.01 ? `blur(${ look.blur.toFixed( 2 ) }px)` : '';
}

const smooth = ( t: number ) => t * t * ( 3 - 2 * t );

/**
 * Looks of the media and the content at pin progress p (0 → 1).
 * @param item
 * @param p
 */
function pinFrame( item: PinItem, p: number ): { media: Look; content: Look } {
	const total = item.enter.ratio + item.middle.ratio + item.exit.ratio || 1;
	const e = item.enter.ratio / total;
	const m = item.middle.ratio / total;
	let edge = still();
	if ( p < e ) {
		edge = edgeLook( item.enter.type, 1 - smooth( p / e ), item.strength );
	} else if ( p > e + m ) {
		const x = ( p - e - m ) / ( 1 - e - m || 1 );
		edge = edgeLook(
			item.exit.type,
			smooth( Math.min( 1, x ) ),
			item.strength
		);
		// Leaving continues the named direction (an exit "up" moves up).
		edge.x = -edge.x;
		edge.y = -edge.y;
		edge.s = 2 - edge.s;
	}
	let middle = still();
	if ( item.middle.type !== 'stay' ) {
		const mp = Math.min( 1, Math.max( 0, ( p - e ) / ( m || 1 ) ) );
		middle = middleLook( item.middle.type, mp, item.strength );
	}
	if ( item.mediaOnly ) {
		return { media: combine( edge, middle ), content: edge };
	}
	const both = combine( edge, middle );
	return { media: both, content: both };
}
let ticking = false;

function setupParallax( el: HTMLElement ): void {
	if ( reduceQuery.matches || ( isMobile && config.simplifyMobile ) ) {
		return;
	}
	if ( el.dataset.necoPx && ! offOnThisDevice( el, 'px' ) ) {
		try {
			const v = JSON.parse( el.dataset.necoPx );
			parallaxItems.push( {
				el,
				x: Number( v.x ) || 0,
				y: Number( v.y ) || 0,
				r: Number( v.r ) || 0,
				s: Number( v.s ) || 0,
				o: [ 'in', 'out', 'inout' ].includes( v.o ) ? v.o : 'none',
			} );
		} catch {
			// Invalid data: leave the element static.
		}
	}
	if ( el.dataset.necoBgpx && ! offOnThisDevice( el, 'bgpx' ) ) {
		bgItems.push( { el, strength: Number( el.dataset.necoBgpx ) || 0 } );
	}
}

function update(): void {
	ticking = false;
	if ( reduceQuery.matches ) {
		return;
	}
	const vh = window.innerHeight;
	for ( const item of parallaxItems ) {
		const rect = item.el.getBoundingClientRect();
		if ( rect.bottom < -vh || rect.top > vh * 2 ) {
			continue;
		}
		// 0 when the element enters at the bottom, 1 when it leaves at the top.
		const p = Math.min(
			1,
			Math.max( 0, ( vh - rect.top ) / ( vh + rect.height ) )
		);
		const c = p * 2 - 1;
		const style = item.el.style;
		// Positive values move faster than the page (foreground), negative slower (background).
		style.setProperty(
			'--neco-px-x',
			`${ ( -item.x * c ).toFixed( 2 ) }px`
		);
		style.setProperty(
			'--neco-px-y',
			`${ ( -item.y * c ).toFixed( 2 ) }px`
		);
		style.setProperty(
			'--neco-px-r',
			`${ ( item.r * c ).toFixed( 2 ) }deg`
		);
		const s = ( 1 + ( item.s / 100 ) * p ).toFixed( 4 );
		style.setProperty( '--neco-px-s', s );
		// Inherited copy for the image of a media block zooming inside its frame.
		if ( item.el.classList.contains( 'neco-px-zoom' ) ) {
			style.setProperty( '--neco-zoom-s', s );
		}
		let o = 1;
		if ( item.o === 'in' || item.o === 'inout' ) {
			o = Math.min( o, p * 2.5 );
		}
		if ( item.o === 'out' || item.o === 'inout' ) {
			o = Math.min( o, ( 1 - p ) * 2.5 );
		}
		style.setProperty( '--neco-px-o', Math.max( 0, o ).toFixed( 3 ) );
	}
	for ( const item of revealScrollItems ) {
		const rect = item.el.getBoundingClientRect();
		// Starts when the top reaches start% of the viewport (from the top) and completes
		// after another distance% of the viewport height.
		const begin = vh * ( item.start / 100 );
		const p = Math.min(
			1,
			Math.max(
				0,
				( begin - rect.top ) / ( vh * ( item.distance / 100 ) )
			)
		);
		item.el.style.setProperty( '--neco-sr-p', p.toFixed( 3 ) );
	}
	for ( const item of pinItems ) {
		const rect = item.el.getBoundingClientRect();
		const range = rect.height - vh;
		const p =
			range > 0 ? Math.min( 1, Math.max( 0, -rect.top / range ) ) : 0;
		item.el.style.setProperty( '--neco-pin-p', p.toFixed( 4 ) );
		const frame = pinFrame( item, p );
		// Image-only and text-only scenes have just one of the two parts.
		applyLook( item.media, frame.media );
		applyLook( item.content, frame.content );
	}
	for ( const item of bgItems ) {
		const rect = item.el.getBoundingClientRect();
		if ( rect.bottom < 0 || rect.top > vh ) {
			continue;
		}
		const p = ( vh - rect.top ) / ( vh + rect.height );
		const c = p * 2 - 1;
		// The image is scaled by 1.25, so up to 12% of the height can move without showing an edge.
		const shift = c * rect.height * 0.12 * ( item.strength / 100 );
		item.el.style.setProperty(
			'--neco-bgpx-y',
			`${ shift.toFixed( 2 ) }px`
		);
	}
}

function requestUpdate(): void {
	if ( ! ticking ) {
		ticking = true;
		requestAnimationFrame( update );
	}
}

/** Return scroll effects to readable, static content when the preference changes. */
function stopScrollEffects(): void {
	for ( const { el } of parallaxItems ) {
		for ( const key of [ 'x', 'y', 'r', 's', 'o' ] ) {
			el.style.removeProperty( `--neco-px-${ key }` );
		}
	}
	for ( const { el } of bgItems ) {
		el.style.removeProperty( '--neco-bgpx-y' );
	}
	for ( const { el } of revealScrollItems ) {
		el.classList.remove( 'is-neco-sr' );
		el.style.removeProperty( '--neco-sr-p' );
	}
	for ( const item of pinItems ) {
		item.el.classList.remove( 'is-neco-pinned' );
		item.el.style.removeProperty( '--neco-pin-p' );
		applyLook( item.media, still() );
		applyLook( item.content, still() );
	}
	parallaxItems.length = 0;
	bgItems.length = 0;
	revealScrollItems.length = 0;
	pinItems.length = 0;
	window.removeEventListener( 'scroll', requestUpdate );
	window.removeEventListener( 'resize', requestUpdate );
}

/* ------------------------------------------------------------------ Interactions */

function setupTilt( el: HTMLElement ): void {
	const max = Number( el.dataset.necoTilt ) || 0;
	if (
		! max ||
		reduceQuery.matches ||
		! window.matchMedia( '(hover: hover)' ).matches
	) {
		return;
	}
	el.addEventListener( 'pointermove', ( event ) => {
		const rect = el.getBoundingClientRect();
		const dx = ( event.clientX - rect.left ) / rect.width - 0.5;
		const dy = ( event.clientY - rect.top ) / rect.height - 0.5;
		const length = Math.hypot( dx, dy ) || 1;
		el.style.setProperty( '--neco-tilt-ax', ( -dy / length ).toFixed( 3 ) );
		el.style.setProperty( '--neco-tilt-ay', ( dx / length ).toFixed( 3 ) );
		el.style.setProperty(
			'--neco-tilt-deg',
			`${ ( Math.min( 1, length * 1.4 ) * max ).toFixed( 2 ) }deg`
		);
	} );
	el.addEventListener( 'pointerleave', () =>
		el.style.setProperty( '--neco-tilt-deg', '0deg' )
	);
}

function setupRipple( el: HTMLElement ): void {
	if ( ! el.classList.contains( 'neco-ck-ripple' ) || reduceQuery.matches ) {
		return;
	}
	el.addEventListener( 'pointerdown', ( event ) => {
		const rect = el.getBoundingClientRect();
		const dot = document.createElement( 'span' );
		dot.className = 'neco-ripple';
		dot.setAttribute( 'aria-hidden', 'true' );
		dot.style.left = `${ event.clientX - rect.left }px`;
		dot.style.top = `${ event.clientY - rect.top }px`;
		el.appendChild( dot );
		window.setTimeout( () => dot.remove(), 700 );
	} );
}

/**
 * Lightbox on the images of a block (the image link, if any, still works with modifiers).
 * @param el
 */
function setupLightbox( el: HTMLElement ): void {
	if ( ! el.classList.contains( 'neco-ck-lightbox' ) ) {
		return;
	}
	const images = Array.from(
		el.querySelectorAll< HTMLImageElement >( 'img:not(.neco-hv-swap__alt)' )
	);
	const items = images.map( ( img ) => ( {
		src: img
			.closest( 'a' )
			?.getAttribute( 'href' )
			?.match( /\.(jpe?g|png|gif|webp|avif)(\?|$)/i )
			? ( img.closest( 'a' ) as HTMLAnchorElement ).href
			: img.currentSrc || img.src,
		alt: img.alt,
		caption:
			img.closest( 'figure' )?.querySelector( 'figcaption' )
				?.textContent || '',
	} ) );
	images.forEach( ( img, index ) => {
		const link = img.closest( 'a' );
		const opener = link || img;
		if ( ! link ) {
			img.tabIndex = 0;
			img.setAttribute( 'role', 'button' );
			img.setAttribute(
				'aria-label',
				`${ img.alt || '画像' }を拡大表示`
			);
			img.addEventListener( 'keydown', ( event ) => {
				if ( event.key === 'Enter' || event.key === ' ' ) {
					event.preventDefault();
					openLightbox( items, index, img );
				}
			} );
		}
		opener.addEventListener( 'click', ( event ) => {
			const mouse = event as MouseEvent;
			if ( mouse.metaKey || mouse.ctrlKey || mouse.shiftKey ) {
				return;
			}
			event.preventDefault();
			openLightbox( items, index, opener as HTMLElement );
		} );
	} );
}

/**
 * Numbers count up from 0 when the block comes into view (the final text is in the HTML).
 * @param el
 */
function setupCountUp( el: HTMLElement ): void {
	if ( ! el.dataset.necoCount ) {
		return;
	}
	const duration = Number( el.dataset.necoCount ) || 1600;
	const walker = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
	const targets: Array< {
		node: Text;
		parts: string[];
		values: number[];
		decimals: number[];
	} > = [];
	let node: Node | null;
	while ( ( node = walker.nextNode() ) ) {
		const text = node.textContent || '';
		const re = /\d[\d,]*(\.\d+)?/g;
		if ( ! re.test( text ) ) {
			continue;
		}
		const parts = text.split( /(\d[\d,]*(?:\.\d+)?)/ );
		const values: number[] = [];
		const decimals: number[] = [];
		parts.forEach( ( part, i ) => {
			if ( i % 2 === 1 ) {
				values.push( parseFloat( part.replace( /,/g, '' ) ) );
				decimals.push( ( part.split( '.' )[ 1 ] || '' ).length );
			}
		} );
		targets.push( { node: node as Text, parts, values, decimals } );
	}
	if ( ! targets.length || reduceQuery.matches || restoredFromHistory ) {
		return;
	}
	// Screen readers read the final text; the counting copy is only visual.
	el.setAttribute( 'aria-label', el.textContent?.trim() || '' );
	const format = ( value: number, decimals: number ) =>
		value.toLocaleString( undefined, {
			minimumFractionDigits: decimals,
			maximumFractionDigits: decimals,
		} );
	const render = ( t: number ) => {
		for ( const target of targets ) {
			let index = 0;
			target.node.textContent = target.parts
				.map( ( part, i ) => {
					if ( i % 2 === 0 ) {
						return part;
					}
					const value = target.values[ index ] * t;
					const out = format( value, target.decimals[ index ] );
					index++;
					return out;
				} )
				.join( '' );
		}
	};
	const run = () => {
		const start = performance.now();
		const step = ( now: number ) => {
			const t = Math.min( 1, ( now - start ) / duration );
			render( 1 - Math.pow( 1 - t, 3 ) );
			if ( t < 1 ) {
				window.requestAnimationFrame( step );
			} else {
				render( 1 );
			}
		};
		window.requestAnimationFrame( step );
	};
	render( 0 );
	if ( ! ( 'IntersectionObserver' in window ) ) {
		render( 1 );
		return;
	}
	const observer = new IntersectionObserver( ( entries ) => {
		if ( entries.some( ( entry ) => entry.isIntersecting ) ) {
			observer.disconnect();
			run();
		}
	} );
	observer.observe( el );
	// Never stay at 0: if no frame runs (hidden tab), show the real numbers.
	window.setTimeout( () => {
		if ( document.hidden ) {
			render( 1 );
		}
	}, duration + 2000 );
}

/**
 * Touch screens: a tap shows the tooltip, a tap elsewhere hides it.
 * @param el
 */
function setupTooltip( el: HTMLElement ): void {
	if ( ! el.dataset.necoTooltip ) {
		return;
	}
	el.addEventListener( 'pointerup', ( event ) => {
		if ( event.pointerType !== 'mouse' ) {
			el.classList.toggle( 'is-neco-tip' );
		}
	} );
	document.addEventListener( 'pointerdown', ( event ) => {
		if ( ! el.contains( event.target as Node ) ) {
			el.classList.remove( 'is-neco-tip' );
		}
	} );
	el.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'Escape' ) {
			el.classList.remove( 'is-neco-tip' );
			( el.ownerDocument.activeElement as HTMLElement | null )?.blur?.();
		}
	} );
}

/* ------------------------------------------------------------------ Start */

function init(): void {
	const elements = document.querySelectorAll< HTMLElement >( '.neco-fx' );
	for ( const el of elements ) {
		try {
			setupReveal( el );
			setupLoop( el );
			setupParallax( el );
			setupScrollScenes( el );
			setupTilt( el );
			setupRipple( el );
			setupLightbox( el );
			setupCountUp( el );
			setupTooltip( el );
			setupLens( el );
			setupMagnetic( el );
			setupFlip( el );
			setupSpecial( el );
		} catch {
			// Never leave content hidden because of an error.
			finish( el );
		}
	}
	if (
		parallaxItems.length ||
		bgItems.length ||
		revealScrollItems.length ||
		pinItems.length
	) {
		window.addEventListener( 'scroll', requestUpdate, { passive: true } );
		window.addEventListener( 'resize', requestUpdate, { passive: true } );
		requestUpdate();
	}
	startSpecial();
	revealFirstScreen();
	// Every block is set up (hidden at its start, or left as authored): the early cloak
	// printed in the head (Module::print_wait) is not needed any more.
	document.documentElement.classList.remove( 'neco-motion-wait' );
	// Late layout (web fonts, images without size) can move elements onto the first screen.
	window.addEventListener( 'load', revealFirstScreen, { once: true } );
	// Coming back through bfcache: show everything in its final state.
	window.addEventListener( 'pageshow', ( event ) => {
		if ( event.persisted ) {
			document
				.querySelectorAll< HTMLElement >( '.neco-rv' )
				.forEach( finish );
		}
	} );
	// The visitor switched on reduced motion while reading.
	reduceQuery.addEventListener?.( 'change', ( event ) => {
		if ( event.matches ) {
			revealObserver?.disconnect();
			loopObserver?.disconnect();
			stopScrollEffects();
			document
				.querySelectorAll< HTMLElement >( '.neco-rv' )
				.forEach( finish );
			document
				.querySelectorAll( '.is-neco-visible' )
				.forEach( ( el ) => el.classList.remove( 'is-neco-visible' ) );
		}
	} );
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', init, { once: true } );
} else {
	init();
}
