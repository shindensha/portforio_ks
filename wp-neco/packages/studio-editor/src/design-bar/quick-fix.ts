/**
 * "一言で直す" — dictionary (design S4 / E6, decision 2026-11-12: works without AI).
 *
 * A short Japanese instruction ("もう少し大きく、余白を詰めて、ふわっと出して") is split into
 * phrases; each phrase that matches a rule becomes a proposed change of the block's own
 * attributes (the same ones the sidebar and the design bar write). Nothing is applied here:
 * the user sees the list and applies it (one undo step). Phrases no rule understands are
 * returned, so the screen can offer to ask the AI (Assist) instead.
 */
import { getBlockSupport, getBlockType } from '@wordpress/blocks';
import { put } from '../drag/model';

export interface Proposal {
	label: string;
	changes: Record< string, unknown >;
	/** Attributes against which this proposal was computed. */
	before?: Record< string, any >;
}

export interface Tokens {
	fontSizes: Array< { slug: string; name?: string } >;
	spacing: Array< { slug: string; name?: string } >;
	palette: Array< { slug: string; name?: string; color: string } >;
	shadows: Array< { slug: string; name?: string } >;
}

interface Context {
	name: string;
	attributes: Record< string, any >;
	tokens: Tokens;
}

type Rule = ( phrase: string, ctx: Context ) => Proposal | null;

const MORE = /もっと|かなり|すごく|とても|ずっと/;
const UP = /大きく|大きめ|拡大|でかく|大きい/;
const DOWN = /小さく|小さめ|縮小|小さい/;
const WIDER = /広く|広げ|ゆったり|空け|あけ|増や|ゆとり|離/;
const NARROWER = /狭く|狭め|詰め|つめ|減ら|近づけ|くっつけ/;
const REMOVE =
	/なし|無し|なく|無く|消し|消して|外し|外して|取っ|とって|やめ|止め|とめ|いらない|不要/;

function supports( name: string, path: string ): boolean {
	return Boolean( getBlockSupport( name, path ) );
}

function styleChange(
	attributes: Record< string, any >,
	path: string[],
	value: unknown
): Record< string, unknown > {
	const style = put( attributes.style || {}, path, value );
	return { style: Object.keys( style ).length ? style : undefined };
}

function step< T extends { slug: string } >(
	list: T[],
	current: string | undefined,
	direction: number,
	fallback: number
): T | undefined {
	if ( ! list.length ) {
		return undefined;
	}
	const index = list.findIndex( ( item ) => item.slug === current );
	const from = index < 0 ? Math.min( fallback, list.length - 1 ) : index;
	return list[ Math.min( list.length - 1, Math.max( 0, from + direction ) ) ];
}

function spacingSlug( value: unknown ): string | undefined {
	const match = /^var:preset\|spacing\|(.+)$/.exec( String( value ?? '' ) );
	return match ? match[ 1 ] : undefined;
}

/* ------------------------------------------------------------------ rules */

const fontSize: Rule = ( phrase, { name, attributes, tokens } ) => {
	if ( ! ( UP.test( phrase ) || DOWN.test( phrase ) ) ) {
		return null;
	}
	if ( /余白|間隔|行間|角|影/.test( phrase ) ) {
		return null;
	}
	if ( ! supports( name, 'typography.fontSize' ) ) {
		return null;
	}
	const direction =
		( UP.test( phrase ) ? 1 : -1 ) * ( MORE.test( phrase ) ? 2 : 1 );
	const next = step(
		tokens.fontSizes,
		attributes.fontSize,
		direction,
		Math.floor( tokens.fontSizes.length / 3 )
	);
	if ( ! next || next.slug === attributes.fontSize ) {
		return null;
	}
	return {
		label: `文字の大きさ：${ next.name || next.slug }`,
		changes: {
			fontSize: next.slug,
			...styleChange(
				attributes,
				[ 'typography', 'fontSize' ],
				undefined
			),
		},
	};
};

