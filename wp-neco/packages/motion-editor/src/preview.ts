/**
 * Plays effects inside the editor canvas on request. The canvas stays still otherwise
 * (design §7.2.6: "編集キャンバスは通常静止し、再生ボタンでプレビュー").
 */
import { forceHover, HOVER_CLASS } from '../../editor-core/src/hover-mirror';
import type { Output } from './fx';

function canvasElement( clientId: string ): HTMLElement | null {
	const iframe = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	const doc = iframe?.contentDocument ?? document;
	return doc.getElementById( `block-${ clientId }` );
}

const timers = new Map< string, number >();
const backgroundPreviews = new Map< string, () => void >();

export function previewReveal( clientId: string, totalMs: number ): void {
	const el = canvasElement( clientId );
	if ( ! el ) {
		return;
	}
	window.clearTimeout( timers.get( clientId ) );
	el.classList.remove( 'is-neco-in', 'is-neco-done' );
	el.classList.add( 'is-neco-armed' );
	// Read layout so the armed state is applied before the transition starts.
	void el.offsetWidth;
	requestAnimationFrame( () => {
		el.classList.add( 'is-neco-in' );
		timers.set(
			clientId,
			window.setTimeout(
				() => {
					el.classList.remove(
						'is-neco-armed',
						'is-neco-in',
						'is-neco-done'
					);
				},
				Math.min( totalMs, 20000 ) + 400
			)
		);
	} );
}

export function previewLoop( clientId: string, on: boolean ): void {
	const el = canvasElement( clientId );
	el?.classList.toggle( 'is-neco-visible', on );
}

/**
 * One requested preview of the same background travel used on the public page.
 * @param clientId
 * @param strength
 */
export function previewBackground( clientId: string, strength = 25 ): void {
	const el = canvasElement( clientId );
	if (
		! el ||
		window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches
	) {
		return;
	}
	backgroundPreviews.get( clientId )?.();
	const previous = el.style.getPropertyValue( '--neco-bgpx-y' );
	let frame = 0;
	const stop = () => {
		window.cancelAnimationFrame( frame );
		if ( previous ) {
			el.style.setProperty( '--neco-bgpx-y', previous );
		} else {
			el.style.removeProperty( '--neco-bgpx-y' );
		}
		backgroundPreviews.delete( clientId );
	};
	backgroundPreviews.set( clientId, stop );
	const start = window.performance.now();
	const travel =
		( el.getBoundingClientRect().height *
			0.12 *
			( Number.isFinite( strength ) ? strength : 25 ) ) /
		100;
	const loop = ( now: number ) => {
		const p = Math.min( 1, ( now - start ) / 1800 );
		if ( ! el.isConnected || p === 1 ) {
			stop();
			return;
		}
		el.style.setProperty(
			'--neco-bgpx-y',
			`${ Math.sin( p * Math.PI * 2 ) * travel }px`
		);
		frame = window.requestAnimationFrame( loop );
	};
	frame = window.requestAnimationFrame( loop );
}

window.addEventListener( 'neco:preview-bg', ( event ) => {
	const id = ( event as CustomEvent ).detail?.clientId;
	if ( typeof id === 'string' ) {
		previewBackground( id, ( event as CustomEvent ).detail?.strength );
	}
} );

/* ---------------------------------------------------------------- candidate preview */

/** Data attributes that need the public runtime and are left out of a quick preview. */
const SKIP_DATA = [ 'data-neco-split', 'data-neco-tl', 'data-neco-trigger' ];

let restoreCandidate: ( () => void ) | null = null;

/**
 * Show an effect on the block for a moment without changing the block (effect gallery:
 * point at a tile to try it on the block, click to keep it). The block's own classes,
 * data attributes and inline style are restored by stopCandidate().
 *
 * @param clientId Block client id.
 * @param output   Output of computeOutput() for the block's effects with the candidate.
 * @param kind     What to play: entrance, loop or hover look.
 */
export function previewCandidate(
	clientId: string,
	output: Output,
	kind: 'reveal' | 'loop' | 'hover'
): void {
	stopCandidate();
	const el = canvasElement( clientId );
	if ( ! el ) {
		return;
	}
	const className = el.className;
	const forcedChildren = Array.from(
		el.querySelectorAll( `.${ HOVER_CLASS }` )
	);
	const style = el.getAttribute( 'style' );
	const saved: Array< [ string, string ] > = [];
	for ( const attr of Array.from( el.attributes ) ) {
		if ( attr.name.startsWith( 'data-neco-' ) ) {
			saved.push( [ attr.name, attr.value ] );
		}
	}
	for ( const [ name ] of saved ) {
		el.removeAttribute( name );
	}
	for ( const name of Array.from( el.classList ) ) {
		if ( /^(neco-(rv|lp|hv|fx|st|sp)|is-neco-)/.test( name ) ) {
			el.classList.remove( name );
		}
	}
	el.classList.add( ...output.classes );
	for ( const [ name, value ] of Object.entries( output.data ) ) {
		if ( ! SKIP_DATA.includes( name ) ) {
			el.setAttribute( name, String( value ) );
		}
	}
	for ( const [ name, value ] of Object.entries( output.style ) ) {
		el.style.setProperty( name, String( value ) );
	}
	let timer = 0;
	if ( kind === 'reveal' ) {
		el.classList.add( 'is-neco-armed' );
		void el.offsetWidth;
		timer = window.setTimeout( () => el.classList.add( 'is-neco-in' ), 60 );
	} else if ( kind === 'loop' ) {
		el.classList.add( 'is-neco-visible' );
	} else {
		forceHover( el, true );
	}
	restoreCandidate = () => {
		window.clearTimeout( timer );
		forceHover( el, false );
		el.className = className;
		forcedChildren.forEach( ( child ) =>
			child.classList.add( HOVER_CLASS )
		);
		if ( style === null ) {
			el.removeAttribute( 'style' );
		} else {
			el.setAttribute( 'style', style );
		}
		for ( const attr of Array.from( el.attributes ) ) {
			if ( attr.name.startsWith( 'data-neco-' ) ) {
				el.removeAttribute( attr.name );
			}
		}
		for ( const [ name, value ] of saved ) {
			el.setAttribute( name, value );
		}
	};
}

/** Put the block back as it was before previewCandidate(). */
export function stopCandidate(): void {
	restoreCandidate?.();
	restoreCandidate = null;
}
