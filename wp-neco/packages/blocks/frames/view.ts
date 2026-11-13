/**
 * WP-NECO パラパラ (F08): swaps the frames of a sequence. Frames are preloaded first; until
 * then, with reduced motion, or without JavaScript the first frame stays as a still image.
 */
import {
	getContext,
	getElement,
	store,
	withScope,
} from '@wordpress/interactivity';

interface Context {
	fps: number;
	loop: boolean;
	pingPong: boolean;
	trigger: string;
	index: number;
	ready: boolean;
}

const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' );
const frameLists = new WeakMap< HTMLElement, string[] >();
const timers = new WeakMap< HTMLElement, number >();

function urls( el: HTMLElement ): string[] {
	if ( ! frameLists.has( el ) ) {
		try {
			frameLists.set( el, JSON.parse( el.dataset.necoFrames || '[]' ) );
		} catch {
			frameLists.set( el, [] );
		}
	}
	return frameLists.get( el ) || [];
}

function stop( el: HTMLElement ): void {
	window.clearInterval( timers.get( el ) );
	timers.delete( el );
}

function play( el: HTMLElement, context: Context ): void {
	const list = urls( el );
	if ( list.length < 2 || timers.has( el ) || reduce.matches ) {
		return;
	}
	let direction = 1;
	timers.set(
		el,
		window.setInterval(
			withScope( () => {
				let next = context.index + direction;
				if ( next >= list.length || next < 0 ) {
					if ( context.pingPong ) {
						direction = -direction;
						next = context.index + direction;
					} else if ( context.loop ) {
						next = 0;
					} else {
						stop( el );
						return;
					}
				}
				context.index = next;
				// A one-way ping-pong stops when it is back at the first frame.
				if ( context.pingPong && ! context.loop && next === 0 ) {
					stop( el );
				}
			} ),
			1000 / Math.max( 1, context.fps )
		)
	);
}

const { state } = store( 'neco/frames', {
	state: {
		get src(): string {
			const context = getContext< Context >();
			const el = getElement().ref?.closest< HTMLElement >(
				'.wp-block-neco-frames'
			);
			const list = el ? urls( el ) : [];
			return list[ context.index ] || list[ 0 ] || '';
		},
	},
	actions: {
		hoverOn() {
			const context = getContext< Context >();
			if ( context.trigger === 'hover' && context.ready ) {
				play( getElement().ref as HTMLElement, context );
			}
		},
		hoverOff() {
			const context = getContext< Context >();
			if ( context.trigger === 'hover' ) {
				stop( getElement().ref as HTMLElement );
				context.index = 0;
			}
		},
	},
	callbacks: {
		renderFrame() {
			const image = getElement().ref;
			if (
				image &&
				state.src &&
				image.getAttribute( 'src' ) !== state.src
			) {
				image.setAttribute( 'src', state.src );
			}
		},
		init() {
			const context = getContext< Context >();
			const el = getElement().ref as HTMLElement;
			const list = urls( el );
			reduce.addEventListener(
				'change',
				withScope( () => {
					if ( reduce.matches ) {
						stop( el );
						context.index = 0;
					}
				} )
			);
			if ( list.length < 2 || reduce.matches ) {
				return;
			}
			// Preload every frame before animating, so frames never flash.
			Promise.all(
				list.map(
					( src ) =>
						new Promise< void >( ( resolve ) => {
							const img = new Image();
							img.onload = img.onerror = () => resolve();
							img.src = src;
						} )
				)
			).then(
				withScope( () => {
					context.ready = true;
					if ( context.trigger === 'auto' ) {
						play( el, context );
					} else if ( context.trigger === 'inview' ) {
						const observer = new IntersectionObserver(
							withScope(
								( entries: IntersectionObserverEntry[] ) => {
									if (
										entries.some(
											( e ) => e.isIntersecting
										)
									) {
										play( el, context );
									} else {
										stop( el );
									}
								}
							),
							{ threshold: 0.3 }
						);
						observer.observe( el );
					} else if ( context.trigger === 'scroll' ) {
						const update = withScope( () => {
							const rect = el.getBoundingClientRect();
							const vh = window.innerHeight || 1;
							const p = Math.min(
								1,
								Math.max(
									0,
									( vh - rect.top ) / ( vh + rect.height )
								)
							);
							context.index = Math.min(
								list.length - 1,
								Math.floor( p * list.length )
							);
						} );
						window.addEventListener( 'scroll', update, {
							passive: true,
						} );
						update();
					}
				} )
			);
		},
	},
} );
