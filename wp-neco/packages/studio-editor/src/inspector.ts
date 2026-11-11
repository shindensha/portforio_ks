/**
 * Simple CSS inspector (design §7.1.3, CSS-01/02 — M1 scope).
 *
 * For one element and property: the computed value, every same-origin rule that sets it,
 * which one wins and why, in plain Japanese. Cross-origin sheets and rules that cannot be
 * evaluated (container queries, nested rules) are reported as "確認できない" instead of
 * guessing (§4.1 要検証: never claim an origin that cannot be proven).
 */

export interface Candidate {
	selector: string;
	value: string;
	important: boolean;
	specificity: [ number, number, number ];
	inline: boolean;
	layer: string | null;
	layerOrder: number[];
	order: number;
	source: string;
	sourceKind: SourceKind;
}

export type SourceKind =
	| 'inline'
	| 'block-supports'
	| 'global-styles'
	| 'theme'
	| 'neco'
	| 'core'
	| 'plugin'
	| 'unknown';

export interface Analysis {
	property: string;
	computed: string;
	winner: Candidate | null;
	candidates: Candidate[];
	inheritedFrom: string | null;
	unreadable: number;
	reason: string;
}

export const SOURCE_LABELS: Record< SourceKind, string > = {
	inline: 'このブロックの設定',
	'block-supports': 'ブロックの設定（余白・色など）',
	'global-styles': 'サイト全体のスタイル（テーマ／グローバルスタイル）',
	theme: 'WP-NECO テーマ',
	neco: 'WP-NECO の機能',
	core: 'WordPress 標準のブロック CSS',
	plugin: 'ほかのプラグイン',
	unknown: '出所不明の CSS',
};

/* ------------------------------------------------------------------ Specificity */

/**
 * Splits a selector list on top-level commas.
 * @param list
 */
function splitSelectors( list: string ): string[] {
	const out: string[] = [];
	let depth = 0;
	let current = '';
	for ( const ch of list ) {
		if ( ch === '(' ) {
			depth++;
		} else if ( ch === ')' ) {
			depth--;
		}
		if ( ch === ',' && depth === 0 ) {
			out.push( current.trim() );
			current = '';
		} else {
			current += ch;
		}
	}
	if ( current.trim() ) {
		out.push( current.trim() );
	}
	return out;
}

/**
 * Selectors Level 4 specificity (:where() = 0, :is()/:not()/:has() = most specific argument).
 * @param selector
 */
export function specificity( selector: string ): [ number, number, number ] {
	let a = 0;
	let b = 0;
	let c = 0;
	let s = selector;

	// Functional pseudo-classes with selector arguments.
	s = s.replace( /:where\((?:[^()]|\([^()]*\))*\)/g, '' );
	s = s.replace(
		/:(is|not|has|matches)\(((?:[^()]|\([^()]*\))*)\)/g,
		( _m, _name, inner: string ) => {
			const best = splitSelectors( inner )
				.map( specificity )
				.sort(
					( x, y ) =>
						y[ 0 ] - x[ 0 ] || y[ 1 ] - x[ 1 ] || y[ 2 ] - x[ 2 ]
				)[ 0 ] ?? [ 0, 0, 0 ];
			a += best[ 0 ];
			b += best[ 1 ];
			c += best[ 2 ];
			return '';
		}
	);
	s = s.replace( /:nth-[a-z-]+\([^)]*\)/g, () => {
		b++;
		return '';
	} );
	s = s.replace( /\[[^\]]*\]/g, () => {
		b++;
		return '';
	} );
	s = s.replace( /#[\w-]+/g, () => {
		a++;
		return '';
	} );
	s = s.replace( /\.[\w-]+/g, () => {
		b++;
		return '';
	} );
	s = s.replace( /::[\w-]+(\([^)]*\))?/g, () => {
		c++;
		return '';
	} );
	s = s.replace( /:[\w-]+(\([^)]*\))?/g, () => {
		b++;
		return '';
	} );
	s.split( /[\s>+~]+/ ).forEach( ( part ) => {
		if ( part && part !== '*' && /^[a-zA-Z]/.test( part ) ) {
			c++;
		}
	} );
	return [ a, b, c ];
}

function compareSpecificity(
	x: [ number, number, number ],
	y: [ number, number, number ]
): number {
	return x[ 0 ] - y[ 0 ] || x[ 1 ] - y[ 1 ] || x[ 2 ] - y[ 2 ];
}

/* ------------------------------------------------------------------ Sources */