const weight: Rule = ( phrase, { name, attributes } ) => {
	if ( ! supports( name, 'typography.__experimentalFontWeight' ) ) {
		return null;
	}
	let value: string | undefined | null = null;
	if ( /太く|太字|ボールド|強調|目立/.test( phrase ) ) {
		value = MORE.test( phrase ) ? '900' : '700';
	} else if ( /細く|細め|軽く/.test( phrase ) ) {
		value = '300';
	} else if ( /太さ.*(戻|標準|普通)/.test( phrase ) ) {
		value = undefined;
	}
	if ( value === null ) {
		return null;
	}
	return {
		label: value ? `文字の太さ：${ value }` : '文字の太さ：標準',
		changes: styleChange(
			attributes,
			[ 'typography', 'fontWeight' ],
			value
		),
	};
};

const padding: Rule = ( phrase, { name, attributes, tokens } ) => {
	if (
		! /余白|内側|パディング/.test( phrase ) ||
		/外側|上下の間/.test( phrase )
	) {
		return null;
	}
	if ( ! supports( name, 'spacing.padding' ) ) {
		return null;
	}
	const current = spacingSlug( attributes.style?.spacing?.padding?.top );
	let slug: string | undefined;
	if ( REMOVE.test( phrase ) ) {
		slug = undefined;
	} else if ( WIDER.test( phrase ) || NARROWER.test( phrase ) ) {
		const direction =
			( WIDER.test( phrase ) ? 1 : -1 ) * ( MORE.test( phrase ) ? 2 : 1 );
		slug = step(
			tokens.spacing,
			current,
			direction,
			Math.floor( tokens.spacing.length / 2 )
		)?.slug;
	} else {
		return null;
	}
	const value = slug ? `var:preset|spacing|${ slug }` : undefined;
	return {
		label: slug ? `内側の余白：${ slug }` : '内側の余白：なし',
		changes: styleChange(
			attributes,
			[ 'spacing', 'padding' ],
			value
				? { top: value, right: value, bottom: value, left: value }
				: undefined
		),
	};
};

const margin: Rule = ( phrase, { name, attributes, tokens } ) => {
	if ( ! /外側|上下の間|前後|まわり|周り/.test( phrase ) ) {
		return null;
	}
	if ( ! supports( name, 'spacing.margin' ) ) {
		return null;
	}
	const current = spacingSlug( attributes.style?.spacing?.margin?.top );
	let slug: string | undefined;
	if ( REMOVE.test( phrase ) ) {
		slug = undefined;
	} else if ( WIDER.test( phrase ) || NARROWER.test( phrase ) ) {
		slug = step(
			tokens.spacing,
			current,
			WIDER.test( phrase ) ? 1 : -1,
			Math.floor( tokens.spacing.length / 2 )
		)?.slug;
	} else {
		return null;
	}
	const value = slug ? `var:preset|spacing|${ slug }` : undefined;
	return {
		label: slug ? `外側の余白（上下）：${ slug }` : '外側の余白：なし',
		changes: styleChange(
			attributes,
			[ 'spacing', 'margin' ],
			value ? { top: value, bottom: value } : undefined
		),
	};
};

const gap: Rule = ( phrase, { name, attributes, tokens } ) => {
	if ( ! /間隔|隙間|すき間|あいだ/.test( phrase ) || /行/.test( phrase ) ) {
		return null;
	}
	if ( ! supports( name, 'spacing.blockGap' ) ) {
		return null;
	}
	if ( ! ( WIDER.test( phrase ) || NARROWER.test( phrase ) ) ) {
		return null;
	}
	const current = spacingSlug( attributes.style?.spacing?.blockGap );
	const next = step(
		tokens.spacing,
		current,
		WIDER.test( phrase ) ? 1 : -1,
		Math.floor( tokens.spacing.length / 2 )
	);
	if ( ! next ) {
		return null;
	}
	return {
		label: `ブロックの間隔：${ next.slug }`,
		changes: styleChange(
			attributes,
			[ 'spacing', 'blockGap' ],
			`var:preset|spacing|${ next.slug }`
		),
	};
};

