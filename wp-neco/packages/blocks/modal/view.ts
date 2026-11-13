/**
 * Modal (Interactivity API): the label is a button and the content a native <dialog> (focus
 * trap, Escape and returning focus are handled by the browser). Clicking the backdrop closes
 * it when allowed. The markup is prepared at render time.
 */
import { getContext, getElement, store } from '@wordpress/interactivity';

interface Context {
	backdrop: boolean;
	ready: boolean;
}

function dialogOf( el: Element | null | undefined ): HTMLDialogElement | null {
	return (
		el
			?.closest( '.wp-block-neco-modal' )
			?.querySelector< HTMLDialogElement >(
				'dialog.neco-modal__dialog'
			) || null
	);
}

store( 'neco/modal', {
	actions: {
		open() {
			const dialog = dialogOf( getElement().ref );
			if (
				dialog &&
				typeof dialog.showModal === 'function' &&
				! dialog.open
			) {
				dialog.showModal();
			}
		},
		close() {
			dialogOf( getElement().ref )?.close();
		},
		backdrop( event: MouseEvent ) {
			const { backdrop } = getContext< Context >();
			const dialog = getElement().ref as HTMLDialogElement | null;
			if ( ! backdrop || ! dialog || event.target !== dialog ) {
				return;
			}
			const rect = dialog.getBoundingClientRect();
			const inside =
				event.clientX >= rect.left &&
				event.clientX <= rect.right &&
				event.clientY >= rect.top &&
				event.clientY <= rect.bottom;
			if ( ! inside ) {
				dialog.close();
			}
		},
		closed() {
			// Nothing to restore: the browser returns focus to the opening button.
		},
	},
	callbacks: {
		init() {
			getContext< Context >().ready = true;
		},
	},
} );
