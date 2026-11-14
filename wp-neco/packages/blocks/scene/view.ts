/**
 * WP-NECO シーン: the stage sticks while the scene's tall box passes the screen; the
 * position (0…100 %) switches the backgrounds and sets each layer's look with the same
 * function the studio preview uses. With reduced motion, or "スマホでは省略" on phones, the
 * scene does not run and the layers stay a normal column.
 */
import { layerState, type Layer } from '../../scene-studio/src/model';
import { bgState, playVideo, switchBackground } from '../shared/scene-bg';

const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' );
const mobile = window.matchMedia( '(max-width: 781px)' );

interface Item {
	el: HTMLElement;
	layer: Pick< Layer, 'in' | 'out' | 'parallax' >;
	last: string;
}

const scenes = Array.from(
	document.querySelectorAll< HTMLElement >(
		'.wp-block-neco-scene[data-neco-studio-scene]'
	)
).map( ( el ) => ( {
	el,
	items: Array.from(
		el.querySelectorAll< HTMLElement >( '.neco-ss__layer[data-ss]' )
	).map( ( layerEl ): Item => {
		let data: any = {};
		try {
			data = JSON.parse( layerEl.dataset.ss || '{}' );
		} catch {
			data = {};
		}
		return {
			el: layerEl,
			layer: {
				in: data.in ?? null,
				out: data.out ?? null,
				parallax: Number( data.px ) || 0,
			},
			last: '',
		};
	} ),
} ) );

function active( scene: HTMLElement ): boolean {
	return (
		! reduce.matches &&
		! ( mobile.matches && scene.classList.contains( 'is-simplify-mobile' ) )
	);
}

function paint( item: Item, p: number, running: boolean ): void {
	const s = running
		? layerState( item.layer as Layer, p )
		: {
				opacity: 1,
				transform: '',
				filter: '',
				clipPath: '',
				letterSpacing: '',
				transformOrigin: '',
				gone: false,
		  };
	const key = `${ s.opacity }|${ s.transform }|${ s.filter }|${ s.clipPath }|${ s.letterSpacing }|${ s.transformOrigin }`;
	if ( key === item.last ) {
		return;
	}
	item.last = key;
	const st = item.el.style;
	st.opacity = s.opacity === 1 ? '' : String( s.opacity );
	st.transform = s.transform;
	st.filter = s.filter;
	st.clipPath = s.clipPath;
	st.letterSpacing = s.letterSpacing;
	st.transformOrigin = s.transformOrigin;
	st.visibility = s.gone ? 'hidden' : '';
}

let frame = 0;
function update(): void {
	frame = 0;
	const vh = window.innerHeight || 1;
	for ( const { el, items } of scenes ) {
		const running = el.classList.contains( 'is-neco-running' );
		if ( ! running ) {
			continue;
		}
		const rect = el.getBoundingClientRect();
		if ( rect.bottom < -vh || rect.top > vh * 2 ) {
			continue;
		}
		const distance = Math.max( 1, rect.height - vh );
		const progress = Math.min( 1, Math.max( 0, -rect.top / distance ) );
		const p = Math.round( progress * 1000 ) / 10;
		switchBackground( el, p );
		el.dataset.necoProgress = String( p / 100 );
		el.style.setProperty( '--neco-scene-progress', String( p / 100 ) );
		items.forEach( ( item ) => paint( item, p, true ) );
	}
}

function schedule(): void {
	if ( ! frame ) {
		frame = window.requestAnimationFrame( update );
	}
}

function setup(): void {
	for ( const { el, items } of scenes ) {
		const run = active( el );
		el.classList.toggle( 'is-neco-running', run );
		const bgs = bgState( el );
		if ( bgs ) {
			if ( ! run ) {
				++bgs.token;
				bgs.current = 0;
				bgs.nodes.forEach( ( node, i ) => {
					node.classList.toggle( 'is-active', i === 0 );
					node.classList.remove( 'is-leaving', 'is-on-top' );
					node.style.animationName = '';
					playVideo( node, false );
				} );
			} else {
				playVideo( bgs.nodes[ bgs.current ], true );
			}
		}
		if ( ! run ) {
			items.forEach( ( item ) => paint( item, 100, false ) );
		}
	}
	update();
}

