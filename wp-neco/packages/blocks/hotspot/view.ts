/**
 * Hotspots: each marker becomes a button that toggles its explanation. One explanation is open
 * at a time; Escape closes it and returns focus to its marker.
 */
document
	.querySelectorAll< HTMLElement >( '.wp-block-neco-hotspot' )
	.forEach( ( block, blockIndex ) => {
		const spots = Array.from(
			block.querySelectorAll< HTMLElement >( '.neco-hotspot__spot' )
		);
		if ( ! spots.length ) {
			return;
		}
		const buttons: HTMLButtonElement[] = [];
		spots.forEach( ( spot, i ) => {
			const content = spot.querySelector< HTMLElement >(
				'.neco-hotspot__content'
			);
			const marker = spot.querySelector< HTMLElement >(
				'.neco-hotspot__marker'
			);
			if ( ! content ) {
				return;
			}
			const id = `neco-hotspot-${ blockIndex }-${ i }`;
			content.id = id;
			content.hidden = true;
			const button = document.createElement( 'button' );
			button.type = 'button';
			button.className = 'neco-hotspot__button';
			button.textContent = marker?.dataset.label || '';
			button.setAttribute( 'aria-expanded', 'false' );
			button.setAttribute( 'aria-controls', id );
			const title =
				content.querySelector( '.neco-hotspot__title' )?.textContent ||
				'';
			button.setAttribute( 'aria-label', `${ i + 1 }. ${ title }` );
			button.addEventListener( 'click', () => {
				const open = button.getAttribute( 'aria-expanded' ) === 'true';
				buttons.forEach( ( other ) => {
					other.setAttribute( 'aria-expanded', 'false' );
					const panel = document.getElementById(
						other.getAttribute( 'aria-controls' ) || ''
					);
					if ( panel ) {
						panel.hidden = true;
					}
				} );
				button.setAttribute( 'aria-expanded', open ? 'false' : 'true' );
				content.hidden = open;
			} );
			marker?.replaceWith( button );
			buttons.push( button );
		} );
		block.addEventListener( 'keydown', ( event ) => {
			if ( event.key !== 'Escape' ) {
				return;
			}
			const open = buttons.find(
				( button ) => button.getAttribute( 'aria-expanded' ) === 'true'
			);
			if ( open ) {
				open.click();
				open.focus();
			}
		} );
		block.classList.add( 'is-neco-ready' );
	} );

export {};