function sourceOf( sheet: CSSStyleSheet ): { label: string; kind: SourceKind } {
	const owner = sheet.ownerNode as HTMLElement | null;
	const id = owner?.id || '';
	const href = sheet.href || '';
	if ( id === 'core-block-supports-inline-css' ) {
		return { label: id, kind: 'block-supports' };
	}
	if (
		id.startsWith( 'global-styles' ) ||
		id === 'wp-block-library-theme-inline-css'
	) {
		return { label: id, kind: 'global-styles' };
	}
	if (
		id.startsWith( 'neco-theme' ) ||
		href.includes( '/themes/wp-neco/' )
	) {
		return {
			label: href.split( '/' ).pop()?.split( '?' )[ 0 ] || id,
			kind: 'theme',
		};
	}
	if ( id.startsWith( 'neco-' ) || href.includes( '/wp-neco-core/' ) ) {
		return {
			label: href.split( '/' ).pop()?.split( '?' )[ 0 ] || id,
			kind: 'neco',
		};
	}
	if (
		href.includes( '/wp-includes/' ) ||
		id.startsWith( 'wp-block-' ) ||
		id.startsWith( 'wp-' )
	) {
		return {
			label: href.split( '/' ).pop()?.split( '?' )[ 0 ] || id,
			kind: 'core',
		};
	}
	if ( href.includes( '/plugins/' ) ) {
		return {
			label: href.split( '/plugins/' )[ 1 ]?.split( '/' )[ 0 ] || href,
			kind: 'plugin',
		};
	}
	return { label: id || href || 'style', kind: 'unknown' };
}

/* ------------------------------------------------------------------ Collection */

/**
 * Logical properties that set the same value as a physical one in horizontal, left-to-right
 * text (WordPress core writes margin-block-start for block spacing, for example).
 */
const ALIASES: Record< string, string[] > = {
	'margin-top': [ 'margin-block-start' ],
	'margin-bottom': [ 'margin-block-end' ],
	'margin-left': [ 'margin-inline-start' ],
	'margin-right': [ 'margin-inline-end' ],
	'padding-top': [ 'padding-block-start' ],
	'padding-bottom': [ 'padding-block-end' ],
	'padding-left': [ 'padding-inline-start' ],
	'padding-right': [ 'padding-inline-end' ],
	width: [ 'inline-size' ],
	'max-width': [ 'max-inline-size' ],
	gap: [ 'row-gap' ],
};

function namesFor( el: Element, property: string ): string[] {
	const style = el.ownerDocument.defaultView?.getComputedStyle( el );
	const horizontal =
		! style ||
		( style.writingMode === 'horizontal-tb' && style.direction !== 'rtl' );
	return horizontal
		? [ property, ...( ALIASES[ property ] ?? [] ) ]
		: [ property ];
}

/**
 * Pick the last applicable declaration, respecting !important and shorthand order.
 * @param style
 * @param names
 */
function declaration( style: CSSStyleDeclaration, names: string[] ) {
	let best: { value: string; important: boolean; order: number } | null =
		null;
	for ( const name of names ) {
		const value = style.getPropertyValue( name );
		if ( ! value ) {
			continue;
		}
		const important = style.getPropertyPriority( name ) === 'important';
		let order = -1;
		Array.from( style ).forEach( ( declared, i ) => {
			if ( declared === name || name.startsWith( `${ declared }-` ) ) {
				order = i;
			}
		} );
		if (
			! best ||
			( important && ! best.important ) ||
			( important === best.important && order > best.order )
		) {
			best = { value: value.trim(), important, order };
		}
	}
	return best;
}

interface Layers {
	orders: Map< string, number[] >;
	names: WeakMap< CSSRule, string >;
}

/**
 * Layer statements establish order before their blocks; order is shared by all sheets.
 * @param doc
 */
function layersFor( doc: Document ): Layers {
	const layers: Layers = { orders: new Map(), names: new WeakMap() };
	const counts = new Map< string, number >();
	let anonymous = 0;
	const register = ( name: string ): void => {
		let parent = '';
		for ( const part of name.split( '.' ) ) {
			const path = parent ? `${ parent }.${ part }` : part;
			if ( ! layers.orders.has( path ) ) {
				const index = counts.get( parent ) ?? 0;
				counts.set( parent, index + 1 );
				layers.orders.set( path, [
					...( layers.orders.get( parent ) ?? [] ),
					index,
				] );
			}
			parent = path;
		}
	};
	const visit = ( rules: CSSRuleList, parent = '' ): void => {
		for ( const rule of Array.from( rules ) ) {
			const type = rule.constructor.name;
			if ( type === 'CSSLayerStatementRule' ) {
				for ( const name of Array.from(
					( rule as any ).nameList
				) as string[] ) {
					register( parent ? `${ parent }.${ name }` : name );
				}
			} else if ( type === 'CSSLayerBlockRule' ) {
				const name =
					( rule as any ).name || `__anonymous_${ anonymous++ }`;
				const path = parent ? `${ parent }.${ name }` : name;
				register( path );
				layers.names.set( rule, path );
				visit( ( rule as any ).cssRules, path );
			} else if (
				type === 'CSSMediaRule' ||
				type === 'CSSSupportsRule'
			) {
				visit( ( rule as CSSGroupingRule ).cssRules, parent );
			}
		}
	};
	for ( const sheet of Array.from( doc.styleSheets ) ) {
		if ( sheet.disabled ) {
			continue;
		}
		try {
			visit( sheet.cssRules );
		} catch {
			// The collector reports unreadable sheets without claiming a winner.
		}
	}
	return layers;
}

