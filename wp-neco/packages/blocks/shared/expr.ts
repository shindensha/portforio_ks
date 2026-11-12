/**
 * Safe formula evaluation for the simulator (neco/calculator). No eval: a small recursive
 * descent parser for numbers, variables, + − × ÷ % ^, comparisons, parentheses and the
 * functions min, max, round, floor, ceil, abs, sqrt, pow and if(condition, then, else).
 * round(x, n) rounds to n decimals.
 */

type Node = ( vars: Record< string, number > ) => number;

const FUNCS: Record< string, ( ...args: number[] ) => number > = {
	min: Math.min,
	max: Math.max,
	floor: Math.floor,
	ceil: Math.ceil,
	abs: Math.abs,
	sqrt: Math.sqrt,
	pow: Math.pow,
	round: ( x: number, n = 0 ) => {
		const k = Math.pow(
			10,
			Math.max( 0, Math.min( 10, Math.floor( n ) ) )
		);
		return Math.round( x * k ) / k;
	},
	if: ( c: number, a: number, b: number ) => ( c ? a : b ),
};

export class FormulaError extends Error {}

/**
 * Compile a formula into a function of the variables.
 *
 * @param source Formula, e.g. "round(price * qty * 1.1)".
 */
export function compile( source: string ): Node {
	const tokens = source.match(
		/\s*(\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|>=|<=|==|!=|[-+*/%^(),<>])/gy
	);
	const joined = ( tokens || [] ).join( '' ).replace( /\s+/g, '' );
	if ( ! tokens || joined !== source.replace( /\s+/g, '' ) ) {
		throw new FormulaError( '式に使えない文字があります。' );
	}
	const list = tokens.map( ( t ) => t.trim() );
	let pos = 0;
	const peek = () => list[ pos ];
	const take = ( expected?: string ) => {
		const token = list[ pos++ ];
		if ( expected && token !== expected ) {
			throw new FormulaError( `「${ expected }」が必要です。` );
		}
		return token;
	};

	const primary = (): Node => {
		const token = take();
		if ( token === undefined ) {
			throw new FormulaError( '式が途中で終わっています。' );
		}
		if ( token === '(' ) {
			const inner = comparison();
			take( ')' );
			return inner;
		}
		if ( token === '-' ) {
			const inner = power();
			return ( v ) => -inner( v );
		}
		if ( token === '+' ) {
			return power();
		}
		if ( /^\d/.test( token ) ) {
			const n = Number( token );
			return () => n;
		}
		if ( /^[A-Za-z_]/.test( token ) ) {
			if ( peek() === '(' ) {
				const fn = FUNCS[ token.toLowerCase() ];
				if ( ! fn ) {
					throw new FormulaError(
						`関数「${ token }」は使えません。`
					);
				}
				take( '(' );
				const args: Node[] = [];
				if ( peek() !== ')' ) {
					args.push( comparison() );
					while ( peek() === ',' ) {
						take( ',' );
						args.push( comparison() );
					}
				}
				take( ')' );
				return ( v ) => fn( ...args.map( ( a ) => a( v ) ) );
			}
			return ( v ) => {
				const value = v[ token ];
				if ( typeof value !== 'number' || Number.isNaN( value ) ) {
					throw new FormulaError(
						`「${ token }」という入力はありません。`
					);
				}
				return value;
			};
		}
		throw new FormulaError( `「${ token }」の位置が正しくありません。` );
	};
	const power = (): Node => {
		const base = primary();
		if ( peek() === '^' ) {
			take();
			const exp = power();
			return ( v ) => Math.pow( base( v ), exp( v ) );
		}
		return base;
	};
	const term = (): Node => {
		let left = power();
		while ( [ '*', '/', '%' ].includes( peek() ) ) {
			const op = take();
			const right = power();
			const l = left;
			switch ( op ) {
				case '*':
					left = ( v ) => l( v ) * right( v );
					break;
				case '/':
					left = ( v ) => l( v ) / right( v );
					break;
				default:
					left = ( v ) => l( v ) % right( v );
			}
		}
		return left;
	};
	const sum = (): Node => {
		let left = term();
		while ( peek() === '+' || peek() === '-' ) {
			const op = take();
			const right = term();
			const l = left;
			left =
				op === '+'
					? ( v ) => l( v ) + right( v )
					: ( v ) => l( v ) - right( v );
		}
		return left;
	};
	const comparison = (): Node => {
		const left = sum();
		const op = peek();
		if ( [ '>', '<', '>=', '<=', '==', '!=' ].includes( op ) ) {
			take();
			const right = sum();
			return ( v ) => {
				const a = left( v );
				const b = right( v );
				switch ( op ) {
					case '>':
						return a > b ? 1 : 0;
					case '<':
						return a < b ? 1 : 0;
					case '>=':
						return a >= b ? 1 : 0;
					case '<=':
						return a <= b ? 1 : 0;
					case '==':
						return a === b ? 1 : 0;
					default:
						return a !== b ? 1 : 0;
				}
			};
		}
		return left;
	};

	const root = comparison();
	if ( pos < list.length ) {
		throw new FormulaError(
			`「${ list[ pos ] }」の位置が正しくありません。`
		);
	}
	return root;
}

/**
 * Evaluate a formula; null when it cannot be computed.
 *
 * @param source Formula.
 * @param vars   Variables.
 */
export function evaluate(
	source: string,
	vars: Record< string, number >
): number | null {
	try {
		const value = compile( source )( vars );
		return Number.isFinite( value ) ? value : null;
	} catch {
		return null;
	}
}

/**
 * Format a number with grouping and a fixed number of decimals (Japanese locale).
 *
 * @param value    Number.
 * @param decimals Decimals.
 */
export function formatNumber( value: number, decimals = 0 ): string {
	return value.toLocaleString( 'ja-JP', {
		minimumFractionDigits: decimals,
		maximumFractionDigits: decimals,
	} );
}
