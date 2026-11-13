/**
 * WP-NECO シミュレーター: recomputes the results from the inputs (formulas are parsed by
 * ../shared/expr.ts, never evaluated as code). The saved page shows the results for the
 * initial values, so it is meaningful without JavaScript too.
 */
import { getContext, getElement, store } from '@wordpress/interactivity';
import { evaluate, formatNumber } from '../shared/expr';

interface Context {
	values: Record< string, number >;
	key?: string;
	formula?: string;
	decimals?: number;
	prefix?: string;
	suffix?: string;
}

const { state } = store( 'neco/calculator', {
	state: {
		get result(): string {
			const c = getContext< Context >();
			const value = evaluate( c.formula || '0', c.values );
			return value === null
				? '—'
				: `${ c.prefix || '' }${ formatNumber(
						value,
						c.decimals || 0
				  ) }${ c.suffix || '' }`;
		},
		get inputValue(): string {
			const c = getContext< Context >();
			return formatNumber( c.values[ c.key || '' ] ?? 0 );
		},
	},
	callbacks: {
		renderResult() {
			const element = getElement().ref;
			if ( element ) {
				element.textContent = state.result;
			}
		},
		renderInput() {
			const element = getElement().ref;
			if ( element ) {
				element.textContent = state.inputValue;
			}
		},
	},
	actions: {
		change( event: Event ) {
			const c = getContext< Context >();
			const target = event.target as HTMLInputElement | HTMLSelectElement;
			const value = Number( target.value );
			c.values = {
				...c.values,
				[ c.key || target.name ]: Number.isFinite( value ) ? value : 0,
			};
		},
		submit( event: Event ) {
			event.preventDefault();
		},
	},
} );
