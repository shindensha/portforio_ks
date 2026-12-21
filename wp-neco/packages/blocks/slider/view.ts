/**
 * Slider (Interactivity API): previous / next, one dot per page, autoplay with a pause button
 * (WCAG 2.2.2). Autoplay stops while the pointer or focus is inside, when the tab is hidden
 * and with reduced motion. The track stays a native scroller, so touch swipe and trackpads
 * just work. The controls are added at render time by WPNeco\Modules\Blocks\Interactive.
 */
import {
	getContext,
	getElement,
	store,
	withScope,
} from '@wordpress/interactivity';

const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

/** Scrollbar width, so a full-width slider (100vw) stays inside the page. */
function scrollbar(): void {
	document.documentElement.style.setProperty(
		'--neco-sbw',
		`${ Math.max(
			0,
			window.innerWidth - document.documentElement.clientWidth
		) }px`
	);
}
scrollbar();
window.addEventListener( 'resize', scrollbar );

interface Context {
	ready: boolean;
	page: number;
	pageCount: number;
	paused: boolean;
	hold: boolean;
	autoplay: boolean;
	interval: number;
	loop: boolean;
	visible: boolean;
	item?: number;
}

function sliderOf( el: Element | null | undefined ): HTMLElement | null {
	return el?.closest< HTMLElement >( '.wp-block-neco-slider' ) || null;
}

function trackOf( slider: HTMLElement | null ): HTMLElement | null {
	return (
		slider?.querySelector< HTMLElement >(
			':scope > .neco-slider__track'
		) || null
	);
}

function slidesOf( track: HTMLElement | null ): HTMLElement[] {
	return track ? ( Array.from( track.children ) as HTMLElement[] ) : [];
}

const centered = ( track: HTMLElement ) =>
	Boolean( sliderOf( track )?.classList.contains( 'is-shape-center' ) );

/**
 * Whole slides shown at once: 1 in the centred shape; otherwise as many as fit (a slide that
 * only peeks in does not count).
 *
 * @param track Track.
 */
function perView( track: HTMLElement ): number {
	if ( centered( track ) ) {
		return 1;
	}
	const slides = slidesOf( track );
	const width = track.clientWidth || 1;
	const slide = slides[ 0 ]?.getBoundingClientRect().width || width;
	const gap = parseFloat( getComputedStyle( track ).columnGap ) || 0;
	return Math.max(
		1,
		Math.floor( ( width + gap ) / ( slide + gap ) + 0.02 )
	);
}

/**
 * Scroll position that shows a slide (start-aligned, or centred).
 * @param track
 * @param slide
 */
function leftOf( track: HTMLElement, slide: HTMLElement ): number {
	const start = slide.offsetLeft - track.offsetLeft;
	return centered( track )
		? start - ( track.clientWidth - slide.offsetWidth ) / 2
		: start;
}

function measure( track: HTMLElement ): { page: number; count: number } {
	const slides = slidesOf( track );
	const per = perView( track );
	const left = track.scrollLeft;
	let index = 0;
	slides.forEach( ( slide, i ) => {
		if (
			Math.abs( leftOf( track, slide ) - left ) <
			Math.abs( leftOf( track, slides[ index ] ) - left )
		) {
			index = i;
		}
	} );
	// The centred shape marks the slide in the middle (the others are dimmed by CSS).
	slides.forEach( ( slide, i ) => {
		slide.classList.toggle( 'is-current', i === index );
		slide.classList.toggle( 'is-before', i < index );
		slide.classList.toggle( 'is-after', i > index );
	} );
	return {
		page: Math.floor( index / per ),
		count: Math.max( 1, Math.ceil( slides.length / per ) ),
	};
}

function scrollToPage( track: HTMLElement, page: number ): void {
	const slides = slidesOf( track );
	const slide =
		slides[ Math.min( slides.length - 1, page * perView( track ) ) ];
	if ( slide ) {
		track.scrollTo( {
			left: leftOf( track, slide ),
			behavior: reduce ? 'auto' : 'smooth',
		} );
	}
}

/**
 * Go to a page (wraps with loop, stops at the ends without).
 *
 * @param context Context.
 * @param track   Track.
 * @param page    Target page.
 */
function go( context: Context, track: HTMLElement | null, page: number ): void {
	if ( ! track ) {
		return;
	}
	const count = context.pageCount;
	let target = page;
	if ( target < 0 ) {
		target = context.loop ? count - 1 : 0;
	} else if ( target >= count ) {
		target = context.loop ? 0 : count - 1;
	}
	scrollToPage( track, target );
	context.page = target;
}

