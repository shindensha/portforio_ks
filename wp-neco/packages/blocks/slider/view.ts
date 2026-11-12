/**
 * Slider controls: previous / next, one dot per page, autoplay with a pause button (WCAG 2.2.2).
 * Autoplay stops while the pointer or focus is inside, when the tab is hidden and with
 * reduced motion. The track stays a native scroller, so touch swipe and trackpads just work.
 */
const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

interface Options {
	autoplay: boolean;
	interval: number;
	loop: boolean;
	arrows: boolean;
	dots: boolean;
}

function button(
	className: string,
	label: string,
	text: string
): HTMLButtonElement {
	const el = document.createElement( 'button' );
	el.type = 'button';
	el.className = className;
	el.setAttribute( 'aria-label', label );
	el.textContent = text;
	return el;
}

function setup( slider: HTMLElement ): void {
	const track = slider.querySelector< HTMLElement >(
		':scope > .neco-slider__track'
	);
	if ( ! track ) {
		return;
	}
	let options: Options;
	try {
		options = JSON.parse( slider.dataset.necoSlider || '{}' );
	} catch {
		return;
	}
	const slides = Array.from( track.children ) as HTMLElement[];
	if ( slides.length < 2 ) {
		return;
	}
	slides.forEach( ( slide, i ) => {
		slide.setAttribute( 'role', 'group' );
		slide.setAttribute( 'aria-roledescription', 'slide' );
		slide.setAttribute( 'aria-label', `${ i + 1 } / ${ slides.length }` );
	} );

	const perView = () => {
		const width = track.clientWidth || 1;
		return Math.max(
			1,
			Math.round(
				width / ( slides[ 0 ].getBoundingClientRect().width || width )
			)
		);
	};
	const pages = () => Math.max( 1, Math.ceil( slides.length / perView() ) );
	const current = () => {
		const left = track.scrollLeft;
		let index = 0;
		slides.forEach( ( slide, i ) => {
			if (
				Math.abs( slide.offsetLeft - track.offsetLeft - left ) <
				Math.abs( slides[ index ].offsetLeft - track.offsetLeft - left )
			) {
				index = i;
			}
		} );
		return Math.floor( index / perView() );
	};
	const go = ( page: number ) => {
		const count = pages();
		let target = page;
		if ( target < 0 ) {
			target = options.loop ? count - 1 : 0;
		} else if ( target >= count ) {
			target = options.loop ? 0 : count - 1;
		}
		const slide =
			slides[ Math.min( slides.length - 1, target * perView() ) ];
		track.scrollTo( {
			left: slide.offsetLeft - track.offsetLeft,
			behavior: reduce ? 'auto' : 'smooth',
		} );
	};

	const controls = document.createElement( 'div' );
	controls.className = 'neco-slider__controls';
	const live = document.createElement( 'p' );
	live.className = 'screen-reader-text';
	live.setAttribute( 'aria-live', 'polite' );
	let prev: HTMLButtonElement | null = null;
	let next: HTMLButtonElement | null = null;
	if ( options.arrows ) {
		prev = button( 'neco-slider__button is-prev', '前へ', '‹' );
		next = button( 'neco-slider__button is-next', '次へ', '›' );
		prev.addEventListener( 'click', () => go( current() - 1 ) );
		next.addEventListener( 'click', () => go( current() + 1 ) );
	}
	const dots = document.createElement( 'ul' );
	dots.className = 'neco-slider__dots';
	const renderDots = () => {
		dots.textContent = '';
		for ( let i = 0; i < pages(); i++ ) {
			const li = document.createElement( 'li' );
			const dot = button(
				'neco-slider__dot',
				`${ i + 1 } ページ目へ`,
				''
			);
			dot.addEventListener( 'click', () => go( i ) );
			li.appendChild( dot );
			dots.appendChild( li );
		}
	};
	const update = () => {
		const page = current();
		dots.querySelectorAll( '.neco-slider__dot' ).forEach( ( dot, i ) =>
			dot.setAttribute( 'aria-current', i === page ? 'true' : 'false' )
		);
		if ( prev && next && ! options.loop ) {
			prev.disabled = page <= 0;
			next.disabled = page >= pages() - 1;
		}
		live.textContent = `${ page + 1 } / ${ pages() }`;
	};

	let timer = 0;
	let paused = reduce;
	let hold = false;
	const pause = options.autoplay
		? button( 'neco-slider__button is-pause', '', '' )
		: null;
	const tick = () => {
		window.clearTimeout( timer );
		if ( options.autoplay && ! paused && ! hold && ! document.hidden ) {
			timer = window.setTimeout( () => {
				go( current() + 1 );
				tick();
			}, options.interval * 1000 );
		}
	};
	const renderPause = () => {
		if ( ! pause ) {
			return;
		}
		pause.setAttribute(
			'aria-label',
			paused ? '自動再生を開始' : '自動再生を停止'
		);
		pause.setAttribute( 'aria-pressed', paused ? 'true' : 'false' );
		pause.textContent = paused ? '▶' : '❚❚';
	};
	pause?.addEventListener( 'click', () => {
		paused = ! paused;
		renderPause();
		tick();
	} );

	if ( prev ) {
		controls.appendChild( prev );
	}
	if ( options.dots ) {
		controls.appendChild( dots );
	}
	if ( next ) {
		controls.appendChild( next );
	}
	if ( pause ) {
		controls.appendChild( pause );
	}
	slider.append( controls, live );
	renderDots();
	renderPause();
	update();

	let scrollTimer = 0;
	track.addEventListener(
		'scroll',
		() => {
			window.clearTimeout( scrollTimer );
			scrollTimer = window.setTimeout( update, 80 );
		},
		{ passive: true }
	);
	track.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'ArrowRight' || event.key === 'ArrowLeft' ) {
			event.preventDefault();
			go( current() + ( event.key === 'ArrowRight' ? 1 : -1 ) );
		}
	} );
	const holdOn = () => {
		hold = true;
		tick();
	};
	const holdOff = () => {
		hold = false;
		tick();
	};
	slider.addEventListener( 'pointerenter', holdOn );
	slider.addEventListener( 'pointerleave', holdOff );
	slider.addEventListener( 'focusin', holdOn );
	slider.addEventListener( 'focusout', ( event ) => {
		if ( ! slider.contains( event.relatedTarget as Node ) ) {
			holdOff();
		}
	} );
	document.addEventListener( 'visibilitychange', tick );
	window.addEventListener( 'resize', () => {
		renderDots();
		update();
	} );
	tick();
}

document
	.querySelectorAll< HTMLElement >( '.wp-block-neco-slider' )
	.forEach( setup );

export {};
