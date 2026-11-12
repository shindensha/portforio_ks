/**
 * Flip / expand cards: a button on each face toggles the card. The face that is not shown is
 * made inert so keyboard and screen reader users only meet the visible one.
 */
document
	.querySelectorAll< HTMLElement >( '.wp-block-neco-flip-card' )
	.forEach( ( card ) => {
		const front = card.querySelector< HTMLElement >(
			'.neco-flip-card__front'
		);
		const back = card.querySelector< HTMLElement >(
			'.neco-flip-card__back'
		);
		if ( ! front || ! back ) {
			return;
		}
		const expand = card.classList.contains( 'is-mode-expand' );
		const label = card.dataset.necoToggleLabel || '詳しく見る';
		const make = ( text: string ) => {
			const button = document.createElement( 'button' );
			button.type = 'button';
			button.className = 'neco-flip-card__toggle';
			button.textContent = text;
			return button;
		};
		const open = make( label );
		const close = expand ? null : make( '表に戻る' );
		const set = ( flipped: boolean ) => {
			card.classList.toggle( 'is-flipped', flipped );
			if ( expand ) {
				open.setAttribute(
					'aria-expanded',
					flipped ? 'true' : 'false'
				);
			} else {
				front.toggleAttribute( 'inert', flipped );
				back.toggleAttribute( 'inert', ! flipped );
				( flipped ? close : open )?.focus( { preventScroll: true } );
			}
		};
		if ( expand ) {
			back.id =
				back.id ||
				`neco-flip-${ Math.random().toString( 36 ).slice( 2, 8 ) }`;
			open.setAttribute( 'aria-controls', back.id );
			open.addEventListener( 'click', () =>
				set( ! card.classList.contains( 'is-flipped' ) )
			);
			front.appendChild( open );
		} else {
			open.addEventListener( 'click', () => set( true ) );
			close?.addEventListener( 'click', () => set( false ) );
			front.appendChild( open );
			if ( close ) {
				back.appendChild( close );
			}
			// Hover cards turn on hover; the buttons still work for touch and keyboard users.
			back.setAttribute( 'inert', '' );
			if ( card.classList.contains( 'is-trigger-hover' ) ) {
				card.addEventListener( 'pointerenter', ( event ) => {
					if ( event.pointerType === 'mouse' ) {
						front.setAttribute( 'inert', '' );
						back.removeAttribute( 'inert' );
					}
				} );
				card.addEventListener( 'pointerleave', ( event ) => {
					if (
						event.pointerType === 'mouse' &&
						! card.classList.contains( 'is-flipped' )
					) {
						front.removeAttribute( 'inert' );
						back.setAttribute( 'inert', '' );
					}
				} );
			}
		}
		card.classList.add( 'is-neco-ready' );
		if ( expand ) {
			set( false );
		}
	} );

export {};