const lineHeight: Rule = ( phrase, { name, attributes } ) => {
	if ( ! /行間|行の間|行の高さ|行送り/.test( phrase ) ) {
		return null;
	}
	if ( ! supports( name, 'typography.lineHeight' ) ) {
		return null;
	}
	const current =
		parseFloat( attributes.style?.typography?.lineHeight ) || 1.7;
	let value: number;
	if ( WIDER.test( phrase ) ) {
		value = current + ( MORE.test( phrase ) ? 0.4 : 0.2 );
	} else if ( NARROWER.test( phrase ) ) {
		value = current - ( MORE.test( phrase ) ? 0.4 : 0.2 );
	} else {
		return null;
	}
	value = Math.round( Math.min( 2.6, Math.max( 1.1, value ) ) * 10 ) / 10;
	return {
		label: `行の高さ：${ value }`,
		changes: styleChange(
			attributes,
			[ 'typography', 'lineHeight' ],
			String( value )
		),
	};
};

const RADII = [ '0', '4px', '8px', '16px', '24px', '9999px' ];
const radius: Rule = ( phrase, { name, attributes } ) => {
	const border: any =
		getBlockSupport( name, '__experimentalBorder' ) ||
		getBlockSupport( name, 'border' );
	if ( ! border?.radius ) {
		return null;
	}
	const current = String( attributes.style?.border?.radius ?? '0' );
	let index = RADII.indexOf( current );
	index = index < 0 ? 1 : index;
	if (
		/角ばっ|角張っ|四角く|角丸.*(なし|消|外)|丸み.*(なし|消)/.test( phrase )
	) {
		index = 0;
	} else if ( /まんまる|真ん丸|丸型|カプセル|ピル/.test( phrase ) ) {
		index = RADII.length - 1;
	} else if ( /丸く|丸め|角丸|丸み/.test( phrase ) ) {
		index = Math.min(
			RADII.length - 2,
			index + ( MORE.test( phrase ) ? 2 : 1 )
		);
	} else {
		return null;
	}
	const value = RADII[ index ];
	return {
		label: `角の丸み：${ value === '0' ? 'なし' : value }`,
		changes: styleChange(
			attributes,
			[ 'border', 'radius' ],
			value === '0' ? undefined : value
		),
	};
};

const shadow: Rule = ( phrase, { name, attributes, tokens } ) => {
	if ( ! /影|シャドウ/.test( phrase ) || ! supports( name, 'shadow' ) ) {
		return null;
	}
	if ( REMOVE.test( phrase ) ) {
		return {
			label: '影：なし',
			changes: styleChange( attributes, [ 'shadow' ], undefined ),
		};
	}
	if ( ! tokens.shadows.length ) {
		return null;
	}
	const pick = /強く|濃く|はっきり|大きく/.test( phrase )
		? tokens.shadows[ tokens.shadows.length - 1 ]
		: tokens.shadows[ Math.floor( tokens.shadows.length / 2 ) ];
	return {
		label: `影：${ pick.name || pick.slug }`,
		changes: styleChange(
			attributes,
			[ 'shadow' ],
			`var:preset|shadow|${ pick.slug }`
		),
	};
};

const align: Rule = ( phrase, { name, attributes } ) => {
	let value: string | null = null;
	if ( /中央|真ん中|センター/.test( phrase ) ) {
		value = 'center';
	} else if ( /左(寄せ|揃え|そろえ|に寄せ)/.test( phrase ) ) {
		value = 'left';
	} else if ( /右(寄せ|揃え|そろえ|に寄せ)/.test( phrase ) ) {
		value = 'right';
	}
	if ( ! value ) {
		return null;
	}
	const hasAttr = Boolean(
		( getBlockType( name ) as any )?.attributes?.textAlign
	);
	if ( hasAttr ) {
		return { label: `揃え：${ value }`, changes: { textAlign: value } };
	}
	if ( supports( name, 'typography.textAlign' ) ) {
		return {
			label: `揃え：${ value }`,
			changes: styleChange(
				attributes,
				[ 'typography', 'textAlign' ],
				value
			),
		};
	}
	return null;
};

