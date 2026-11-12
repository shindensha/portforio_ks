/**
 * Before / after (Interactivity API): a transparent range input over the images moves the
 * boundary. The input is added at render time and hidden until the store is ready.
 */
import { getContext, store } from '@wordpress/interactivity';

interface Context {
	pos: number;
	posCss: string;
	valueText: string;
	ready: boolean;
}

store( 'neco/before-after', {
	actions: {
		move( event: Event ) {
			const context = getContext< Context >();
			const value = Number( ( event.target as HTMLInputElement ).value );
			context.pos = Number.isFinite( value ) ? value : context.pos;
			context.posCss = `${ context.pos }%`;
			context.valueText = `${ context.pos }%`;
		},
	},
	callbacks: {
		init() {
			getContext< Context >().ready = true;
		},
	},
} );
