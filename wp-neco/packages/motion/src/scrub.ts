/**
 * Scroll-linked entrances (design §7.2.6, scroll scene): the entrance is not played over time
 * but follows the scroll position between the start and end percent, and runs backwards when
 * scrolling back. An optional exit range plays it in reverse again.
 *
 * Any entrance works: its start state ("is-neco-armed") and end state ("is-neco-in
 * is-neco-done") are read from the computed styles once, and a paused Web Animation between
 * the two is moved with the scroll position. Split text animates each unit with its share of
 * the range (stagger). Shared by the front-end runtime and the editor's timeline preview.
 */

export interface SceneTimeline {
	start: number;
	end: number;
	/** "scrub": follows the scroll (default). "time": plays over time when start is passed. */
	mode: 'scrub' | 'time';
	/** Scroll percent where the exit (reverse) starts; null = stays shown. */
	out: number | null;
}

const PROPS = [
	'opacity',
	'transform',
	'translate',
	'scale',
	'rotate',
	'filter',
	'clipPath',
	'letterSpacing',
] as const;

/**
 * Read "start end mode out" from data-neco-tl.
 *
 * @param data Attribute value.
 */
export function parseSceneTimeline( data: string | undefined ): SceneTimeline {
	const [ s, e, m, o ] = ( data || '0 100' ).split( ' ' );
	const start = Math.max( 0, Math.min( 99, Number( s ) || 0 ) );
	const end = Math.max( start + 1, Math.min( 100, Number( e ) || 100 ) );
	const out = o !== undefined && o !== '' ? Number( o ) : NaN;
	return {
		start,
		end,
		mode: m === 't' ? 'time' : 'scrub',
		out: Number.isFinite( out ) && out >= end ? Math.min( 100, out ) : null,
	};
}

/**
 * Position inside the entrance (0 hidden … 1 shown) at a scroll percent, including the exit.
 *
 * @param percent Scroll percent of the scene (0–100).
 * @param tl      Timeline.
 */
export function sceneLocal( percent: number, tl: SceneTimeline ): number {
	const length = Math.max( 1, tl.end - tl.start );
	const enter = Math.min( 1, Math.max( 0, ( percent - tl.start ) / length ) );
	if ( tl.out === null ) {
		return enter;
	}
	const leave = Math.min( 1, Math.max( 0, ( percent - tl.out ) / length ) );
	return Math.min( enter, 1 - leave );
}

type Frame = Record< string, string >;

function read( el: HTMLElement ): Frame {
	const style = el.ownerDocument.defaultView!.getComputedStyle( el );
	const frame: Frame = {};
	for ( const prop of PROPS ) {
		const value = ( style as any )[ prop ] as string | undefined;
		if ( value !== undefined && value !== '' ) {
			frame[ prop ] = value;
		}
	}
	return frame;
}

export interface Scrubber {
	set: ( local: number ) => void;
	destroy: () => void;
}

/**
 * Create a scrubber for an entrance element, or null when Web Animations are unavailable.
 *
 * @param el Element with data-neco-rv.
 */
export function createScrub( el: HTMLElement ): Scrubber | null {
	if ( typeof el.animate !== 'function' ) {
		return null;
	}
	const units = Array.from(
		el.querySelectorAll< HTMLElement >( '.neco-rv-unit' )
	);
	const targets = units.length ? units : [ el ];
	const previousTransition = el.style.transition;

	// Start state.
	el.style.transition = 'none';
	targets.forEach( ( t ) => ( t.style.transition = 'none' ) );
	el.classList.remove( 'is-neco-in', 'is-neco-done' );
	el.classList.add( 'is-neco-armed' );
	const from = targets.map( read );
	// End state (no CSS animation running).
	el.classList.add( 'is-neco-in', 'is-neco-done' );
	const to = targets.map( read );

	const count = targets.length;
	// Each unit takes 60% of the range when split; the starts are spread over the rest.
	const share = count > 1 ? 0.6 : 1;
	const animations = targets.map( ( target, i ) => {
		const animation = target.animate( [ from[ i ], to[ i ] ], {
			duration: 1000,
			fill: 'both',
			easing: 'linear',
		} );
		animation.pause();
		return {
			animation,
			offset: count > 1 ? ( i / ( count - 1 ) ) * ( 1 - share ) : 0,
		};
	} );

	return {
		set( local: number ) {
			for ( const { animation, offset } of animations ) {
				const t = Math.min(
					1,
					Math.max( 0, ( local - offset ) / share )
				);
				animation.currentTime = t * 1000;
			}
		},
		destroy() {
			animations.forEach( ( { animation } ) => animation.cancel() );
			targets.forEach( ( t ) => ( t.style.transition = '' ) );
			el.style.transition = previousTransition;
		},
	};
}
