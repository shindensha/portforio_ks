/**
 * Scene backgrounds that switch along the scroll (design §8.5), shared by the scroll scene
 * and the シーンスタジオ scene. Markup: .neco-scene__bg nodes with data-start (percent),
 * optional data-transition / data-duration; the scene element carries
 * data-neco-bg-transition and --neco-bg-dur.
 */
import { BG_OUT, BG_OUT_ON_TOP } from '../scroll-scene/transitions';

const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' );
const mobile = window.matchMedia( '(max-width: 781px)' );

export interface BgState {
	nodes: HTMLElement[];
	starts: number[];
	current: number;
	token: number;
}
const bgStates = new WeakMap< HTMLElement, BgState >();

export function bgState( scene: HTMLElement ): BgState | null {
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
export function loadVideo( node: HTMLElement ): void {
	const video = node.querySelector< HTMLVideoElement >( 'video[data-src]' );
	if ( ! video || video.src ) {
		return;
	}
	video.src =
		( mobile.matches && video.dataset.srcMobile ) ||
		video.dataset.src ||
		'';
}

export function playVideo( node: HTMLElement, on: boolean ): void {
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

export function switchBackground( scene: HTMLElement, percent: number ): void {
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
