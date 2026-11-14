/**
 * WP-NECO ステップ: one step at a time. Steps that are not current are hidden with the
 * `hidden` attribute (not just visually), and moving focuses the new step's title.
 */
import { getContext, getElement, store } from '@wordpress/interactivity';

interface Context {
	current: number;
	total: number;
	titles: Array< { index: number; title: string } >;
	ready: boolean;
	item?: { index: number; title: string };
}

function steps( root: HTMLElement | null ): HTMLElement[] {
	return root
		? Array.from(
				root.querySelectorAll< HTMLElement >(
					':scope > .neco-steps__list > .wp-block-neco-step'
				)
		  )
		: [];
}

function rootOf( el: Element | null | undefined ): HTMLElement | null {
	return el?.closest< HTMLElement >( '.wp-block-neco-steps' ) || null;
}

function show(
	root: HTMLElement | null,
	c: Context,
	index: number,
	focus = true
) {
	const list = steps( root );
	c.current = Math.max( 0, Math.min( list.length - 1, index ) );
	list.forEach( ( step, i ) => {
		step.hidden = i !== c.current;
	} );
	if ( focus ) {
		const title =
			list[ c.current ]?.querySelector< HTMLElement >(
				'.neco-step__title'
			);
		if ( title ) {
			title.tabIndex = -1;
			title.focus( { preventScroll: true } );
			root?.scrollIntoView( { block: 'nearest', behavior: 'smooth' } );
		}
	}
}

store( 'neco/steps', {
	state: {
		get atStart(): boolean {
			return getContext< Context >().current <= 0;
		},
		get atEnd(): boolean {
			const c = getContext< Context >();
			return c.current >= c.total - 1;
		},
		get status(): string {
			const c = getContext< Context >();
			return c.ready ? `${ c.current + 1 } / ${ c.total }` : '';
		},
		get isCurrentItem(): boolean {
			const c = getContext< Context >();
			return c.item?.index === c.current;
		},
		get isDoneItem(): boolean {
			const c = getContext< Context >();
			return ( c.item?.index ?? 0 ) < c.current;
		},
		get ariaCurrentItem(): string | undefined {
			const c = getContext< Context >();
			return c.item?.index === c.current ? 'step' : undefined;
		},
	},
	actions: {
		prev() {
			const c = getContext< Context >();
			show( rootOf( getElement().ref ), c, c.current - 1 );
		},
		next() {
			const c = getContext< Context >();
			show( rootOf( getElement().ref ), c, c.current + 1 );
		},
		goToItem() {
			const c = getContext< Context >();
			show( rootOf( getElement().ref ), c, c.item?.index ?? 0 );
		},
	},
	callbacks: {
		init() {
			const root = getElement().ref as HTMLElement;
			const list = steps( root );
			if ( list.length < 2 ) {
				return;
			}
			const c = getContext< Context >();
			c.total = list.length;
			// Hidden steps do not take part in CSS counters, so the shown step would always
			// read "1": each title carries its own number instead.
			list.forEach( ( step, index ) => {
				step
					.querySelector< HTMLElement >( '.neco-step__title' )
					?.setAttribute( 'data-neco-step', String( index + 1 ) );
			} );
			c.titles = list.map( ( step, index ) => ( {
				index,
				title:
					step
						.querySelector( '.neco-step__title' )
						?.textContent?.trim() || `${ index + 1 }`,
			} ) );
			show( root, c, 0, false );
			c.ready = true;
		},
	},
} );
