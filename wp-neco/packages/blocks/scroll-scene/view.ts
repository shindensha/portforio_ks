import { BG_OUT, BG_OUT_ON_TOP } from './transitions';

/**
 * Scroll scene: progress 0…1 while the scene's tall box passes the viewport. The value is
 * written to --neco-scene-progress / data-neco-progress and announced to listeners with the
 * "neco:scene-progress" event (the Motion runtime plays child timelines from it).
 * With reduced motion, or "simplify on mobile" on phones, the scene does not run.
 */
const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' );
const mobile = window.matchMedia( '(max-width: 781px)' );

const scenes = Array.from(
	document.querySelectorAll< HTMLElement >(
		'.wp-block-neco-scroll-scene[data-neco-scene]'
	)
);

function active( scene: HTMLElement ): boolean {
	return (
		! reduce.matches &&
		! ( mobile.matches && scene.classList.contains( 'is-simplify-mobile' ) )
	);
}

/* ---------------------------------------------------------- Backgrounds (design §8.5) */

interface BgState {
	nodes: HTMLElement[];
	starts: number[];
	current: number;
	token: number;
}
const bgStates = new WeakMap< HTMLElement, BgState >();

function bgState( scene: HTMLElement ): BgState | null {
	let state = bgStates.get( scene );
	if ( ! state ) {
		const nodes = Array.from(
			scene.querySelectorAll< HTMLElement >( '.neco-scene__bg' )
		);
		if ( ! nodes.length ) {
			return null;
		}
		state = {
			nodes,
			starts: nodes.map( ( n ) => Number( n.dataset.start ) || 0 ),
			current: 0,
			token: 0,
		};
		bgStates.set( scene, state );
		nodes.forEach( loadVideo );
	}
	return state;
}

/**
 * Videos load when their background is about to be used (phone source on phones).
 * @param node
 */
function loadVideo( node: HTMLElement ): void {
	const video = node.querySelector< HTMLVideoElement >( 'video[data-src]' );
	if ( ! video || video.src ) {
		return;
	}
	video.src =
		( mobile.matches && video.dataset.srcMobile ) ||
		video.dataset.src ||
		'';
}

function playVideo( node: HTMLElement, on: boolean ): void {
	const video = node.querySelector< HTMLVideoElement >( 'video' );
	if ( ! video ) {
		return;
	}
	if ( on && ! reduce.matches ) {
		video.play().catch( () => {} );
	} else {
		video.pause();
	}
}

function switchBackground( scene: HTMLElement, percent: number ): void {
	const state = bgState( scene );
	if ( ! state ) {
		return;
	}
	let index = 0;
	state.starts.forEach( ( start, i ) => {
		if ( start <= percent + 1e-6 ) {
			index = i;
		}
	} );
	if ( index === state.current ) {
		return;
	}
	const prev = state.nodes[ state.current ];
	const next = state.nodes[ index ];
	// The background that comes in decides the transition (its own, else the scene's).
	const kind = reduce.matches
		? 'none'
		: next.dataset.transition || scene.dataset.necoBgTransition || 'fade';
	const own = Number( next.dataset.duration );
	next.style.animationDuration =
		Number.isFinite( own ) && next.dataset.duration ? `${ own }ms` : '';
	prev.style.animationDuration = next.style.animationDuration;
	const token = ++state.token;
	state.current = index;
	state.nodes.forEach( ( node ) => {
		if ( node !== prev && node !== next ) {
			node.classList.remove( 'is-active', 'is-leaving', 'is-on-top' );
			node.style.animationName = '';
			playVideo( node, false );
		}
	} );
	next.classList.remove( 'is-leaving', 'is-on-top' );
	next.style.animationName = '';
	next.classList.add( 'is-active' );
	playVideo( next, true );
	if ( kind === 'none' ) {
		prev.classList.remove( 'is-active', 'is-leaving', 'is-on-top' );
		prev.style.animationName = '';
		playVideo( prev, false );
		return;
	}
	next.style.animationName = `neco-bgin-${ kind }`;
	prev.classList.add( 'is-leaving' );
	prev.classList.toggle( 'is-on-top', BG_OUT_ON_TOP.includes( kind ) );
	prev.style.animationName = BG_OUT.includes( kind )
		? `neco-bgout-${ kind }`
		: '';
	const fallback = parseFloat(
		getComputedStyle( scene ).getPropertyValue( '--neco-bg-dur' )
	);
	let duration = Number.isFinite( fallback ) ? fallback : 800;
	if ( next.dataset.duration && Number.isFinite( own ) ) {
		duration = own;
	}
	window.setTimeout( () => {
		if ( token !== state.token ) {
			return;
		}
		prev.classList.remove( 'is-active', 'is-leaving', 'is-on-top' );
		prev.style.animationName = '';
		next.style.animationName = '';
		playVideo( prev, false );
	}, duration + 50 );
}

let frame = 0;
function update(): void {
	frame = 0;
	const vh = window.innerHeight || 1;
	for ( const scene of scenes ) {
		if ( ! scene.classList.contains( 'is-neco-running' ) ) {
			continue;
		}
		const rect = scene.getBoundingClientRect();
		if ( rect.bottom < -vh || rect.top > vh * 2 ) {
			continue; // Far off screen: skip.
		}
		const distance = Math.max( 1, rect.height - vh );
		const progress = Math.min( 1, Math.max( 0, -rect.top / distance ) );
		const rounded = Math.round( progress * 1000 ) / 1000;
		switchBackground( scene, rounded * 100 );
		if ( scene.dataset.necoProgress !== String( rounded ) ) {
			scene.dataset.necoProgress = String( rounded );
			scene.style.setProperty(
				'--neco-scene-progress',
				String( rounded )
			);
			scene.dispatchEvent(
				new CustomEvent( 'neco:scene-progress', {
					detail: { progress: rounded },
				} )
			);
		}
	}
}

function schedule(): void {
	if ( ! frame ) {
		frame = window.requestAnimationFrame( update );
	}
}

function setup(): void {
	for ( const scene of scenes ) {
		const run = active( scene );
		scene.classList.toggle( 'is-neco-running', run );
		const bgs = bgState( scene );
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
			scene.dataset.necoProgress = '1';
			scene.style.setProperty( '--neco-scene-progress', '1' );
			scene.dispatchEvent(
				new CustomEvent( 'neco:scene-progress', {
					detail: { progress: 1 },
				} )
			);
		}
	}
	update();
}

if ( scenes.length ) {
	setup();
	window.addEventListener( 'scroll', schedule, { passive: true } );
	window.addEventListener( 'resize', schedule );
	mobile.addEventListener?.( 'change', setup );
	reduce.addEventListener?.( 'change', setup );
	// History restore (bfcache): recompute.
	window.addEventListener( 'pageshow', setup );
}

export {};
