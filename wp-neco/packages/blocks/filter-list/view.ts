/**
 * WP-NECO 絞り込み一覧: filters the server-rendered list by term and keyword and sorts it with
 * CSS order — the list itself is never rebuilt, so links and images stay as rendered.
 */
import { getContext, store } from '@wordpress/interactivity';

interface Item {
	terms: string[];
	text: string;
}
interface Context {
	term: string;
	q: string;
	sort: string;
	ready: boolean;
	items: Item[];
	rank: number[];
	i?: number;
	slug?: string;
}

function matches( c: Context, item: Item | undefined ): boolean {
	if ( ! item ) {
		return false;
	}
	if ( c.term && ! item.terms.includes( c.term ) ) {
		return false;
	}
	const words = c.q.toLowerCase().split( /\s+/ ).filter( Boolean );
	return words.every( ( w ) => item.text.includes( w ) );
}

store( 'neco/filter-list', {
	state: {
		get isHidden(): boolean {
			const c = getContext< Context >();
			return c.ready && ! matches( c, c.items[ c.i ?? 0 ] );
		},
		get order(): string {
			const c = getContext< Context >();
			const i = c.i ?? 0;
			if ( c.sort === 'title' ) {
				return String( c.rank[ i ] ?? i );
			}
			return String( c.sort === 'old' ? c.items.length - i : i );
		},
		get isPressed(): string {
			const c = getContext< Context >();
			return c.term === ( c.slug ?? '' ) ? 'true' : 'false';
		},
		get count(): number {
			const c = getContext< Context >();
			return c.items.filter( ( item ) => matches( c, item ) ).length;
		},
		get countText(): string {
			const c = getContext< Context >();
			return c.ready
				? `${
						c.items.filter( ( item ) => matches( c, item ) ).length
				  } 件`
				: '';
		},
		get isEmpty(): boolean {
			const c = getContext< Context >();
			return c.ready && ! c.items.some( ( item ) => matches( c, item ) );
		},
	},
	actions: {
		setTerm() {
			const c = getContext< Context >();
			c.term = c.slug ?? '';
		},
		search( event: Event ) {
			getContext< Context >().q = (
				event.target as HTMLInputElement
			 ).value;
		},
		sort( event: Event ) {
			getContext< Context >().sort = (
				event.target as HTMLSelectElement
			 ).value;
		},
	},
	callbacks: {
		init() {
			getContext< Context >().ready = true;
		},
	},
} );