function collect(
	el: Element,
	property: string,
	rules: CSSRuleList,
	sheet: CSSStyleSheet,
	layer: string | null,
	layers: Layers,
	win: Window,
	out: Candidate[],
	counter: { order: number; unreadable: number }
): void {
	for ( const rule of Array.from( rules ) ) {
		const type = rule.constructor.name;
		if ( type === 'CSSMediaRule' ) {
			const media = ( rule as CSSMediaRule ).media.mediaText;
			if ( ! media || win.matchMedia( media ).matches ) {
				collect(
					el,
					property,
					( rule as CSSMediaRule ).cssRules,
					sheet,
					layer,
					layers,
					win,
					out,
					counter
				);
			}
			continue;
		}
		if ( type === 'CSSSupportsRule' ) {
			if (
				( win as any ).CSS.supports(
					( rule as CSSSupportsRule ).conditionText
				)
			) {
				collect(
					el,
					property,
					( rule as CSSSupportsRule ).cssRules,
					sheet,
					layer,
					layers,
					win,
					out,
					counter
				);
			}
			continue;
		}
		if ( type === 'CSSLayerBlockRule' ) {
			collect(
				el,
				property,
				( rule as any ).cssRules,
				sheet,
				layers.names.get( rule ) ?? null,
				layers,
				win,
				out,
				counter
			);
			continue;
		}
		if ( type === 'CSSContainerRule' ) {
			counter.unreadable++;
			continue;
		}
		if ( type !== 'CSSStyleRule' ) {
			continue;
		}
		const styleRule = rule as CSSStyleRule;
		if ( styleRule.cssRules?.length ) {
			counter.unreadable++;
		}
		counter.order++;
		const picked = declaration( styleRule.style, namesFor( el, property ) );
		if ( ! picked ) {
			continue;
		}
		let best: [ number, number, number ] | null = null;
		let bestSelector = '';
		for ( const selector of splitSelectors( styleRule.selectorText ) ) {
			try {
				if ( el.matches( selector ) ) {
					const spec = specificity( selector );
					if ( ! best || compareSpecificity( spec, best ) > 0 ) {
						best = spec;
						bestSelector = selector;
					}
				}
			} catch {
				// Selector the browser cannot evaluate with matches() (e.g. pseudo-elements).
			}
		}
		if ( ! best ) {
			continue;
		}
		const source = sourceOf( sheet );
		out.push( {
			selector: bestSelector,
			value: picked.value,
			important: picked.important,
			specificity: best,
			inline: false,
			layer,
			layerOrder: layer ? layers.orders.get( layer ) ?? [] : [],
			order: counter.order,
			source: source.label,
			sourceKind: source.kind,
		} );
	}
}

/**
 * Cascade order: importance (layers reversed for !important), inline, layer, specificity, order.
 * @param x
 * @param y
 */
function wins( x: Candidate, y: Candidate ): boolean {
	if ( x.important !== y.important ) {
		return x.important;
	}
	if ( x.inline !== y.inline ) {
		return x.inline;
	}
	if ( ( x.layer === null ) !== ( y.layer === null ) ) {
		// Normal declarations: unlayered beats layered. !important: the opposite.
		return x.important ? x.layer !== null : x.layer === null;
	}
	if ( x.layer !== y.layer ) {
		for (
			let i = 0;
			i < Math.max( x.layerOrder.length, y.layerOrder.length );
			i++
		) {
			const a = x.layerOrder[ i ] ?? Infinity;
			const b = y.layerOrder[ i ] ?? Infinity;
			if ( a !== b ) {
				return x.important ? a < b : a > b;
			}
		}
	}
	const spec = compareSpecificity( x.specificity, y.specificity );
	if ( spec !== 0 ) {
		return spec > 0;
	}
	return x.order > y.order;
}

