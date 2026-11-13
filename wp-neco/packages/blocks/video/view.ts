/**
 * WP-NECO インタラクティブ動画: shows each explanation while the video is within its time
 * range; cues marked "pause" stop the video once until the viewer resumes. The chapter list
 * jumps to each point.
 */
import {
	getContext,
	getElement,
	store,
	withScope,
} from '@wordpress/interactivity';

interface Cue {
	time: number;
	duration: number;
	pause: boolean;
}
interface Context {
	active: number;
	paused: number;
	ready: boolean;
	cues: Cue[];
	i?: number;
}

const passed = new WeakMap< HTMLVideoElement, Set< number > >();

function videoOf( el: Element | null | undefined ): HTMLVideoElement | null {
	return (
		el
			?.closest( '.wp-block-neco-video' )
			?.querySelector< HTMLVideoElement >( 'video' ) || null
	);
}

store( 'neco/video', {
	state: {
		get isActive(): boolean {
			const c = getContext< Context >();
			return c.ready && c.active === c.i;
		},
	},
	actions: {
		seek() {
			const c = getContext< Context >();
			const video = videoOf( getElement().ref );
			const cue = c.cues[ c.i ?? 0 ];
			if ( ! video || ! cue ) {
				return;
			}
			passed.get( video )?.delete( c.i ?? 0 );
			video.currentTime = cue.time;
			video.play().catch( () => {} );
			video.focus( { preventScroll: true } );
		},
		resume() {
			const c = getContext< Context >();
			c.paused = -1;
			videoOf( getElement().ref )
				?.play()
				.catch( () => {} );
		},
	},
	callbacks: {
		init() {
			const c = getContext< Context >();
			const video = videoOf( getElement().ref );
			if ( ! video || ! c.cues.length ) {
				return;
			}
			passed.set( video, new Set() );
			const update = withScope( () => {
				const t = video.currentTime;
				let active = -1;
				c.cues.forEach( ( cue, i ) => {
					if ( t >= cue.time && t < cue.time + cue.duration ) {
						active = i;
					}
				} );
				c.active = active;
				const seen = passed.get( video )!;
				c.cues.forEach( ( cue, i ) => {
					if (
						cue.pause &&
						! seen.has( i ) &&
						t >= cue.time &&
						t < cue.time + 0.6
					) {
						seen.add( i );
						video.pause();
						c.paused = i;
						c.active = i;
					}
				} );
			} );
			video.addEventListener( 'timeupdate', update );
			video.addEventListener( 'seeked', update );
			c.ready = true;
		},
	},
} );
