/**
 * M3 effects of the Motion runtime: zoom lens, magnetic, flip (tap), SVG line drawing,
 * marquee, scroll-linked video and horizontal scroll sections. Every effect leaves the
 * content as authored when JavaScript is off, with reduced motion, or on error.
 */

const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' );
const fine = window.matchMedia( '(hover: hover) and (pointer: fine)' );
const mobile = window.matchMedia( '(max-width: 781px)' );

/* ------------------------------------------------------------------ Hover */

export function setupLens( el: HTMLElement ): void {
	const zoom = Number( el.dataset.necoLens ) || 0;
	const img = el.querySelector< HTMLImageElement >( 'img' );
	if ( ! zoom || ! img || ! fine.matches ) {
		return;
	}
	const lens = document.createElement( 'span' );
	lens.className = 'neco-lens';
	lens.setAttribute( 'aria-hidden', 'true' );
	el.appendChild( lens );
	const move = ( event: PointerEvent ) => {
		const rect = img.getBoundingClientRect();
		const x = event.clientX - rect.left;
		const y = event.clientY - rect.top;
		if ( x < 0 || y < 0 || x > rect.width || y > rect.height ) {
			el.classList.remove( 'is-neco-lens' );
			return;
		}
		const box = el.getBoundingClientRect();
		el.classList.add( 'is-neco-lens' );
		const size = lens.offsetWidth || 160;
		lens.style.left = `${ event.clientX - box.left }px`;
		lens.style.top = `${ event.clientY - box.top }px`;
		lens.style.backgroundImage = `url("${ img.currentSrc || img.src }")`;
		lens.style.backgroundSize = `${ rect.width * zoom }px ${
			rect.height * zoom
		}px`;
		lens.style.backgroundPosition = `${ -( x * zoom - size / 2 ) }px ${ -(
			y * zoom -
			size / 2
		) }px`;
	};
	el.addEventListener( 'pointermove', move );
	el.addEventListener( 'pointerleave', () =>
		el.classList.remove( 'is-neco-lens' )
	);
}

export function setupMagnetic( el: HTMLElement ): void {
	const strength = Number( el.dataset.necoMagnetic ) || 0;
	if ( ! strength || ! fine.matches || reduce.matches ) {
		return;
	}
	el.addEventListener( 'pointermove', ( event ) => {
		const rect = el.getBoundingClientRect();
		const dx = event.clientX - ( rect.left + rect.width / 2 );
		const dy = event.clientY - ( rect.top + rect.height / 2 );
		el.style.setProperty(
			'--neco-mag-x',
			`${ ( dx * strength ).toFixed( 1 ) }px`
		);
		el.style.setProperty(
			'--neco-mag-y',
			`${ ( dy * strength ).toFixed( 1 ) }px`
		);
	} );
	el.addEventListener( 'pointerleave', () => {
		el.style.setProperty( '--neco-mag-x', '0px' );
		el.style.setProperty( '--neco-mag-y', '0px' );
	} );
}

/**
 * Flip cards also turn on tap (touch) — a tap on a link or button keeps its own action.
 * @param el
 */
export function setupFlip( el: HTMLElement ): void {
	if ( ! el.classList.contains( 'neco-hv-flip' ) ) {
		return;
	}
	el.addEventListener( 'click', ( event ) => {
		if (
			( event.target as Element ).closest(
				'a, button, input, select, textarea'
			)
		) {
			return;
		}
		el.classList.toggle( 'is-flipped' );
	} );
}

/* ------------------------------------------------------------------ Special */

interface ScrollItem {
	el: HTMLElement;
	update: () => void;
}
const scrollItems: ScrollItem[] = [];
let frame = 0;

function requestUpdate(): void {
	if ( ! frame ) {
		frame = window.requestAnimationFrame( () => {
			frame = 0;
			for ( const item of scrollItems ) {
				item.update();
			}
		} );
	}
}

/**
 * Progress (0…1) of an element passing through the viewport.
 * @param el
 * @param sticky
 */
function passing( el: HTMLElement, sticky = false ): number {
	const rect = el.getBoundingClientRect();
	const vh = window.innerHeight || 1;
	if ( sticky ) {
		const distance = Math.max( 1, rect.height - vh );
		return Math.min( 1, Math.max( 0, -rect.top / distance ) );
	}
	return Math.min(
		1,
		Math.max( 0, ( vh - rect.top ) / ( vh + rect.height ) )
	);
}

function setupDraw( el: HTMLElement ): void {
	const shapes = Array.from(
		el.querySelectorAll< SVGGeometryElement >(
			'svg :is(path, line, polyline, polygon, circle, ellipse, rect)'
		)
	);
	if ( ! shapes.length ) {
		return;
	}
	shapes.forEach( ( shape ) => {
		const length =
			typeof shape.getTotalLength === 'function'
				? Math.ceil( shape.getTotalLength() )
				: 1000;
		shape.style.setProperty( '--neco-len', String( length ) );
	} );
	el.classList.add( 'is-neco-sp-ready' );
	if ( el.dataset.necoDraw === 'scroll' ) {
		scrollItems.push( {
			el,
			update: () =>
				el.style.setProperty(
					'--neco-draw',
					Math.min( 1, passing( el ) * 1.6 ).toFixed( 3 )
				),
		} );
		return;
	}
	el.style.setProperty( '--neco-draw', '0' );
	const observer = new IntersectionObserver(
		( entries ) => {
			if ( entries.some( ( entry ) => entry.isIntersecting ) ) {
				el.style.setProperty( '--neco-draw', '1' );
				observer.disconnect();
			}
		},
		{ threshold: 0.2 }
	);
	observer.observe( el );
}

