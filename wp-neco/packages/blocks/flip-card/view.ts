/**
 * Flip / expand cards (Interactivity API): a button on each face toggles the card. The face
 * that is not shown is inert so keyboard and screen reader users only meet the visible one.
 * Hover cards turn on mouse hover; the buttons still work for touch and keyboard users.
 */
import { getContext, getElement, store } from '@wordpress/interactivity';

interface Context {
	flipped: boolean;
	hover: boolean;
	expand: boolean;
	ready: boolean;
}

function card(): HTMLElement | null {
	return (
		getElement().ref?.closest< HTMLElement >(
			'.wp-block-neco-flip-card'
		) || null
	);
}

/**
 * Move focus to the toggle of the face that is shown after the change.
 *
 * @param root    Card.
 * @param flipped Whether the back is shown.
 */
function focusFace( root: HTMLElement | null, flipped: boolean ): void {
	window.requestAnimationFrame(
		() =>
			root
				?.querySelector< HTMLElement >(
					`${
						flipped
							? '.neco-flip-card__back'
							: '.neco-flip-card__front'
					} .neco-flip-card__toggle`
				)
				?.focus( { preventScroll: true } )
	);
}

store( 'neco/flip-card', {
	state: {
		get frontInert(): boolean {
			const c = getContext< Context >();
			return c.ready && ! c.expand && ( c.flipped || c.hover );
		},
		get backInert(): boolean {
			const c = getContext< Context >();
			return c.ready && ! c.expand && ! c.flipped && ! c.hover;
		},
	},
	actions: {
		open() {
			const c = getContext< Context >();
			if ( c.expand ) {
				c.flipped = ! c.flipped;
				return;
			}
			c.flipped = true;
			focusFace( card(), true );
		},
		close() {
			const c = getContext< Context >();
			c.flipped = false;
			focusFace( card(), false );
		},
		hoverOn( event: PointerEvent ) {
			const c = getContext< Context >();
			if (
				event.pointerType === 'mouse' &&
				card()?.classList.contains( 'is-trigger-hover' )
			) {
				c.hover = true;
			}
		},
		hoverOff( event: PointerEvent ) {
			if ( event.pointerType === 'mouse' ) {
				getContext< Context >().hover = false;
			}
		},
	},
	callbacks: {
		init() {
			getContext< Context >().ready = true;
		},
	},
} );