const COLOR_WORDS: Array< [ RegExp, string ] > = [
	[ /赤|レッド/, '#d32f2f' ],
	[ /オレンジ|橙/, '#ef6c00' ],
	[ /黄|イエロー/, '#f9a825' ],
	[ /緑|グリーン/, '#2e7d32' ],
	[ /水色|空色/, '#4fc3f7' ],
	[ /青|ブルー|紺/, '#1565c0' ],
	[ /紫|パープル/, '#6a1b9a' ],
	[ /ピンク|桃/, '#d81b60' ],
	[ /茶|ブラウン/, '#6d4c41' ],
	[ /灰|グレー/, '#9e9e9e' ],
	[ /黒|ブラック|濃い色/, '#111111' ],
	[ /白|ホワイト/, '#ffffff' ],
];

function nearest( palette: Tokens[ 'palette' ], target: string ) {
	const rgb = ( hex: string ) => {
		const value = hex.replace( '#', '' );
		return [
			parseInt( value.slice( 0, 2 ), 16 ),
			parseInt( value.slice( 2, 4 ), 16 ),
			parseInt( value.slice( 4, 6 ), 16 ),
		];
	};
	const [ r, g, b ] = rgb( target );
	let best: Tokens[ 'palette' ][ number ] | undefined;
	let distance = Infinity;
	for ( const item of palette ) {
		if ( ! /^#[0-9a-f]{6}/i.test( item.color ) ) {
			continue;
		}
		const [ r2, g2, b2 ] = rgb( item.color );
		const d =
			( r - r2 ) ** 2 * 0.3 +
			( g - g2 ) ** 2 * 0.59 +
			( b - b2 ) ** 2 * 0.11;
		if ( d < distance ) {
			distance = d;
			best = item;
		}
	}
	return best;
}

const color: Rule = ( phrase, { name, attributes, tokens } ) => {
	if ( ! /色|に(して|変え)|カラー/.test( phrase ) ) {
		return null;
	}
	if ( ! getBlockSupport( name, 'color' ) ) {
		return null;
	}
	let slug: string | undefined;
	if ( /アクセント|メイン|ブランド|テーマ/.test( phrase ) ) {
		slug = tokens.palette.find( ( item ) => item.slug === 'accent-1' )
			?.slug;
	} else if ( REMOVE.test( phrase ) || /戻/.test( phrase ) ) {
		slug = '';
	} else {
		const word = COLOR_WORDS.find( ( [ pattern ] ) =>
			pattern.test( phrase )
		);
		slug = word ? nearest( tokens.palette, word[ 1 ] )?.slug : undefined;
	}
	if ( slug === undefined ) {
		return null;
	}
	const background = /背景|地の色|ベース/.test( phrase );
	const attr = background ? 'backgroundColor' : 'textColor';
	const path = background ? [ 'color', 'background' ] : [ 'color', 'text' ];
	const item = tokens.palette.find( ( entry ) => entry.slug === slug );
	return {
		label: `${ background ? '背景の色' : '文字の色' }：${
			slug ? item?.name || slug : 'テーマの既定'
		}`,
		changes: {
			[ attr ]: slug || undefined,
			...styleChange( attributes, path, undefined ),
		},
	};
};

const EFFECTS: Array< [ RegExp, string ] > = [
	[ /ふわっ|ふわり|フェード|ふんわり|上品に出/, 'reveal.fade-up' ],
	[ /ズーム|拡大して出|大きくなりながら/, 'reveal.zoom-in' ],
	[ /下から/, 'reveal.slide-up' ],
	[ /弾|バウンド|ポンッ|ぽんっ/, 'reveal.bounce-in' ],
	[ /ぼかし|ピント/, 'reveal.blur-in' ],
	[ /1文字ずつ|タイプ|タイピング/, 'reveal.typewriter' ],
	[ /ふわふわ|浮遊|漂/, 'loop.float' ],
	[ /脈|ドキドキ|鼓動/, 'loop.heartbeat' ],
	[ /光らせ|キラッ|きらっ|シャイン/, 'loop.shine' ],
	[ /ホバー.*(浮|持ち上)|マウス.*(浮|持ち上)/, 'hover.lift' ],
	[ /ホバー.*(拡大|ズーム)|マウス.*(拡大|ズーム)/, 'hover.zoom' ],
];

