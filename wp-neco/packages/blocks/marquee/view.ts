/**
 * Marquee: duplicates the content once (hidden from assistive technology and focus) so the
 * loop has no gap, and adds a pause button. Nothing moves with reduced motion.
 */
const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

function setup( marquee: HTMLElement ): void {
	const track = marquee.querySelector< HTMLElement >(
		':scope > .neco-marquee__track'
	);
	if ( ! track || reduce ) {
		return;
	}
	const lane = document.createElement( 'div' );
	lane.className = 'neco-marquee__lane';
	track.replaceWith( lane );
	lane.appendChild( track );
	const copy = track.cloneNode( true ) as HTMLElement;
	copy.setAttribute( 'aria-hidden', 'true' );
	copy.setAttribute( 'inert', '' );
	copy.querySelectorAll( '[id]' ).forEach( ( el ) =>
		el.removeAttribute( 'id' )
	);
	lane.appendChild( copy );
	marquee.classList.add( 'is-neco-running' );

	if ( marquee.dataset.necoMarqueePause ) {
		const button = document.createElement( 'button' );
		button.type = 'button';
		button.className = 'neco-marquee__pause';
		const update = () => {
			const paused = marquee.classList.contains( 'is-paused' );
			button.setAttribute( 'aria-pressed', paused ? 'true' : 'false' );
			button.setAttribute(
				'aria-label',
				paused ? '流れを再開' : '流れを停止'
			);
			button.textContent = paused ? '▶' : '❚❚';
		};
		button.addEventListener( 'click', () => {
			marquee.classList.toggle( 'is-paused' );
			update();
		} );
		update();
		marquee.appendChild( button );
	}
}

document
	.querySelectorAll< HTMLElement >( '.wp-block-neco-marquee' )
	.forEach( setup );

export {};