/* ------------------------------------------------------------------ スライダー */

const OUT: Record< string, string > = {
	slide: 'neco-sl-out-slide',
	'slide-up': 'neco-sl-out-slide-up',
	flip: 'neco-sl-out-flip',
};

function startSlider( el: HTMLElement ): void {
	let data: any = {};
	try {
		data = JSON.parse( el.dataset.necoStudioSlider || '{}' );
	} catch {
		data = {};
	}
	const slides = Array.from(
		el.querySelectorAll< HTMLElement >( '.neco-ssl__slide' )
	);
	if ( ! slides.length ) {
		return;
	}
	const still = reduce.matches;
	const kind = still ? 'none' : String( data.transition || 'fade' );
	const speed = still ? 0 : Number( data.speed ) || 0;
	const interval = Math.max( 1500, Number( data.interval ) || 6000 );
	const loop = data.loop !== false;
	const autoplay = Boolean( data.autoplay ) && ! still;
	const items = slides.map( ( slide ) =>
		Array.from(
			slide.querySelectorAll< HTMLElement >( '.neco-ss__layer[data-ss]' )
		).map( ( layerEl ): Item => {
			let d: any = {};
			try {
				d = JSON.parse( layerEl.dataset.ss || '{}' );
			} catch {
				d = {};
			}
			return {
				el: layerEl,
				layer: {
					in: d.in ?? null,
					// Without autoplay a slide stays: its layers do not leave.
					out: autoplay ? d.out ?? null : null,
					parallax: 0,
				},
				last: '',
			};
		} )
	);
	const prevBtn = el.querySelector< HTMLButtonElement >(
		'.neco-ssl__arrow.is-prev'
	);
	const nextBtn = el.querySelector< HTMLButtonElement >(
		'.neco-ssl__arrow.is-next'
	);
	const dots = Array.from(
		el.querySelectorAll< HTMLButtonElement >( '.neco-ssl__dot' )
	);
	const pause = el.querySelector< HTMLButtonElement >( '.neco-ssl__pause' );
	el.querySelectorAll< HTMLElement >( '[hidden]' ).forEach( ( node ) => {
		if (
			node.matches(
				'.neco-ssl__arrow, .neco-ssl__dots, .neco-ssl__pause'
			)
		) {
			node.hidden = false;
		}
	} );
	el.classList.add( 'is-neco-running' );
	let index = 0;
	let started = performance.now();
	let paused = false;
	let hold = false;
	let timer = 0;

	const mark = () => {
		slides.forEach( ( slide, i ) => {
			const on = i === index;
			slide.setAttribute( 'aria-hidden', on ? 'false' : 'true' );
			if ( on ) {
				slide.removeAttribute( 'inert' );
			} else {
				slide.setAttribute( 'inert', '' );
			}
		} );
		dots.forEach( ( dot, i ) =>
			dot.setAttribute( 'aria-current', i === index ? 'true' : 'false' )
		);
		if ( prevBtn ) {
			prevBtn.disabled = ! loop && index === 0;
		}
		if ( nextBtn ) {
			nextBtn.disabled = ! loop && index === slides.length - 1;
		}
	};
	const go = ( target: number, dir: 1 | -1 ) => {
		let next = target;
		if ( next < 0 || next >= slides.length ) {
			if ( ! loop ) {
				return;
			}
			next = ( next + slides.length ) % slides.length;
		}
		if ( next === index ) {
			return;
		}
		const prev = slides[ index ];
		const incoming = slides[ next ];
		window.clearTimeout( timer );
		slides.forEach( ( slide ) => {
			if ( slide !== prev && slide !== incoming ) {
				slide.classList.remove( 'is-active', 'is-leaving', 'is-back' );
				slide.style.animationName = '';
			}
		} );
		incoming.classList.toggle( 'is-back', dir < 0 );
		prev.classList.toggle( 'is-back', dir < 0 );
		incoming.classList.remove( 'is-leaving' );
		incoming.classList.add( 'is-active' );
		prev.classList.remove( 'is-active' );
		if ( kind !== 'none' ) {
			incoming.style.animationName = `neco-sl-in-${ kind }${
				kind === 'wipe' && dir < 0 ? '-back' : ''
			}`;
			prev.classList.add( 'is-leaving' );
			prev.style.animationName = OUT[ kind ] || '';
		}
		index = next;
		started = performance.now();
		items[ index ].forEach( ( item ) => {
			item.last = '';
			paint( item, 0, true );
		} );
		mark();
		timer = window.setTimeout( () => {
			prev.classList.remove( 'is-leaving' );
			prev.style.animationName = '';
			incoming.style.animationName = '';
		}, speed + 60 );
	};
	const tick = ( now: number ) => {
		const p = still
			? 100
			: Math.min( 100, ( ( now - started ) / interval ) * 100 );
		items[ index ].forEach( ( item ) => paint( item, p, true ) );
		if ( autoplay && ! paused && ! hold && p >= 100 ) {
			if ( loop || index < slides.length - 1 ) {
				go( index + 1, 1 );
			}
		} else if ( ( paused || hold ) && p >= 100 ) {
			// Waiting: keep the slide fully shown.
			started = now - interval;
		}
		window.requestAnimationFrame( tick );
	};

	slides.forEach( ( slide, i ) => {
		slide.classList.toggle( 'is-active', i === 0 );
		items[ i ].forEach( ( item ) => paint( item, 0, true ) );
	} );
	mark();
	prevBtn?.addEventListener( 'click', () => go( index - 1, -1 ) );
	nextBtn?.addEventListener( 'click', () => go( index + 1, 1 ) );
	dots.forEach( ( dot, i ) =>
		dot.addEventListener( 'click', () => go( i, i < index ? -1 : 1 ) )
	);
	pause?.addEventListener( 'click', () => {
		paused = ! paused;
		pause.setAttribute( 'aria-pressed', paused ? 'true' : 'false' );
		pause.textContent = paused ? '再生' : '停止';
	} );
	if ( ! autoplay && pause ) {
		pause.hidden = true;
	}
	el.addEventListener( 'pointerenter', () => ( hold = true ) );
	el.addEventListener( 'pointerleave', () => ( hold = false ) );
	el.addEventListener( 'focusin', () => ( hold = true ) );
	el.addEventListener( 'focusout', ( event ) => {
		if ( ! el.contains( event.relatedTarget as Node ) ) {
			hold = false;
		}
	} );
	document.addEventListener( 'visibilitychange', () => {
		hold = document.hidden;
	} );
	el.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'ArrowRight' ) {
			go( index + 1, 1 );
		} else if ( event.key === 'ArrowLeft' ) {
			go( index - 1, -1 );
		}
	} );
	let x0: number | null = null;
	el.addEventListener( 'pointerdown', ( event ) => {
		x0 = event.clientX;
	} );
	el.addEventListener( 'pointerup', ( event ) => {
		if ( x0 !== null && Math.abs( event.clientX - x0 ) > 40 ) {
			if ( event.clientX < x0 ) {
				go( index + 1, 1 );
			} else {
				go( index - 1, -1 );
			}
		}
		x0 = null;
	} );
	window.requestAnimationFrame( tick );
}

/** Scrollbar width, so full-width blocks (100vw) stay inside the page. */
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
document
	.querySelectorAll< HTMLElement >(
		'.wp-block-neco-scene[data-neco-studio-slider]'
	)
	.forEach( startSlider );

if ( scenes.length ) {
	setup();
	window.addEventListener( 'scroll', schedule, { passive: true } );
	window.addEventListener( 'resize', schedule );
	mobile.addEventListener?.( 'change', setup );
	reduce.addEventListener?.( 'change', setup );
	window.addEventListener( 'pageshow', setup );
}

export {};