const GROUP_ID: Record< string, string > = {
	reveal: 'rv',
	loop: 'lp',
	hover: 'hv',
};

const motion: Rule = ( phrase, { attributes } ) => {
	const effects: Array< { id: string; label: string } > =
		( window as any ).necoMotion?.effects || [];
	if ( ! effects.length ) {
		return null;
	}
	const fx = attributes.necoFx || {};
	if ( /動き|アニメ|エフェクト/.test( phrase ) && REMOVE.test( phrase ) ) {
		const next = { ...fx, anim: [], interact: [] };
		delete next.anim;
		delete next.interact;
		const keys = Object.keys( next ).filter( ( key ) => key !== 'v' );
		return {
			label: '動き：すべて外す',
			changes: { necoFx: keys.length ? next : undefined },
		};
	}
	const found = EFFECTS.find( ( [ pattern ] ) => pattern.test( phrase ) );
	if ( ! found ) {
		return null;
	}
	const effect = effects.find( ( item ) => item.id === found[ 1 ] );
	if ( ! effect ) {
		return null;
	}
	const group = found[ 1 ].split( '.' )[ 0 ];
	const key = group === 'hover' ? 'interact' : 'anim';
	const list = ( fx[ key ] || [] ).filter(
		( item: any ) => ! String( item.effect ).startsWith( `${ group }.` )
	);
	list.push( {
		id: GROUP_ID[ group ],
		effect: found[ 1 ],
		trigger: { reveal: 'inview', loop: 'visible', hover: 'hover' }[ group ],
		params: {},
	} );
	return {
		label: `動き：${ effect.label }`,
		changes: { necoFx: { ...fx, v: 1, [ key ]: list } },
	};
};

/**
 * Several changes in one phrase ("上品に" etc.).
 * @param phrase
 * @param ctx
 */
const mood: Rule = ( phrase, ctx ) => {
	if ( /上品|落ち着|大人っぽ|エレガント/.test( phrase ) ) {
		const parts = [
			lineHeight( '行間を広く', ctx ),
			weight( '細く', ctx ),
			supports( ctx.name, 'typography.letterSpacing' )
				? {
						label: '文字間隔：0.06em',
						changes: styleChange(
							ctx.attributes,
							[ 'typography', 'letterSpacing' ],
							'0.06em'
						),
				  }
				: null,
		].filter( Boolean ) as Proposal[];
		return parts.length ? merge( parts, '上品に', ctx.attributes ) : null;
	}
	if ( /元気|ポップ|にぎやか|楽しげ/.test( phrase ) ) {
		const parts = [
			weight( '太く', ctx ),
			radius( 'もっと丸く', ctx ),
			motion( '弾むように', ctx ),
		].filter( Boolean ) as Proposal[];
		return parts.length ? merge( parts, '元気に', ctx.attributes ) : null;
	}
	return null;
};

const RULES: Rule[] = [
	mood,
	motion,
	color,
	padding,
	margin,
	gap,
	lineHeight,
	radius,
	shadow,
	align,
	weight,
	fontSize,
];

function deepMerge( a: any, b: any ): any {
	if ( ! a || typeof a !== 'object' || ! b || typeof b !== 'object' ) {
		return b;
	}
	const out = { ...a };
	for ( const [ key, value ] of Object.entries( b ) ) {
		out[ key ] =
			value && typeof value === 'object' && ! Array.isArray( value )
				? deepMerge( a[ key ], value )
				: value;
	}
	return out;
}

function merge(
	parts: Proposal[],
	label: string,
	attributes: Record< string, any >
): Proposal {
	return {
		label: `${ label }（${ parts.map( ( p ) => p.label ).join( '、' ) }）`,
		changes: combined(
			parts.map( ( part ) => ( { ...part, before: attributes } ) ),
			attributes
		),
	};
}

