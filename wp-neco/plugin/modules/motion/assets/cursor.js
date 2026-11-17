/**
 * WP-NECO custom cursor (F03, design §7.2.8). Only for a fine pointer that can hover: the
 * cursor follows the pointer, marks links and buttons (as chosen: nothing, a little larger or
 * filled), and hides over text fields where the system caret matters. With "replace" the
 * system cursor is hidden. Touch and keyboard use are not affected.
 */
const query = window.matchMedia( '(hover: hover) and (pointer: fine)' );
const cursor = document.querySelector( '.neco-cursor' );

if ( cursor && query.matches ) {
	document.documentElement.classList.add( 'has-neco-cursor' );
	const dot = cursor.querySelector( '.neco-cursor__dot' );
	const ring = cursor.querySelector( '.neco-cursor__ring' );
	// Drawn shapes (桜) sit right on the pointer, like the dot.
	const shape = cursor.querySelector( '.neco-cursor__shape' );
	const reduce = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
	let x = 0;
	let y = 0;
	let rx = 0;
	let ry = 0;
	let frame = 0;
	const tick = () => {
		frame = 0;
		rx += ( x - rx ) * ( reduce ? 1 : 0.22 );
		ry += ( y - ry ) * ( reduce ? 1 : 0.22 );
		// The position uses `translate`, separate from the hover `scale`: with `transform` the scale
		// also multiplied the position, so over links the cursor jumped away from the pointer.
		if ( dot ) {
			dot.style.translate = `${ x }px ${ y }px`;
		}
		if ( ring ) {
			ring.style.translate = `${ rx }px ${ ry }px`;
		}
		if ( shape ) {
			shape.style.translate = `${ x }px ${ y }px`;
		}
		if ( Math.abs( x - rx ) > 0.3 || Math.abs( y - ry ) > 0.3 ) {
			frame = window.requestAnimationFrame( tick );
		}
	};
	document.addEventListener(
		'pointermove',
		( event ) => {
			if ( event.pointerType !== 'mouse' ) {
				return;
			}
			x = event.clientX;
			y = event.clientY;
			cursor.classList.add( 'is-on' );
			const target = event.target instanceof Element ? event.target : null;
			cursor.classList.toggle(
				'is-text',
				Boolean(
					target?.closest(
						'input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable]'
					)
				)
			);
			cursor.classList.toggle(
				'is-link',
				Boolean( target?.closest( 'a, button, [role=button], label, summary' ) )
			);
			if ( ! frame ) {
				frame = window.requestAnimationFrame( tick );
			}
		},
		{ passive: true }
	);
	document.addEventListener( 'pointerleave', () => cursor.classList.remove( 'is-on' ) );
	window.addEventListener( 'blur', () => cursor.classList.remove( 'is-on' ) );
}
