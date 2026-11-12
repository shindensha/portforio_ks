/**
 * Before / after: a transparent range input over the images moves the boundary.
 */
document
	.querySelectorAll< HTMLElement >( '.wp-block-neco-before-after' )
	.forEach( ( block ) => {
		if ( ! block.querySelector( '.neco-ba__after img' ) ) {
			return;
		}
		const vertical = block.classList.contains( 'is-vertical' );
		const range = document.createElement( 'input' );
		range.type = 'range';
		range.min = '0';
		range.max = '100';
		range.step = '1';
		range.value = block.dataset.necoBa || '50';
		range.className = 'neco-ba__range';
		range.setAttribute( 'aria-label', '比較の境目の位置' );
		if ( vertical ) {
			range.setAttribute( 'aria-orientation', 'vertical' );
		}
		const handle = document.createElement( 'span' );
		handle.className = 'neco-ba__handle';
		handle.setAttribute( 'aria-hidden', 'true' );
		const update = () => {
			block.style.setProperty( '--neco-ba-pos', `${ range.value }%` );
			range.setAttribute( 'aria-valuetext', `${ range.value }%` );
		};
		range.addEventListener( 'input', update );
		block.append( range, handle );
		block.classList.add( 'is-neco-ready' );
		update();
	} );

export {};