/**
 * Proposals for an instruction, and the phrases that matched nothing.
 *
 * @param text Instruction.
 * @param ctx  Block and theme presets.
 */
export function interpret(
	text: string,
	ctx: Context
): { proposals: Proposal[]; unknown: string[] } {
	const phrases = text
		.normalize( 'NFKC' )
		.split( /[、。,.\n！!？?]|そして|それと|あと(?!で)|また/ )
		.map( ( phrase ) => phrase.trim() )
		.filter( Boolean );
	const proposals: Proposal[] = [];
	const unknown: string[] = [];
	let attributes = ctx.attributes;
	for ( const phrase of phrases ) {
		let matched = false;
		for ( const rule of RULES ) {
			const proposal = rule( phrase, { ...ctx, attributes } );
			if ( proposal ) {
				proposals.push( { ...proposal, before: attributes } );
				// Later phrases build on the earlier ones (e.g. two style changes).
				attributes = { ...attributes, ...proposal.changes };
				matched = true;
				break;
			}
		}
		if ( ! matched ) {
			unknown.push( phrase );
		}
	}
	return { proposals, unknown };
}

/**
 * Only the changed leaves, including removals from a full attribute snapshot.
 * @param before
 * @param after
 */
function difference( before: any, after: any ): any {
	if (
		! before ||
		typeof before !== 'object' ||
		Array.isArray( before ) ||
		! after ||
		typeof after !== 'object' ||
		Array.isArray( after )
	) {
		return after;
	}
	const patch: Record< string, unknown > = {};
	for ( const key of new Set( [
		...Object.keys( before ),
		...Object.keys( after ),
	] ) ) {
		if (
			JSON.stringify( before[ key ] ) !== JSON.stringify( after[ key ] )
		) {
			patch[ key ] = difference( before[ key ], after[ key ] );
		}
	}
	return patch;
}

/**
 * Effects are keyed items: a later proposal must not bring back an unchecked effect.
 *
 * @param before  Attributes when the proposal was prepared.
 * @param after   Proposed effects.
 * @param current Effects after the checked proposals so far.
 */
function effectPatch( before: any, after: any, current: any ): any {
	const delta = difference( before, after );
	if ( ! after || typeof after !== 'object' ) {
		return delta;
	}
	const patch = { ...delta };
	const identity = ( item: any ) => item.id || item.effect;
	for ( const group of [ 'anim', 'interact' ] ) {
		if ( ! Array.isArray( after[ group ] ) ) {
			continue;
		}
		const old = before?.[ group ] || [];
		const proposed = after[ group ];
		let list = ( current?.[ group ] || [] ).filter(
			( item: any ) =>
				! old.some(
					( previous: any ) =>
						identity( previous ) === identity( item ) &&
						! proposed.some(
							( next: any ) =>
								identity( next ) === identity( item )
						)
				)
		);
		for ( const item of proposed ) {
			const previous = old.find(
				( candidate: any ) => identity( candidate ) === identity( item )
			);
			if ( JSON.stringify( previous ) !== JSON.stringify( item ) ) {
				list = list.filter(
					( candidate: any ) =>
						identity( candidate ) !== identity( item )
				);
				list.push( item );
			}
		}
		patch[ group ] = list;
	}
	patch.v = after.v || 1;
	return patch;
}

/**
 * Apply only checked proposals, preserving unrelated attributes and styles.
 *
 * @param proposals  Proposals to apply.
 * @param attributes Current block attributes.
 */
export function combined(
	proposals: Proposal[],
	attributes: Record< string, any > = {}
): Record< string, unknown > {
	const changes: Record< string, unknown > = {};
	for ( const proposal of proposals ) {
		for ( const [ key, value ] of Object.entries( proposal.changes ) ) {
			const current = Object.prototype.hasOwnProperty.call( changes, key )
				? changes[ key ]
				: attributes[ key ];
			const before = proposal.before?.[ key ];
			const patch =
				key === 'necoFx'
					? effectPatch( before, value, current )
					: difference( before, value );
			changes[ key ] = deepMerge( current, patch );
		}
	}
	return changes;
}
