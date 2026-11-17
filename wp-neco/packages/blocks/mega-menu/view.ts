/**
 * WP-NECO メガメニュー: one panel open at a time across the page. Hover opens (with a short
 * delay to close) only on devices that can hover; click / Enter toggles; Escape closes and
 * returns focus to the button; moving focus out of the menu closes it.
 */
import { getContext, getElement, store } from '@wordpress/interactivity';

interface Context {
	id: string;
	trigger: string;
	ready?: boolean;
}

const canHover = window.matchMedia( '(hover: hover) and (pointer: fine)' );
const timers = new Map< string, number >();
// When a hover menu was opened by the pointer: a click right after it keeps it open (the
// visitor meant "open"), a later click closes it.
const hoverOpened = new Map< string, number >();

const { state } = store( 'neco/mega-menu', {
	state: {
		current: '',
		get isOpen(): boolean {
			const c = getContext< Context >();
			return state.current === c.id;
		},
		get isClosed(): boolean {
			const c = getContext< Context >();
			return Boolean( c.ready ) && state.current !== c.id;
		},
	},
	actions: {
		toggle() {
			const c = getContext< Context >();
			window.clearTimeout( timers.get( c.id ) );
			if (
				state.current === c.id &&
				Date.now() - ( hoverOpened.get( c.id ) ?? 0 ) < 350
			) {
				return;
			}
			state.current = state.current === c.id ? '' : c.id;
		},
		hoverOn() {
			const c = getContext< Context >();
			if ( c.trigger !== 'hover' || ! canHover.matches ) {
				return;
			}
			window.clearTimeout( timers.get( c.id ) );
			if ( state.current !== c.id ) {
				hoverOpened.set( c.id, Date.now() );
			}
			state.current = c.id;
		},
		hoverOff() {
			const c = getContext< Context >();
			if ( c.trigger !== 'hover' || ! canHover.matches ) {
				return;
			}
			const id = c.id;
			timers.set(
				id,
				window.setTimeout( () => {
					if ( state.current === id ) {
						state.current = '';
					}
				}, 180 )
			);
		},
		focusOut( event: FocusEvent ) {
			const c = getContext< Context >();
			const { ref } = getElement();
			if (
				state.current === c.id &&
				! ref?.contains( event.relatedTarget as Node )
			) {
				state.current = '';
			}
		},
		keydown( event: KeyboardEvent ) {
			const c = getContext< Context >();
			if ( event.key === 'Escape' && state.current === c.id ) {
				state.current = '';
				getElement()
					.ref?.querySelector< HTMLElement >( '.neco-mega__toggle' )
					?.focus();
			}
		},
	},
	callbacks: {
		init() {
			getContext< Context >().ready = true;
			// The no-script fallback (open on hover / focus) is switched off for the page.
			document.documentElement.classList.add( 'neco-mega-js' );
		},
	},
} );

// Clicking outside any open menu closes it.
document.addEventListener( 'click', ( event ) => {
	if (
		state.current &&
		! ( event.target as Element ).closest?.( '.wp-block-neco-mega-menu' )
	) {
		state.current = '';
	}
} );