function setupMarquee( el: HTMLElement ): void {
	const speed = Number( el.dataset.necoMarquee ) || 80;
	if ( el.querySelector( '.neco-mq__track' ) ) {
		return;
	}
	const original = document.createElement( 'span' );
	while ( el.firstChild ) {
		original.appendChild( el.firstChild );
	}
	const copy = original.cloneNode( true ) as HTMLElement;
	copy.setAttribute( 'aria-hidden', 'true' );
	copy.querySelectorAll( 'a, button' ).forEach( ( node ) =>
		node.setAttribute( 'tabindex', '-1' )
	);
	const track = document.createElement( 'span' );
	track.className = 'neco-mq__track';
	track.append( original, copy );
	el.appendChild( track );
	el.classList.add( 'is-neco-sp-ready' );
	const width = original.getBoundingClientRect().width || 400;
	el.style.setProperty(
		'--neco-mq-dur',
		`${ ( width / speed ).toFixed( 2 ) }s`
	);
}

function setupScrollVideo( el: HTMLElement ): void {
	const video = el.querySelector< HTMLVideoElement >( 'video' );
	if ( ! video ) {
		return;
	}
	const length = Number( el.dataset.necoScrollVideo ) || 200;
	video.pause();
	video.removeAttribute( 'autoplay' );
	video.muted = true;
	video.preload = 'auto';
	el.style.setProperty( '--neco-sv-len', `${ length }vh` );
	el.classList.add( 'is-neco-sp-ready' );
	scrollItems.push( {
		el,
		update: () => {
			if ( video.duration ) {
				const target = passing( el, true ) * video.duration;
				if ( Math.abs( video.currentTime - target ) > 0.03 ) {
					video.currentTime = target;
				}
			}
		},
	} );
}

function setupHorizontal( el: HTMLElement ): void {
	if ( el.dataset.necoHorizontal !== 'all' && mobile.matches ) {
		return;
	}
	const children = Array.from( el.children );
	if ( children.length < 2 ) {
		return;
	}
	const sticky = document.createElement( 'div' );
	sticky.className = 'neco-hz__sticky';
	const track = document.createElement( 'div' );
	track.className = 'neco-hz__track';
	children.forEach( ( child ) => track.appendChild( child ) );
	sticky.appendChild( track );
	el.appendChild( sticky );
	el.classList.add( 'is-neco-sp-ready' );
	const measure = () => {
		// Cards taller than the pinned area (short screens, tall images, a fixed header) are
		// scaled down to fit, so their tops and bottoms are not cut off. The first card stays
		// where the page's text starts (scaled around the track's start padding).
		const room = sticky.clientHeight - 32;
		const tall = track.offsetHeight;
		const fit = tall > room && room > 0 ? Math.max( 0.5, room / tall ) : 1;
		const start = parseFloat( getComputedStyle( track ).paddingLeft ) || 0;
		track.style.transformOrigin = `${ start }px 50%`;
		el.style.setProperty( '--neco-hz-fit', fit.toFixed( 4 ) );
		const distance = Math.max(
			0,
			start + ( track.scrollWidth - start ) * fit - sticky.clientWidth
		);
		el.style.setProperty(
			'--neco-hz-len',
			`${ sticky.clientHeight + distance }px`
		);
		return distance;
	};
	let distance = measure();
	const remeasure = () => {
		distance = measure();
		requestUpdate();
	};
	window.addEventListener( 'resize', remeasure );
	// Images loading later change the cards' height.
	if ( typeof ResizeObserver !== 'undefined' ) {
		new ResizeObserver( remeasure ).observe( track );
	} else {
		track
			.querySelectorAll( 'img' )
			.forEach( ( img ) =>
				img.addEventListener( 'load', remeasure, { once: true } )
			);
	}
	// Remeasure when the pinned area changes size (window, header height).
	if ( typeof ResizeObserver !== 'undefined' ) {
		new ResizeObserver( remeasure ).observe( sticky );
	}
	scrollItems.push( {
		el,
		update: () => {
			// The row is pinned from where the section reaches the pinned area's top (below a
			// fixed header) until its end: the whole movement happens in that stretch.
			const top = parseFloat( getComputedStyle( sticky ).top ) || 0;
			const range = Math.max( 1, el.offsetHeight - sticky.offsetHeight );
			const progress = Math.min(
				1,
				Math.max( 0, ( top - el.getBoundingClientRect().top ) / range )
			);
			el.style.setProperty(
				'--neco-hz-x',
				( progress * distance ).toFixed( 1 )
			);
		},
	} );
}

export function setupSpecial( el: HTMLElement ): void {
	if ( reduce.matches ) {
		return;
	}
	if (
		( el.dataset.necoOff ?? '' ).split( ' ' ).includes( 'sp' ) &&
		mobile.matches
	) {
		return;
	}
	if ( el.classList.contains( 'neco-sp-line-draw' ) ) {
		setupDraw( el );
	} else if ( el.classList.contains( 'neco-sp-marquee' ) ) {
		setupMarquee( el );
	} else if ( el.classList.contains( 'neco-sp-video' ) ) {
		setupScrollVideo( el );
	} else if ( el.classList.contains( 'neco-sp-horizontal' ) ) {
		setupHorizontal( el );
	}
}

/** Start the shared scroll loop when scroll-linked effects were set up. */
export function startSpecial(): void {
	if ( ! scrollItems.length ) {
		return;
	}
	window.addEventListener( 'scroll', requestUpdate, { passive: true } );
	window.addEventListener( 'resize', requestUpdate, { passive: true } );
	requestUpdate();
}
