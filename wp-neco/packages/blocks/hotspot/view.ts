/**
 * Hotspots (Interactivity API): each marker has a button that toggles its explanation. One
 * explanation is open at a time; Escape closes it and returns focus to its marker. Without
 * JavaScript every explanation stays visible.
 */
import { getContext, getElement, store } from '@wordpress/interactivity';

interface Context {
	open: number;
	ready: boolean;
	i?: number;
}

store( 'neco/hotspot', {
	state: {
		get isOpen(): boolean {
			const context = getContext< Context >();
			return context.open === context.i;
		},
		get isClosed(): boolean {
			const context = getContext< Context >();
			return context.ready && context.open !== context.i;
		},
	},
	actions: {
		toggle() {
			const context = getContext< Context >();
			context.open =
				context.open === context.i ? -1 : ( context.i as number );
		},
		keydown( event: KeyboardEvent ) {
			const context = getContext< Context >();
			if ( event.key !== 'Escape' || context.open < 0 ) {
				return;
			}
			const { ref } = getElement();
			const button = ref?.querySelector< HTMLButtonElement >(
				'.neco-hotspot__button[aria-expanded="true"]'
			);
			context.open = -1;
			button?.focus();
		},
	},
	callbacks: {
		init() {
			getContext< Context >().ready = true;
		},
	},
} );