const timers = new WeakMap< HTMLElement, number >();

store( 'neco/slider', {
	state: {
		get pages(): number[] {
			return Array.from(
				{ length: getContext< Context >().pageCount },
				( _, i ) => i
			);
		},
		get isCurrent(): boolean {
			const c = getContext< Context >();
			return c.item === c.page;
		},
		get dotLabel(): string {
			return `${ ( getContext< Context >().item ?? 0 ) + 1 } ページ目へ`;
		},
		get atStart(): boolean {
			const c = getContext< Context >();
			return ! c.loop && c.page <= 0;
		},
		get atEnd(): boolean {
			const c = getContext< Context >();
			return ! c.loop && c.page >= c.pageCount - 1;
		},
		get pauseLabel(): string {
			return getContext< Context >().paused
				? '自動再生を開始'
				: '自動再生を停止';
		},
		get pauseText(): string {
			return getContext< Context >().paused ? '▶' : '❚❚';
		},
		get status(): string {
			const c = getContext< Context >();
			return c.ready ? `${ c.page + 1 } / ${ c.pageCount }` : '';
		},
	},
	actions: {
		prev() {
			const c = getContext< Context >();
			go( c, trackOf( sliderOf( getElement().ref ) ), c.page - 1 );
		},
		next() {
			const c = getContext< Context >();
			go( c, trackOf( sliderOf( getElement().ref ) ), c.page + 1 );
		},
		goTo() {
			const c = getContext< Context >();
			go( c, trackOf( sliderOf( getElement().ref ) ), c.item ?? 0 );
		},
		keydown( event: KeyboardEvent ) {
			if ( event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' ) {
				return;
			}
			event.preventDefault();
			const c = getContext< Context >();
			go(
				c,
				getElement().ref as HTMLElement,
				c.page + ( event.key === 'ArrowRight' ? 1 : -1 )
			);
		},
		scrolled() {
			const track = getElement().ref as HTMLElement | null;
			if ( ! track ) {
				return;
			}
			const c = getContext< Context >();
			window.clearTimeout( timers.get( track ) );
			timers.set(
				track,
				window.setTimeout(
					withScope( () => {
						const { page, count } = measure( track );
						c.page = page;
						c.pageCount = count;
					} ),
					80
				)
			);
		},
		togglePause() {
			const c = getContext< Context >();
			c.paused = ! c.paused;
		},
		holdOn() {
			getContext< Context >().hold = true;
		},
		holdOff() {
			getContext< Context >().hold = false;
		},
		focusOut( event: FocusEvent ) {
			const slider = getElement().ref;
			if ( ! slider?.contains( event.relatedTarget as Node ) ) {
				getContext< Context >().hold = false;
			}
		},
	},
	callbacks: {
		init() {
			const slider = getElement().ref as HTMLElement | null;
			const track = trackOf( slider );
			const slides = slidesOf( track );
			if ( ! track || slides.length < 2 ) {
				return;
			}
			const c = getContext< Context >();
			slides.forEach( ( slide, i ) => {
				slide.setAttribute( 'role', 'group' );
				slide.setAttribute( 'aria-roledescription', 'slide' );
				slide.setAttribute(
					'aria-label',
					`${ i + 1 } / ${ slides.length }`
				);
			} );
			if ( reduce ) {
				c.paused = true;
			}
			const sync = withScope( () => {
				const { page, count } = measure( track );
				c.page = page;
				c.pageCount = count;
			} );
			sync();
			window.addEventListener( 'resize', sync );
			c.visible = ! document.hidden;
			document.addEventListener(
				'visibilitychange',
				withScope( () => {
					c.visible = ! document.hidden;
				} )
			);
			c.ready = true;
		},
		/** Autoplay: re-runs when paused / hold / page / visibility change. */
		autoplay() {
			const c = getContext< Context >();
			const slider = getElement().ref as HTMLElement | null;
			// Read the reactive values so the watch re-runs when they change.
			const { autoplay, paused, hold, page, interval, ready, visible } =
				c;
			if (
				! slider ||
				! autoplay ||
				paused ||
				hold ||
				! ready ||
				! visible
			) {
				return;
			}
			const track = trackOf( slider );
			const timer = window.setTimeout(
				withScope( () => go( c, track, page + 1 ) ),
				interval * 1000
			);
			return () => window.clearTimeout( timer );
		},
	},
} );
