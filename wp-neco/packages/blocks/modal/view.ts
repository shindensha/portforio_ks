/**
 * Modal: the label becomes a button, the content moves into a native <dialog> (focus trap,
 * Escape, return focus handled by the browser). Clicking the backdrop closes it when allowed.
 */
document
	.querySelectorAll< HTMLElement >( '.wp-block-neco-modal' )
	.forEach( ( block, i ) => {
		const label = block.querySelector< HTMLElement >(
			':scope > .neco-modal__open'
		);
		const content = block.querySelector< HTMLElement >(
			':scope > .neco-modal__dialog'
		);
		if (
			! label ||
			! content ||
			typeof HTMLDialogElement === 'undefined'
		) {
			return;
		}
		const dialog = document.createElement( 'dialog' );
		dialog.className = 'neco-modal__dialog';
		const title =
			content.querySelector< HTMLElement >( '.neco-modal__title' );
		if ( title ) {
			title.id = `neco-modal-title-${ i }`;
			dialog.setAttribute( 'aria-labelledby', title.id );
		} else {
			dialog.setAttribute( 'aria-label', label.textContent || '' );
		}
		while ( content.firstChild ) {
			dialog.appendChild( content.firstChild );
		}
		const close = document.createElement( 'button' );
		close.type = 'button';
		close.className = 'neco-modal__close';
		close.setAttribute( 'aria-label', '閉じる' );
		close.textContent = '×';
		close.addEventListener( 'click', () => dialog.close() );
		dialog.prepend( close );
		content.replaceWith( dialog );

		const button = document.createElement( 'button' );
		button.type = 'button';
		button.className = label.className;
		button.innerHTML = label.innerHTML;
		button.setAttribute( 'aria-haspopup', 'dialog' );
		button.addEventListener( 'click', () => dialog.showModal() );
		label.replaceWith( button );

		if ( block.dataset.necoBackdrop ) {
			dialog.addEventListener( 'click', ( event ) => {
				const rect = dialog.getBoundingClientRect();
				const inside =
					event.clientX >= rect.left &&
					event.clientX <= rect.right &&
					event.clientY >= rect.top &&
					event.clientY <= rect.bottom;
				if ( event.target === dialog && ! inside ) {
					dialog.close();
				}
			} );
		}
		block.classList.add( 'is-neco-ready' );
	} );

export {};