function reasonFor(
	winner: Candidate,
	runnerUp: Candidate | undefined
): string {
	const where = SOURCE_LABELS[ winner.sourceKind ];
	if ( ! runnerUp ) {
		return `「${ where }」で ${ winner.value } が指定されています。`;
	}
	let why: string;
	if ( winner.important !== runnerUp.important ) {
		why = '!important が付いているため';
	} else if ( winner.inline !== runnerUp.inline ) {
		why = 'ブロックに直接付いた指定（インライン）のため';
	} else if ( ( winner.layer === null ) !== ( runnerUp.layer === null ) ) {
		why = winner.important
			? '!important ではレイヤー内の指定が優先されるため'
			: 'カスケードレイヤーの外にある指定のため';
	} else if ( winner.layer !== runnerUp.layer ) {
		why = winner.important
			? '!important では先に宣言されたレイヤーが優先されるため'
			: '後に宣言されたレイヤーが優先されるため';
	} else if (
		compareSpecificity( winner.specificity, runnerUp.specificity ) !== 0
	) {
		why = `セレクター「${
			winner.selector
		}」の詳細度（${ winner.specificity.join( ',' ) }）が「${
			runnerUp.selector
		}」（${ runnerUp.specificity.join( ',' ) }）より高いため`;
	} else {
		why = '詳細度が同じで、後から読み込まれているため';
	}
	return `「${ where }」の ${ winner.value } が使われています。${ why }、「${
		SOURCE_LABELS[ runnerUp.sourceKind ]
	}」の ${ runnerUp.value } より優先されます。`;
}

const INHERITED = new Set( [
	'color',
	'font-size',
	'font-family',
	'font-weight',
	'line-height',
	'letter-spacing',
	'text-align',
] );

export function analyze( el: Element, property: string ): Analysis {
	const doc = el.ownerDocument;
	const win = doc.defaultView as Window;
	const candidates: Candidate[] = [];
	const counter = { order: 0, unreadable: 0 };
	const layers = layersFor( doc );

	for ( const sheet of Array.from( doc.styleSheets ) ) {
		if ( sheet.disabled ) {
			continue;
		}
		let rules: CSSRuleList;
		try {
			rules = sheet.cssRules;
		} catch {
			counter.unreadable++;
			continue;
		}
		if (
			sheet.media?.mediaText &&
			! win.matchMedia( sheet.media.mediaText ).matches
		) {
			continue;
		}
		collect(
			el,
			property,
			rules,
			sheet as CSSStyleSheet,
			null,
			layers,
			win,
			candidates,
			counter
		);
	}

	const inline = ( el as HTMLElement ).style
		? declaration( ( el as HTMLElement ).style, namesFor( el, property ) )
		: null;
	if ( inline ) {
		candidates.push( {
			selector: 'style 属性',
			value: inline.value,
			important: inline.important,
			specificity: [ 1, 0, 0 ],
			inline: true,
			layer: null,
			layerOrder: [],
			order: Number.MAX_SAFE_INTEGER,
			source: 'style',
			sourceKind: 'inline',
		} );
	}

	const sorted = [ ...candidates ].sort( ( x, y ) =>
		wins( x, y ) ? -1 : 1
	);
	const winner = counter.unreadable ? null : sorted[ 0 ] ?? null;
	const computed = win
		.getComputedStyle( el )
		.getPropertyValue( property )
		.trim();

	let inheritedFrom: string | null = null;
	let reason: string;
	if ( counter.unreadable ) {
		reason =
			'読み取れない CSS があるため、適用元を確定できません。以下は読み取れる規則の候補です。';
	} else if ( winner ) {
		reason = reasonFor( winner, sorted[ 1 ] );
	} else if ( INHERITED.has( property ) && el.parentElement ) {
		let parent: Element | null = el.parentElement;
		while ( parent && ! inheritedFrom ) {
			const parentAnalysis = analyze( parent, property );
			if ( parentAnalysis.winner ) {
				inheritedFrom = parent.className
					? `.${ String( parent.className )
							.split( ' ' )
							.filter( Boolean )
							.slice( 0, 2 )
							.join( '.' ) }`
					: parent.tagName.toLowerCase();
			}
			parent = parent.parentElement;
		}
		reason = inheritedFrom
			? `このブロックには指定がなく、親要素（${ inheritedFrom }）の値を受け継いでいます。`
			: 'このブロックにも親要素にも指定がなく、ブラウザーの初期値です。';
	} else {
		reason = 'このブロックへの指定はありません（ブラウザーの初期値）。';
	}
	if ( counter.unreadable ) {
		reason += `（読み取れない CSS が ${ counter.unreadable } 件あり、そこからの指定は確認できません）`;
	}
	return {
		property,
		computed,
		winner,
		candidates: sorted,
		inheritedFrom,
		unreadable: counter.unreadable,
		reason,
	};
}
