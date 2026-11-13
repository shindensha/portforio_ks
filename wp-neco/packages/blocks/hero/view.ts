/**
 * Hero carousel (F06). Builds the controls on the public page:
 * - previous / next, one dot per slide, and a pause button whenever slides change by themselves
 *   (WCAG 2.2.2); autoplay also pauses while the pointer or focus is inside, or the tab is hidden
 * - swipe on touch screens, arrow keys on the controls
 * - reduced motion: no autoplay, no transitions; videos are paused
 * Without JavaScript the slides stay stacked one under another.
 */

const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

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

function setup( hero: HTMLElement ): void {
	const slides = Array.from(
		hero.querySelectorAll< HTMLElement >(
			':scope > .neco-hero__slides > .neco-hero-slide'
		)
	);
	const videos = hero.querySelectorAll< HTMLVideoElement >( 'video' );
	if ( reduce ) {
		videos.forEach( ( video ) => {
			video.pause();
			video.removeAttribute( 'autoplay' );
		} );
	}
	// Background slideshows inside slides (several images behind the same content).
	hero.querySelectorAll< HTMLElement >( '.neco-hero-slide__bgshow' ).forEach(
		( show ) => {
			const images = Array.from(
				show.querySelectorAll< HTMLElement >( 'img' )
			);
			if ( images.length < 2 || reduce ) {
				return;
			}
			const interval = Math.max(
				2000,
				Number( show.dataset.necoInterval ) || 5000
			);
			let index = 0;
			let paused = false;
			const slide = show.closest< HTMLElement >( '.neco-hero-slide' );
			const pause = button(
				'neco-hero__button neco-hero__bg-pause',
				'背景の切り替えを一時停止',
				'Ⅱ'
			);
			pause.setAttribute( 'aria-pressed', 'false' );
			pause.addEventListener( 'click', () => {
				paused = ! paused;
				pause.setAttribute( 'aria-pressed', String( paused ) );
				pause.setAttribute(
					'aria-label',
					paused ? '背景の切り替えを再開' : '背景の切り替えを一時停止'
				);
				pause.textContent = paused ? '▶' : 'Ⅱ';
				slide?.classList.toggle( 'is-bg-paused', paused );
			} );
			slide?.appendChild( pause );
			window.setInterval( () => {
				if ( document.hidden || paused || slide?.inert ) {
					return;
				}
				images[ index ].classList.remove( 'is-active' );
				index = ( index + 1 ) % images.length;
				images[ index ].classList.add( 'is-active' );
			}, interval );
		}
	);
	if ( slides.length < 2 ) {
		return;
	}

	hero.classList.add( 'is-neco-carousel' );
	hero.setAttribute( 'role', 'region' );
	hero.setAttribute( 'aria-roledescription', 'カルーセル' );
	slides.forEach( ( slide, i ) => {
		slide.setAttribute( 'role', 'group' );
		slide.setAttribute( 'aria-roledescription', 'スライド' );
		slide.setAttribute( 'aria-label', `${ i + 1 } / ${ slides.length }` );
	} );

	const controls = document.createElement( 'div' );
	controls.className = 'neco-hero__controls';
	const live = document.createElement( 'div' );
	live.className = 'screen-reader-text';
	live.setAttribute( 'aria-live', 'polite' );
	hero.appendChild( live );

	let current = 0;
	let timer = 0;
	const autoplay = hero.dataset.necoAutoplay === 'true' && ! reduce;
	const interval = Math.max(
		2000,
		Number( hero.dataset.necoInterval ) || 6000
	);
	let playing = autoplay;
	let hovering = false;

	const dots: HTMLButtonElement[] = [];

	const show = ( index: number, announce: boolean ) => {
		const next = ( index + slides.length ) % slides.length;
		slides.forEach( ( slide, i ) => {
			const active = i === next;
			slide.classList.toggle( 'is-active', active );
			slide.classList.toggle( 'is-leaving', i === current && i !== next );
			slide.toggleAttribute( 'inert', ! active );
			slide.setAttribute( 'aria-hidden', active ? 'false' : 'true' );
		} );
		window.setTimeout(
			() =>
				slides.forEach( ( slide ) =>
					slide.classList.remove( 'is-leaving' )
				),
			800
		);
		dots.forEach( ( dot, i ) =>
			dot.setAttribute( 'aria-current', i === next ? 'true' : 'false' )
		);
		current = next;
		// Timeline (§7.2.6): effects inside the slide replay when it becomes active.
		hero.dispatchEvent(
			new CustomEvent( 'neco:slide', {
				detail: { index: next, slide: slides[ next ] },
			} )
		);
		// Only announce changes the visitor asked for (not every autoplay step).
		live.textContent = announce
			? `スライド ${ next + 1 } / ${ slides.length }`
			: '';
	};

	const schedule = () => {
		window.clearTimeout( timer );
		if ( playing && ! hovering && ! document.hidden ) {
			timer = window.setTimeout( () => {
				show( current + 1, false );
				schedule();
			}, interval );
		}
	};

	if ( hero.dataset.necoArrows !== 'false' ) {
		const prev = button(
			'neco-hero__button neco-hero__prev',
			'前のスライド',
			'‹'
		);
		const next = button(
			'neco-hero__button neco-hero__next',
			'次のスライド',
			'›'
		);
		prev.addEventListener( 'click', () => {
			show( current - 1, true );
			schedule();
		} );
		next.addEventListener( 'click', () => {
			show( current + 1, true );
			schedule();
		} );
		controls.append( prev );
		if ( hero.dataset.necoDots !== 'false' ) {
			controls.append( dotList() );
		}
		controls.append( next );
	} else if ( hero.dataset.necoDots !== 'false' ) {
		controls.append( dotList() );
	}

	function dotList(): HTMLElement {
		const list = document.createElement( 'ul' );
		list.className = 'neco-hero__dots';
		slides.forEach( ( _slide, i ) => {
			const item = document.createElement( 'li' );
			const dot = button(
				'neco-hero__dot',
				`スライド ${ i + 1 } を表示`,
				''
			);
			dot.addEventListener( 'click', () => {
				show( i, true );
				schedule();
			} );
			dots.push( dot );
			item.append( dot );
			list.append( item );
		} );
		return list;
	}

	if ( autoplay ) {
		const pause = button(
			'neco-hero__button neco-hero__pause',
			'スライドの自動再生を一時停止',
			'❚❚'
		);
		pause.setAttribute( 'aria-pressed', 'false' );
		pause.addEventListener( 'click', () => {
			playing = ! playing;
			pause.setAttribute( 'aria-pressed', playing ? 'false' : 'true' );
			pause.setAttribute(
				'aria-label',
				playing
					? 'スライドの自動再生を一時停止'
					: 'スライドの自動再生を再開'
			);
			pause.textContent = playing ? '❚❚' : '▶';
			videos.forEach( ( video ) =>
				playing ? video.play().catch( () => undefined ) : video.pause()
			);
			schedule();
		} );
		controls.prepend( pause );
	}

	controls.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'ArrowLeft' || event.key === 'ArrowRight' ) {
			event.preventDefault();
			show( current + ( event.key === 'ArrowRight' ? 1 : -1 ), true );
			schedule();
		}
	} );

	// Pause while the pointer or keyboard focus is inside, and while the tab is hidden.
	hero.addEventListener( 'pointerenter', () => {
		hovering = true;
		schedule();
	} );
	hero.addEventListener( 'pointerleave', () => {
		hovering = false;
		schedule();
	} );
	hero.addEventListener( 'focusin', () => {
		hovering = true;
		schedule();
	} );
	hero.addEventListener( 'focusout', ( event ) => {
		if ( ! hero.contains( event.relatedTarget as Node ) ) {
			hovering = false;
			schedule();
		}
	} );
	document.addEventListener( 'visibilitychange', schedule );

	// Swipe.
	let startX = 0;
	hero.addEventListener( 'pointerdown', ( event ) => {
		startX = event.clientX;
	} );
	hero.addEventListener( 'pointerup', ( event ) => {
		const dx = event.clientX - startX;
		if ( event.pointerType !== 'mouse' && Math.abs( dx ) > 50 ) {
			show( current + ( dx < 0 ? 1 : -1 ), true );
			schedule();
		}
	} );

	hero.appendChild( controls );
	show( 0, false );
	schedule();
}

document
	.querySelectorAll< HTMLElement >( '.wp-block-neco-hero' )
	.forEach( ( hero ) => {
		try {
			setup( hero );
		} catch {
			// Leave the slides stacked if anything fails.
			hero.classList.remove( 'is-neco-carousel' );
		}
	} );
