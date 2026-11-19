/**
 * Plain-language changes, second stage (presentation release §3).
 *
 * "スマホだけ、カード同士のすき間を少し詰めて。文字はそのまま" is read as a set of change
 * proposals. Each proposal names its target block (which may be the parent or the siblings
 * of the selected block), the property, the device, the value before and where it comes
 * from (このブロック / PCの設定を使用 / サイト共通), the new value and the reason. Nothing
 * is applied here; `patches()` turns the proposals the user keeps into attribute changes of
 * real block attributes (PC values in the block's own attributes, tablet / phone values in
 * necoSize), so one dispatch gives one undo step.
 *
 * Pure module: block capabilities, tokens and measurements come from the caller, so the
 * same rules run in the editor and in tests.
 */
import {
	changesFor,
	dig,
	put,
	storedValue,
	type Device,
	type Spec,
} from '../drag/model';

/* ------------------------------------------------------------------ types */

export interface PlainNode {
	clientId: string;
	name: string;
	attributes: Record< string, any >;
	parent?: string;
	children: string[];
}

export interface PlainTree {
	selected: string;
	nodes: Record< string, PlainNode >;
	/** Top-level blocks in order. */
	roots: string[];
}

export interface SizeToken {
	slug: string;
	name?: string;
	px: number;
}

export interface PlainEnv {
	spacing: SizeToken[];
	fontSizes: SizeToken[];
	/** Size specs of a block (drag model: specsFor( name, supportsFor( … ) )). */
	specs: ( name: string, attributes: Record< string, any > ) => Spec[];
	/** Human name of a block type. */
	title?: ( name: string ) => string;
	/** Measured value in pixels on the canvas (PC), when available. */
	measure?: ( clientId: string, property: PropKey ) => number | undefined;
	/** Theme colors. */
	palette?: PaletteColor[];
	/** What a block type offers: core color / align support and its own attributes. */
	blockInfo?: ( name: string ) => BlockInfo;
}

export interface PaletteColor {
	slug: string;
	name?: string;
	color: string;
}

export interface BlockInfo {
	color?: { text?: boolean; background?: boolean } | false;
	align?: string[] | boolean;
	attributes?: Record< string, { type?: string; default?: unknown } >;
}

export type PropKey =
	| 'gap'
	| 'padding'
	| 'margin'
	| 'minHeight'
	| 'height'
	| 'width'
	| 'maxWidth'
	| 'fontSize'
	| 'buttonStyle'
	| 'textColor'
	| 'bgColor'
	| 'buttonColor'
	| 'buttonTextColor'
	| 'accentColor'
	| 'align';

export type Source = 'own' | 'tablet' | 'pc' | 'site';

export interface PlainChange {
	id: string;
	/** Blocks that get the same value (sibling cards). */
	clientIds: string[];
	target: string;
	key: PropKey;
	property: string;
	device: Device;
	before: string | undefined;
	beforeLabel: string;
	source: Source;
	sourceLabel: string;
	after: string | undefined;
	afterLabel: string;
	reason: string;
	/** Alternatives of an ambiguous phrase share a group; one of them is chosen. */
	group?: string;
	/** Proposed but not checked by default (other candidates). */
	optional?: boolean;
}

export interface PlainPlan {
	changes: PlainChange[];
	/** What the instruction asked to keep ("文字はそのまま"). */
	keeps: string[];
	/** Advice that is not a change (diagnosis). */
	notes: string[];
	/** Phrases this module did not handle (passed to the dictionary of quick-fix.ts). */
	rest: string[];
	/** Device read from the instruction. */
	device: Device;
}

/* --------------------------------------------------------------- reading */

export const PROPERTY_LABEL: Record< PropKey, string > = {
	gap: '子要素の間隔（ギャップ）',
	padding: '内側の余白（パディング）',
	margin: '外側の余白（マージン）',
	minHeight: '高さ（最小）',
	height: '高さ（固定）',
	width: '幅',
	maxWidth: '最大幅',
	fontSize: '文字の大きさ',
	buttonStyle: 'ボタンの見た目',
	textColor: '文字の色',
	bgColor: '背景の色',
	buttonColor: 'ボタンの色',
	buttonTextColor: 'ボタンの文字の色',
	accentColor: '線・飾りの色',
	align: '幅の種類（全幅・幅広・標準）',
};

export const DEVICE_LABEL: Record< Device, string > = {
	base: 'PC',
	tablet: 'タブレット',
	mobile: 'スマホ',
};

export const SOURCE_LABEL: Record< Source, string > = {
	own: 'このブロックで指定',
	tablet: 'タブレットの設定を使用',
	pc: 'PCの設定を使用',
	site: 'サイト共通',
};

const SYNONYMS: Array< [ RegExp, string ] > = [
	// Polite endings and fillers.
	[
		/てください|て下さい|下さい|ください|してほしい|してほしいです|してね|お願い(します|いたします)?|頂けますか|いただけますか|できますか/g,
		'',
	],
	// Colours (before the font-size words: "フォントの色" is a colour).
	[
		/文字色|字の色|文字の色|文字カラー|テキストカラー|テキストの色|フォントカラー|フォントの色|もじいろ|文字いろ/gi,
		'文字の色',
	],
	[
		/背景色|背景カラー|背景の色|バックの色|バックグラウンド(カラー|の色)?|はいけい(いろ|の色)?/gi,
		'背景の色',
	],
	[ /はいけい/g, '背景' ],
	// Hiragana / colloquial spellings of the words the rules look for.
	[ /よはく/g, '余白' ],
	[ /もじ(?=[をのがはもだ])/g, '文字' ],
	[ /てきすと/g, 'テキスト' ],
	[ /すまほ|スマフォ/g, 'スマホ' ],
	[ /たぶれっと/g, 'タブレット' ],
	[ /かーど/g, 'カード' ],
	[ /ひーろー/g, 'ヒーロー' ],
	[ /ぼたん/g, 'ボタン' ],
	[ /みだし/g, '見出し' ],
	[ /ほんぶん/g, '本文' ],
	[ /がぞう/g, '画像' ],
	[ /しゃしん/g, '写真' ],
	[ /ぎょうかん/g, '行間' ],
	[ /たかさ/g, '高さ' ],
	[ /よこはば/g, '横幅' ],
	[ /おおきく|おっきく|でかく|デカく|でっかく|ビッグに/g, '大きく' ],
	[ /おおきめ|大きめ/g, '大きく' ],
	[ /ちいさく|ちっちゃく|ちっさく|ちいさめ|小さめ/g, '小さく' ],
	[ /ひろげ/g, '広げ' ],
	[ /ひろく/g, '広く' ],
	[ /せまく|せばめ/g, '狭く' ],
	[ /つめて/g, '詰めて' ],
	[ /たかく/g, '高く' ],
	[ /ひくく/g, '低く' ],
	[ /まるく|まあるく/g, '丸く' ],
	[ /ふとく|太字に|ボールドに|\bbold\b/gi, '太く' ],
	[ /ほそく/g, '細く' ],
	[
		/センタリング|中央寄せ|中寄せ|真ん中寄せ|まんなか寄せ|ちゅうおう(揃え|寄せ)?|\bcenter\b/gi,
		'中央揃え',
	],
	[ /左詰め|ひだり(寄せ|揃え)/g, '左寄せ' ],
	[ /右詰め|みぎ(寄せ|揃え)/g, '右寄せ' ],
	// Degree.
	[
		/ちょっとだけ|少しだけ|ちょっと|ちょい|やや|心持ち|気持ち|すこし/g,
		'少し',
	],
	[
		/めっちゃ|めちゃくちゃ|すごく|とても|ぐっと|思いっきり|思い切り|大幅に|だいぶ|かなり/g,
		'かなり',
	],
	[ /隙間|すきま|スキマ|すき間/g, 'すき間' ],
	[ /パディング|padding/gi, '内側の余白' ],
	[ /マージン|margin/gi, '外側の余白' ],
	[ /ギャップ|gap/gi, '間隔' ],
	[ /スマートフォン|スマフォ|モバイル|携帯|ケータイ|\bsp\b/gi, 'スマホ' ],
	[ /アイパッド|ipad/gi, 'タブレット' ],
	[ /パソコン|デスクトップ|\bpc\b/gi, 'PC' ],
	[ /ファーストビュー|メインビジュアル|キービジュアル|hero/gi, 'ヒーロー' ],
	[
		/フォント(サイズ)?(?!の?(色|カラー))|文字サイズ|字の大きさ|文字の大きさ/g,
		'文字の大きさ',
	],
	[ /ピクセル/g, 'px' ],
	[ /パーセント|％/g, '%' ],
];

/**
 * NFKC, synonyms and Japanese number words.
 *
 * @param text Instruction.
 */
export function normalize( text: string ): string {
	let out = text.normalize( 'NFKC' );
	for ( const [ pattern, value ] of SYNONYMS ) {
		out = out.replace( pattern, value );
	}
	return out.replace( /\s+/g, ' ' ).trim();
}

/**
 * Clauses: punctuation, line breaks and "て、" joints.
 *
 * @param text Normalized instruction.
 */
export function clauses( text: string ): string[] {
	return text
		.split( /[、。,.\n！!？?；;]|そして|それと|あと(?!で)|それから/ )
		.map( ( part ) => part.trim() )
		.filter( Boolean );
}

/**
 * Device named in a clause, if any.
 *
 * @param clause Clause.
 */
export function deviceOf( clause: string ): Device | null {
	if ( /スマホ/.test( clause ) ) {
		return 'mobile';
	}
	if ( /タブレット/.test( clause ) ) {
		return 'tablet';
	}
	if ( /PC|全部の端末|すべての端末|全端末/.test( clause ) ) {
		return 'base';
	}
	return null;
}

const KEEP =
	/そのまま|変えない|変えず|変更しない|変更せず|触らない|触らず|いじらない|いじらず|維持|キープ|現状のまま/;
const NEGATED = /(ない|ず)で?(ほしい|ね|$)|ないように/;

/** Property groups named by a "keep" clause. */
const KEEP_WORDS: Array< [ RegExp, PropKey[], string ] > = [
	[
		/色|カラー/,
		[
			'textColor',
			'bgColor',
			'buttonColor',
			'buttonTextColor',
			'accentColor',
		],
		'色',
	],
	[ /全幅|幅の種類|ワイド/, [ 'align' ], '幅の種類' ],
	[ /文字の大きさ|文字|字|テキスト/, [ 'fontSize' ], '文字の大きさ' ],
	[ /内側の余白|中の余白/, [ 'padding' ], '内側の余白' ],
	[ /外側の余白/, [ 'margin' ], '外側の余白' ],
	[ /余白/, [ 'padding', 'margin' ], '余白' ],
	[ /間隔|すき間/, [ 'gap' ], '子要素の間隔' ],
	[ /高さ/, [ 'minHeight', 'height' ], '高さ' ],
	[ /幅/, [ 'width', 'maxWidth' ], '幅' ],
	[ /ボタン/, [ 'buttonStyle' ], 'ボタン' ],
];

/**
 * A size in the instruction: an explicit length, a fraction of the screen, "auto", zero,
 * "reset" (remove the individual value), or a relative step.
 */
export interface Amount {
	kind: 'value' | 'step' | 'reset';
	value?: string;
	steps?: number;
}

const FRACTION = /(\d+(?:\.\d+)?)\s*分の\s*(\d+(?:\.\d+)?)/;

function round( value: number ): string {
	return String( Math.round( value * 10 ) / 10 );
}

/**
 * Amount of a clause for a property.
 *
 * @param clause Clause.
 * @param key    Property.
 */
export function amountOf( clause: string, key: PropKey ): Amount | null {
	if (
		/元に戻|リセット|個別(の)?指定を(やめ|外|解除)|指定を(やめ|外|解除)|PCと同じ/.test(
			clause
		)
	) {
		return { kind: 'reset' };
	}
	if ( /自動|なりゆき|成り行き/.test( clause ) ) {
		return { kind: 'value', value: key === 'maxWidth' ? 'none' : 'auto' };
	}
	if ( /制限なし|上限なし|最大(幅)?を?(なく|外|解除)/.test( clause ) ) {
		return { kind: 'value', value: 'none' };
	}
	if (
		/ゼロ|なくし|無くし|なしに|(^|[^\d.])0(px)?(に|で|へ)|消し|取っ/.test(
			clause
		) &&
		! /最大/.test( clause )
	) {
		return { kind: 'value', value: '0' };
	}
	const screen = /画面|ビューポート/.test( clause );
	const vertical = key === 'minHeight' || key === 'height';
	const screenUnit = vertical ? 'svh' : 'vw';
	const fraction = FRACTION.exec( clause );
	if ( fraction ) {
		const ratio = parseFloat( fraction[ 2 ] ) / parseFloat( fraction[ 1 ] );
		return {
			kind: 'value',
			value: `${ round( ratio * 100 ) }${ screen ? screenUnit : '%' }`,
		};
	}
	if ( /半分/.test( clause ) ) {
		return { kind: 'value', value: `50${ screen ? screenUnit : '%' }` };
	}
	const tenths = /(\d+(?:\.\d+)?)\s*割/.exec( clause );
	if ( tenths ) {
		return {
			kind: 'value',
			value: `${ round( parseFloat( tenths[ 1 ] ) * 10 ) }${
				screen ? screenUnit : '%'
			}`,
		};
	}
	const length = /(\d+(?:\.\d+)?)\s*(px|%|svh|dvh|vh|vw|rem|em)?/i.exec(
		clause
	);
	if (
		length &&
		! /^\d+(?:\.\d+)?\s*(段|つ|個|枚|列|行)/.test( length[ 0 ] )
	) {
		let unit = ( length[ 2 ] || '' ).toLowerCase();
		if ( ! unit ) {
			unit = screen ? screenUnit : 'px';
		}
		if ( unit === '%' && screen ) {
			unit = screenUnit;
		}
		return {
			kind: 'value',
			value: `${ round( parseFloat( length[ 1 ] ) ) }${ unit }`,
		};
	}
	if (
		/画面いっぱい|全画面|画面の高さ(?!の)|画面全体|フルスクリーン/.test(
			clause
		)
	) {
		return { kind: 'value', value: vertical ? '100svh' : '100vw' };
	}
	if (
		/(親|枠|横)?幅いっぱい|横いっぱい|いっぱいに広げ|親いっぱい/.test(
			clause
		) &&
		( key === 'width' || key === 'maxWidth' )
	) {
		return { kind: 'value', value: '100%' };
	}
	const grow =
		/広げ|広く|ゆったり|空け|あけ|増や|ゆとり|離し|大きく|大きめ|高く|伸ばし|余裕/.test(
			clause
		);
	const shrink =
		/詰め|つめ|狭く|狭め|減ら|近づけ|くっつけ|小さく|小さめ|低く|縮め|短く|コンパクト/.test(
			clause
		);
	if ( grow === shrink ) {
		return null;
	}
	let steps = 1;
	if ( /かなり|もっと|すごく|とても|ずっと|大幅|思い切/.test( clause ) ) {
		steps = 2;
	}
	return { kind: 'step', steps: grow ? steps : -steps };
}

/* -------------------------------------------------------------- the tree */

function className( node: PlainNode ): string {
	return String( node.attributes?.className || '' );
}

const CARD_BLOCKS = [ 'neco/card', 'neco/flip-card', 'neco/image-text-box' ];

export function isCard( node: PlainNode | undefined ): boolean {
	if ( ! node ) {
		return false;
	}
	return (
		CARD_BLOCKS.includes( node.name ) ||
		/(^|\s)is-style-neco-card(\s|$)|(^|\s|-)card(\s|$)/.test(
			className( node )
		)
	);
}

function descendants( tree: PlainTree, id: string ): PlainNode[] {
	const out: PlainNode[] = [];
	const walk = ( current: string ) => {
		for ( const child of tree.nodes[ current ]?.children || [] ) {
			const node = tree.nodes[ child ];
			if ( node ) {
				out.push( node );
				walk( child );
			}
		}
	};
	walk( id );
	return out;
}

function ancestors( tree: PlainTree, id: string ): PlainNode[] {
	const out: PlainNode[] = [];
	let current = tree.nodes[ id ]?.parent;
	while ( current && tree.nodes[ current ] ) {
		out.push( tree.nodes[ current ] );
		current = tree.nodes[ current ].parent;
	}
	return out;
}

/**
 * The card in a child of a row: the child itself, the first card inside it, or (for
 * columns without cards) the column.
 *
 * @param tree Tree.
 * @param id   Child id.
 */
function cardIn( tree: PlainTree, id: string ): PlainNode | undefined {
	const node = tree.nodes[ id ];
	if ( isCard( node ) ) {
		return node;
	}
	return descendants( tree, id ).find( isCard );
}

function hasGap( env: PlainEnv, node: PlainNode ): boolean {
	return env
		.specs( node.name, node.attributes )
		.some( ( spec ) => spec.key === 'blockGap' || spec.key === 'gap' );
}

/**
 * A block whose children are cards (two or more), from the selected block outward,
 * then inward.
 *
 * @param tree Tree.
 * @param env  Environment.
 */
export function cardRow(
	tree: PlainTree,
	env: PlainEnv
): PlainNode | undefined {
	const holdsCards = ( node: PlainNode ) =>
		hasGap( env, node ) &&
		node.children.filter( ( child ) => cardIn( tree, child ) ).length >= 2;
	const self = tree.nodes[ tree.selected ];
	if ( ! self ) {
		return undefined;
	}
	for ( const node of [ self, ...ancestors( tree, tree.selected ) ] ) {
		if ( holdsCards( node ) ) {
			return node;
		}
	}
	return descendants( tree, tree.selected ).find( holdsCards );
}

function rowCards( tree: PlainTree, row: PlainNode ): PlainNode[] {
	return row.children
		.map( ( child ) => cardIn( tree, child ) )
		.filter( Boolean ) as PlainNode[];
}

const HERO_BLOCKS = [
	'neco/hero',
	'neco/shaped-cover',
	'neco/split-cover',
	'core/cover',
];

function isHero( node: PlainNode ): boolean {
	return (
		HERO_BLOCKS.includes( node.name ) || /hero/.test( className( node ) )
	);
}

/**
 * The hero: the selected block or an ancestor that is a hero, else the first hero of
 * the page, else the first top-level block with the page's main heading.
 *
 * @param tree Tree.
 */
export function hero( tree: PlainTree ): PlainNode | undefined {
	const self = tree.nodes[ tree.selected ];
	for ( const node of [ self, ...ancestors( tree, tree.selected ) ] ) {
		if ( node && isHero( node ) ) {
			return node;
		}
	}
	for ( const id of tree.roots ) {
		const node = tree.nodes[ id ];
		if (
			node &&
			( isHero( node ) || descendants( tree, id ).some( isHero ) )
		) {
			return isHero( node )
				? node
				: descendants( tree, id ).find( isHero );
		}
	}
	return tree.roots
		.map( ( id ) => tree.nodes[ id ] )
		.find(
			( node ) =>
				node &&
				descendants( tree, node.clientId ).some(
					( child ) =>
						child.name === 'core/heading' &&
						child.attributes.level === 1
				)
		);
}

function section( tree: PlainTree ): PlainNode | undefined {
	const chain = [
		tree.nodes[ tree.selected ],
		...ancestors( tree, tree.selected ),
	];
	return chain[ chain.length - 1 ];
}

const TEXT = [
	'core/paragraph',
	'core/heading',
	'core/list',
	'core/quote',
	'neco/heading',
];

interface Target {
	nodes: PlainNode[];
	label: string;
	/** Relation named by the phrase. */
	relation?: 'between' | 'inside';
}

function titleOf( env: PlainEnv, node: PlainNode ): string {
	if ( isCard( node ) ) {
		return 'カード';
	}
	return env.title?.( node.name ) || node.name;
}

/**
 * Target named in a clause.
 *
 * @param clause Clause.
 * @param tree   Tree.
 * @param env    Environment.
 */
function targetOf(
	clause: string,
	tree: PlainTree,
	env: PlainEnv
): Target | null {
	const self = tree.nodes[ tree.selected ];
	if ( /カード/.test( clause ) ) {
		const row = cardRow( tree, env );
		if (
			/同士|どうし|の間|のあいだ|と(の)?カード|間隔|すき間/.test( clause )
		) {
			return row
				? {
						nodes: [ row ],
						label: `カードの並び（${ titleOf( env, row ) }）`,
						relation: 'between',
				  }
				: null;
		}
		const own = [ self, ...ancestors( tree, tree.selected ) ].find(
			( node ) => node && isCard( node )
		);
		const entireRow = /すべて|全て|全部|各カード|全カード/.test( clause );
		let list = own ? [ own ] : [];
		if ( row && ( entireRow || row.clientId === tree.selected ) ) {
			list = rowCards( tree, row );
		}
		if ( ! list.length ) {
			return null;
		}
		return {
			nodes: list,
			label: list.length > 1 ? `カード（${ list.length }枚）` : 'カード',
			relation: /中|内側|内部/.test( clause ) ? 'inside' : undefined,
		};
	}
	if ( /ヒーロー/.test( clause ) ) {
		const node = hero( tree );
		return node ? { nodes: [ node ], label: 'ヒーロー' } : null;
	}
	if ( /本文|文章|テキスト/.test( clause ) ) {
		if ( self && TEXT.includes( self.name ) ) {
			return { nodes: [ self ], label: '本文' };
		}
		return self ? { nodes: [ self ], label: titleOf( env, self ) } : null;
	}
	if ( /見出し/.test( clause ) ) {
		const node =
			self && /heading/.test( self.name )
				? self
				: descendants( tree, tree.selected ).find( ( item ) =>
						/heading/.test( item.name )
				  );
		return node ? { nodes: [ node ], label: '見出し' } : null;
	}
	if ( /画像|写真/.test( clause ) ) {
		const node =
			self && self.name === 'core/image'
				? self
				: descendants( tree, tree.selected ).find(
						( item ) => item.name === 'core/image'
				  );
		return node ? { nodes: [ node ], label: '画像' } : null;
	}
	if ( /セクション|帯|まとまり|外枠/.test( clause ) ) {
		const node = section( tree );
		return node
			? {
					nodes: [ node ],
					label: `セクション（${ titleOf( env, node ) }）`,
			  }
			: null;
	}
	return null;
}

/**
 * Property named in a clause (null when none or ambiguous).
 * @param clause
 * @param target
 */
function propertyOf( clause: string, target: Target | null ): PropKey | null {
	if (
		/最大(幅)?|まで(に|で)?(収め|抑え)|以内/.test( clause ) &&
		/\d/.test( clause )
	) {
		return 'maxWidth';
	}
	if (
		/最大(幅)?/.test( clause ) &&
		/(なく|外|解除|制限なし)/.test( clause )
	) {
		return 'maxWidth';
	}
	if ( /行間|文字間|字間/.test( clause ) ) {
		return null;
	}
	if ( /高さ|背の高|縦の長さ|縦幅/.test( clause ) ) {
		return /固定|ぴったり|ちょうど/.test( clause ) ? 'height' : 'minHeight';
	}
	if ( /横幅|幅/.test( clause ) ) {
		return 'width';
	}
	if ( /間隔|すき間|同士|あいだ/.test( clause ) ) {
		return 'gap';
	}
	if (
		/内側の余白|中の余白|内側|余白.*中|中.*(ゆったり|詰め|広げ|狭)/.test(
			clause
		)
	) {
		return 'padding';
	}
	if ( target?.relation === 'inside' ) {
		return 'padding';
	}
	if ( /外側の余白|外側|前後|上下の(間|余白)|まわり|周り/.test( clause ) ) {
		return 'margin';
	}
	if ( /文字の大きさ/.test( clause ) ) {
		return 'fontSize';
	}
	if ( /画面/.test( clause ) && target ) {
		return 'minHeight';
	}
	if ( /いっぱい/.test( clause ) && target ) {
		return 'width';
	}
	if ( /^(文字|字)を?/.test( clause ) && /大きく|小さく/.test( clause ) ) {
		return 'fontSize';
	}
	return null;
}

/* --------------------------------------------------- reading the values */

function specFor(
	env: PlainEnv,
	node: PlainNode,
	key: SpecKey
): Spec | undefined {
	return env
		.specs( node.name, node.attributes )
		.find( ( spec ) => spec.key === key && ! spec.corner );
}

type SpecKey = Spec[ 'key' ];

/**
 * The spec used to read / write a property (first of padding / margin).
 * @param env
 * @param node
 * @param key
 */
function mainSpec(
	env: PlainEnv,
	node: PlainNode,
	key: PropKey
): Spec | undefined {
	switch ( key ) {
		case 'gap':
			return (
				specFor( env, node, 'blockGap' ) || specFor( env, node, 'gap' )
			);
		case 'padding':
			return specFor( env, node, 'paddingTop' );
		case 'margin':
			return specFor( env, node, 'marginTop' );
		case 'minHeight':
			return specFor( env, node, 'minHeight' );
		case 'fontSize':
			return specFor( env, node, 'fontSize' );
		case 'width':
		case 'height':
			return specFor( env, node, key );
		default:
			return undefined;
	}
}

/**
 * Whether a property can be changed on a block.
 * @param env
 * @param node
 * @param key
 */
export function supportsProperty(
	env: PlainEnv,
	node: PlainNode,
	key: PropKey
): boolean {
	if ( key === 'width' || key === 'maxWidth' || key === 'height' ) {
		return ! [ 'core/button', 'core/list-item', 'core/spacer' ].includes(
			node.name
		);
	}
	if ( key === 'buttonStyle' ) {
		return node.name === 'core/button';
	}
	if ( COLOR_PROPS.includes( key ) ) {
		return colorPlace( env, node, key ) !== null;
	}
	if ( key === 'align' ) {
		return alignOptions( env, node ).length > 0;
	}
	return Boolean( mainSpec( env, node, key ) );
}

function devicePath( key: PropKey, device: Device ) {
	return [ 'necoSize', device, key ];
}

function gapKey( node: PlainNode ): string {
	return node.name === 'neco/container' ? 'gap' : 'blockGap';
}

/**
 * Value stored on a block for one device (no inheritance).
 *
 * @param env    Environment.
 * @param node   Block.
 * @param key    Property.
 * @param device Device.
 */
export function readOwn(
	env: PlainEnv,
	node: PlainNode,
	key: PropKey,
	device: Device
): string | undefined {
	const attributes = node.attributes;
	if ( key === 'gap' ) {
		if ( device === 'base' ) {
			if ( node.name === 'neco/container' ) {
				return attributes.gap || undefined;
			}
			const raw = attributes.style?.spacing?.blockGap;
			if ( raw && typeof raw === 'object' ) {
				return raw.left || raw.top || undefined;
			}
			return raw || undefined;
		}
		const value = dig( attributes, [ 'necoSize', device, gapKey( node ) ] );
		return typeof value === 'string' && value ? value : undefined;
	}
	const spec = mainSpec( env, node, key );
	if ( spec && ( device === 'base' || ! spec.baseOnly ) ) {
		return storedValue( attributes, spec, device );
	}
	const value = dig( attributes, devicePath( key, device ) );
	return typeof value === 'string' && value ? value : undefined;
}

/**
 * Value in effect on a device and where it comes from.
 *
 * @param env    Environment.
 * @param node   Block.
 * @param key    Property.
 * @param device Device.
 */
export function effective(
	env: PlainEnv,
	node: PlainNode,
	key: PropKey,
	device: Device
): { value: string | undefined; source: Source } {
	const orders: Record< Device, Array< [ Device, Source ] > > = {
		base: [ [ 'base', 'own' ] ],
		tablet: [
			[ 'tablet', 'own' ],
			[ 'base', 'pc' ],
		],
		mobile: [
			[ 'mobile', 'own' ],
			[ 'tablet', 'tablet' ],
			[ 'base', 'pc' ],
		],
	};
	const order = orders[ device ];
	for ( const [ from, source ] of order ) {
		const value = readOwn( env, node, key, from );
		if ( value !== undefined ) {
			return { value, source };
		}
	}
	return { value: undefined, source: 'site' };
}

/* -------------------------------------------------------------- values */

function tokenSlug( value: string | undefined ): string | undefined {
	return /^var:preset\|(?:spacing|font-size)\|([a-z0-9-]+)$/.exec(
		value || ''
	)?.[ 1 ];
}

/**
 * Pixels of a value (tokens, px, rem / em), or undefined for relative units.
 *
 * @param value  Value.
 * @param tokens Tokens with their size.
 */
export function toPx(
	value: string | undefined,
	tokens: SizeToken[]
): number | undefined {
	if ( value === undefined ) {
		return undefined;
	}
	if ( value === '0' ) {
		return 0;
	}
	const slug = tokenSlug( value );
	if ( slug ) {
		return tokens.find( ( token ) => token.slug === slug )?.px;
	}
	const match = /^(\d+(?:\.\d+)?)(px|rem|em)$/.exec( value );
	if ( ! match ) {
		return undefined;
	}
	return parseFloat( match[ 1 ] ) * ( match[ 2 ] === 'px' ? 1 : 16 );
}

/**
 * Readable value: token name with its size, or the value itself.
 *
 * @param value  Value.
 * @param tokens Tokens.
 */
export function describeValue(
	value: string | undefined,
	tokens: SizeToken[]
): string {
	if ( value === undefined ) {
		return '指定なし';
	}
	if ( value === '0' ) {
		return '0（なし）';
	}
	if ( value === 'auto' ) {
		return '自動';
	}
	if ( value === 'none' ) {
		return '制限なし';
	}
	const slug = tokenSlug( value );
	if ( slug ) {
		const token = tokens.find( ( item ) => item.slug === slug );
		return token
			? `${ token.name || slug }（${ Math.round( token.px ) }px）`
			: slug;
	}
	return value;
}

/**
 * One or more steps along the token scale (or ×1.25 per step for other values).
 *
 * @param current Current value (or undefined: the middle of the scale).
 * @param steps   Steps (negative: smaller).
 * @param tokens  Scale.
 * @param kind    Token kind of the stored reference.
 * @param px      Measured pixels when the value is not known.
 */
export function stepValue(
	current: string | undefined,
	steps: number,
	tokens: SizeToken[],
	kind: 'spacing' | 'font-size' | null,
	px?: number
): string | undefined {
	const scale = [ ...tokens ].sort( ( a, b ) => a.px - b.px );
	const now = toPx( current, scale ) ?? px;
	if ( kind && scale.length ) {
		let index: number;
		if ( now === undefined ) {
			index = Math.floor( scale.length / 2 );
		} else {
			index = 0;
			for ( let i = 0; i < scale.length; i++ ) {
				if (
					Math.abs( scale[ i ].px - now ) <
					Math.abs( scale[ index ].px - now )
				) {
					index = i;
				}
			}
			// A value between two steps moves to the next one in the asked direction.
			if ( steps < 0 && scale[ index ].px < now ) {
				index += 1;
			} else if ( steps > 0 && scale[ index ].px > now ) {
				index -= 1;
			}
		}
		const next =
			scale[ Math.min( scale.length - 1, Math.max( 0, index + steps ) ) ];
		return next ? `var:preset|${ kind }|${ next.slug }` : undefined;
	}
	const match = /^(\d+(?:\.\d+)?)([a-z%]*)$/.exec( current || '' );
	const base = match ? parseFloat( match[ 1 ] ) : now;
	if ( base === undefined ) {
		return undefined;
	}
	const unit = match ? match[ 2 ] || 'px' : 'px';
	const factor = Math.pow( 1.25, steps );
	const value =
		unit === 'px'
			? Math.round( ( base * factor ) / 4 ) * 4
			: Math.round( base * factor * 10 ) / 10;
	return `${ Math.max( 0, value ) }${ unit }`;
}

const UNITS: Record< PropKey, string[] > = {
	gap: [ 'px', 'rem', 'em', '%' ],
	padding: [ 'px', 'rem', 'em', '%', 'vw' ],
	margin: [ 'px', 'rem', 'em', '%', 'vh', 'vw' ],
	minHeight: [ 'px', 'rem', 'em', '%', 'vh', 'svh', 'dvh' ],
	height: [ 'px', 'rem', 'em', '%', 'vh', 'svh', 'dvh' ],
	width: [ 'px', 'rem', 'em', '%', 'vw' ],
	maxWidth: [ 'px', 'rem', 'em', '%', 'vw' ],
	fontSize: [ 'px', 'rem', 'em' ],
	buttonStyle: [],
	textColor: [],
	bgColor: [],
	buttonColor: [],
	buttonTextColor: [],
	accentColor: [],
	align: [],
};

/**
 * Whether a value may be stored for a property: finite, not negative, an allowed unit or
 * keyword, or a token reference.
 *
 * @param key   Property.
 * @param value Value.
 */
export function validValue( key: PropKey, value: string | undefined ): boolean {
	if ( COLOR_PROPS.includes( key ) ) {
		return (
			value === undefined ||
			/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test( value ) ||
			/^slug:[a-z0-9-]+$/.test( value )
		);
	}
	if ( key === 'align' ) {
		return value === undefined || value === 'wide' || value === 'full';
	}
	if ( value === undefined || value === '0' ) {
		return true;
	}
	if ( /^var:preset\|(spacing|font-size)\|[a-z0-9-]+$/.test( value ) ) {
		return true;
	}
	if ( value === 'auto' ) {
		return [ 'width', 'height', 'margin' ].includes( key );
	}
	if ( value === 'none' ) {
		return key === 'maxWidth';
	}
	const match = /^(\d+(?:\.\d+)?)([a-z%]+)$/.exec( value );
	return Boolean(
		match &&
			Number.isFinite( parseFloat( match[ 1 ] ) ) &&
			UNITS[ key ].includes( match[ 2 ] )
	);
}

/* -------------------------------------------------------------- writing */

/**
 * Attribute changes that store a value of a property on one device (undefined removes the
 * individual value).
 *
 * @param env    Environment.
 * @param node   Block (its current attributes).
 * @param key    Property.
 * @param device Device.
 * @param value  Value.
 */
export function writeValue(
	env: PlainEnv,
	node: PlainNode,
	key: PropKey,
	device: Device,
	value: string | undefined
): Record< string, unknown > {
	let attributes = node.attributes;
	const apply = ( patch: Record< string, unknown > ) => {
		attributes = { ...attributes, ...patch };
	};
	if ( COLOR_PROPS.includes( key ) ) {
		return writeColor( env, node, key, value );
	}
	if ( key === 'align' ) {
		return { align: value };
	}
	if ( key === 'buttonStyle' ) {
		const classes = className( node )
			.split( /\s+/ )
			.filter(
				( name ) =>
					name &&
					! /^is-style-(outline|neco-text|neco-arrow|fill)$/.test(
						name
					)
			);
		if ( value && value !== 'fill' ) {
			classes.push( `is-style-${ value }` );
		}
		return { className: classes.join( ' ' ) || undefined };
	}
	if ( key === 'gap' ) {
		if ( device === 'base' ) {
			if ( node.name === 'neco/container' ) {
				return { gap: value ?? 'var:preset|spacing|m' };
			}
			const style = put(
				attributes.style,
				[ 'spacing', 'blockGap' ],
				node.name === 'core/columns' && value !== undefined
					? { top: value, left: value }
					: value
			);
			return { style: Object.keys( style ).length ? style : undefined };
		}
		const sizes = put(
			attributes.necoSize,
			[ device, gapKey( node ) ],
			value
		);
		return { necoSize: Object.keys( sizes ).length ? sizes : undefined };
	}
	const spacingSides: Partial< Record< PropKey, SpecKey[] > > = {
		padding: [
			'paddingTop',
			'paddingRight',
			'paddingBottom',
			'paddingLeft',
		],
		margin: [ 'marginTop', 'marginBottom' ],
	};
	const sides = spacingSides[ key ];
	if ( sides ) {
		const changed: Record< string, unknown > = {};
		for ( const side of sides ) {
			const spec = specFor( env, { ...node, attributes }, side );
			if ( ! spec ) {
				continue;
			}
			const patch = changesFor( attributes, spec, device, value );
			Object.assign( changed, patch );
			apply( patch );
		}
		return changed;
	}
	const spec = mainSpec( env, node, key );
	if ( spec && ( device === 'base' || ! spec.baseOnly ) ) {
		return changesFor( attributes, spec, device, value );
	}
	const sizes = put( attributes.necoSize, [ device, key ], value );
	return { necoSize: Object.keys( sizes ).length ? sizes : undefined };
}

/* ------------------------------------------------------------ planning */

const REASON: Record< PropKey, string > = {
	gap: 'カードとカードの間は、並びを持つ親ブロックの「子要素の間隔」で決まります。カード自身の余白を変えると中の文字の位置までずれるため、親の間隔を変えます。',
	padding:
		'枠の中の文字と枠線の距離は「内側の余白」です。外側の余白を変えても中は広がりません。',
	margin: 'ブロックの外側、前後のブロックとの距離は「外側の余白」です。',
	minHeight:
		'「最小の高さ」にすると、中身が増えたときは自然に伸びて文字が切れません。',
	height: '高さを固定すると、中身が多いときにはみ出すことがあります。スマホでも確認してください。',
	width: '幅は親ブロックに対する割合（%）で決めると、画面の大きさが変わっても崩れません。',
	maxWidth:
		'幅を親いっぱいにしたうえで最大幅を決めると、大きな画面でも1行が長くなりすぎず読みやすくなります。',
	fontSize:
		'文字の大きさはサイトの段階（プリセット）から選ぶと、ほかの文字との釣り合いが保たれます。',
	buttonStyle: '',
	textColor:
		'サイトの配色にある近い色を使うと、ほかのページとそろいます。近い色が無いときは、その色を直接指定します。',
	bgColor:
		'背景を濃くするときは、文字との差（コントラスト）が十分か、仕上がりを見て確かめてください。',
	buttonColor: 'ボタンの塗りの色を変えます。',
	buttonTextColor: 'ボタンの文字の色を変えます。',
	accentColor: '見出しの線や飾りに使う色（キーカラー）を変えます。',
	align: '全幅は画面の端から端まで、幅広は本文より少し広く、標準は本文と同じ幅で表示します。',
};

function kindOf( key: PropKey ): 'spacing' | 'font-size' | null {
	if ( key === 'fontSize' ) {
		return 'font-size';
	}
	return [ 'gap', 'padding', 'margin' ].includes( key ) ? 'spacing' : null;
}

function tokensOf( env: PlainEnv, key: PropKey ): SizeToken[] {
	return key === 'fontSize' ? env.fontSizes : env.spacing;
}

let serial = 0;

function propose(
	env: PlainEnv,
	target: Target,
	key: PropKey,
	device: Device,
	amount: Amount,
	reason?: string
): PlainChange | null {
	const nodes = target.nodes.filter( ( node ) =>
		supportsProperty( env, node, key )
	);
	if ( ! nodes.length ) {
		return null;
	}
	const first = nodes[ 0 ];
	if (
		amount.kind === 'reset' &&
		( device === 'base' ||
			readOwn( env, first, key, device ) === undefined )
	) {
		return null;
	}
	const tokens = tokensOf( env, key );
	const now = effective( env, first, key, device );
	let after: string | undefined;
	if ( amount.kind === 'reset' ) {
		after = undefined;
	} else if ( amount.kind === 'value' ) {
		after = amount.value;
	} else {
		after = stepValue(
			now.value,
			amount.steps || 1,
			tokens,
			kindOf( key ),
			env.measure?.( first.clientId, key )
		);
	}
	if ( ! validValue( key, after ) ) {
		return null;
	}
	if (
		amount.kind !== 'reset' &&
		after === now.value &&
		now.source === 'own'
	) {
		return null;
	}
	const afterLabel =
		amount.kind === 'reset'
			? `個別の指定を外す（${
					device === 'mobile' ? 'タブレット・PC' : 'PC'
			  }の設定に戻る）`
			: describeValue( after, tokens );
	let why = reason || REASON[ key ];
	if ( device !== 'base' && amount.kind !== 'reset' ) {
		why += `（${ DEVICE_LABEL[ device ] }だけの値として保存し、PCの表示は変わりません）`;
	}
	serial += 1;
	return {
		id: `c${ serial }`,
		clientIds: nodes.map( ( node ) => node.clientId ),
		target: target.label,
		key,
		property: PROPERTY_LABEL[ key ],
		device,
		before: now.value,
		beforeLabel: describeValue( now.value, tokens ),
		source: now.source,
		sourceLabel: SOURCE_LABEL[ now.source ],
		after,
		afterLabel,
		reason: why,
	};
}

/**
 * Change proposals for an instruction.
 *
 * @param text           Instruction.
 * @param tree           Blocks of the page and the selected block.
 * @param env            Tokens and block capabilities.
 * @param options        Options.
 * @param options.device Device being edited (used when the instruction names none).
 */
export function plan(
	text: string,
	tree: PlainTree,
	env: PlainEnv,
	options: { device?: Device } = {}
): PlainPlan {
	// Without a device in the instruction, the device being edited is meant.
	let device: Device = options.device || 'base';
	const out: PlainPlan = {
		changes: [],
		keeps: [],
		notes: [],
		rest: [],
		device,
	};
	const kept = new Set< PropKey >();
	let last: { target: Target; key: PropKey | null } | null = null;
	const self = tree.nodes[ tree.selected ];
	const parts = clauses( normalize( text ) );

	// Keep clauses apply to the whole instruction, wherever they are.
	const actions: string[] = [];
	for ( const clause of parts ) {
		if ( KEEP.test( clause ) || NEGATED.test( clause ) ) {
			const words = KEEP_WORDS.find( ( [ pattern ] ) =>
				pattern.test( clause )
			);
			if ( words ) {
				for ( const key of words[ 1 ] ) {
					kept.add( key );
				}
				out.keeps.push( `${ words[ 2 ] }は変えません（指示どおり）` );
				continue;
			}
		}
		actions.push( clause );
	}

	for ( const clause of actions ) {
		const named = deviceOf( clause );
		if ( named ) {
			device = named;
			out.device = named;
		}
		const diagnosis = diagnose( clause, tree, env, device );
		if ( diagnosis ) {
			out.changes.push( ...diagnosis.changes );
			out.notes.push( ...diagnosis.notes );
			continue;
		}
		// Only a device ("スマホだけ"): it applies to the following clauses.
		const rest = clause
			.replace( /スマホ|タブレット|PC/g, '' )
			.replace( /だけ|のみ|では|で|の|は|表示|画面|時|とき/g, '' )
			.trim();
		if ( ! rest ) {
			continue;
		}
		const styled = styleClause( clause, tree, env, kept, last?.target );
		if ( styled ) {
			out.changes.push( ...styled.changes );
			out.notes.push( ...styled.notes );
			if ( device !== 'base' && styled.changes.length ) {
				out.notes.push(
					'色と幅の種類はすべての端末に効きます（端末ごとには分けられません）。'
				);
			}
			continue;
		}
		let target = targetOf( clause, tree, env );
		if ( ! target && /カード/.test( clause ) ) {
			out.notes.push(
				'対象のカードまたはカードの並びを選択してください。'
			);
			continue;
		}
		let key = propertyOf( clause, target );
		if ( ! target && last && key ) {
			// "最大720px" after "本文は親幅いっぱい": the same block.
			target = last.target;
		}
		if ( ! target && key && self ) {
			target = { nodes: [ self ], label: titleOf( env, self ) };
		}
		if ( target && ! key && last && last.target === target ) {
			key = last.key;
		}
		if ( target && ! key && target.relation === 'between' ) {
			key = 'gap';
		}
		if ( ! target || ! key ) {
			if ( ! target && /余白/.test( clause ) && self ) {
				const amount = amountOf( clause, 'padding' );
				if ( amount ) {
					out.changes.push(
						...candidates( tree, env, device, amount )
					);
					continue;
				}
			}
			out.rest.push( clause );
			continue;
		}
		if ( key === 'width' && /最大/.test( clause ) ) {
			key = 'maxWidth';
		}
		if ( kept.has( key ) ) {
			out.notes.push(
				`「${ clause }」は「${ PROPERTY_LABEL[ key ] }」を変える指示ですが、変えないよう指定されているため提案しません。`
			);
			continue;
		}
		const amount = amountOf( clause, key );
		if ( ! amount ) {
			out.rest.push( clause );
			continue;
		}
		const change = propose( env, target, key, device, amount );
		if ( change ) {
			out.changes.push( change );
			if ( key === 'height' ) {
				out.notes.push(
					'固定の高さは中身が多いとはみ出します。はみ出しそうなら「最小の高さ」をおすすめします。'
				);
			}
		} else if ( device === 'base' && amount.kind === 'step' ) {
			// The dictionary of quick-fix.ts knows more blocks for simple steps.
			out.rest.push( clause );
		} else {
			out.notes.push(
				`「${ clause }」：${ target.label }の${ PROPERTY_LABEL[ key ] }は、すでにその値か、このブロックでは変えられません。`
			);
		}
		last = { target, key };
	}
	return out;
}

/**
 * "余白を広げて" without saying which: inside (padding), between the children (gap) and
 * outside (margin) are offered as alternatives; the first is chosen.
 *
 * @param tree   Tree.
 * @param env    Environment.
 * @param device Device.
 * @param amount Amount.
 */
function candidates(
	tree: PlainTree,
	env: PlainEnv,
	device: Device,
	amount: Amount
): PlainChange[] {
	const self = tree.nodes[ tree.selected ];
	if ( ! self ) {
		return [];
	}
	const target: Target = { nodes: [ self ], label: titleOf( env, self ) };
	const list: PlainChange[] = [];
	for ( const key of [ 'padding', 'gap', 'margin' ] as PropKey[] ) {
		const change = propose( env, target, key, device, amount );
		if ( change ) {
			list.push( {
				...change,
				group: 'space',
				optional: list.length > 0,
			} );
		}
	}
	return list;
}

/* -------------------------------------------------- colours and widths */

export const COLOR_PROPS: PropKey[] = [
	'textColor',
	'bgColor',
	'buttonColor',
	'buttonTextColor',
	'accentColor',
];

/** Colour words (hiragana, katakana, English, adjective forms) and a typical value. */
const COLOR_WORDS: Array< [ RegExp, string, string ] > = [
	[
		/水色|みずいろ|空色|そらいろ|スカイブルー|ライトブルー|light ?blue|シアン|cyan/i,
		'#4fc3f7',
		'水色',
	],
	[ /黄緑|きみどり|ライム|lime/i, '#9ccc65', '黄緑' ],
	[
		/赤|紅|朱色|あか(?=[くい色字にっぽ])|アカ(?=[くい色字に])|レッド|\bred\b/i,
		'#d32f2f',
		'赤',
	],
	[ /オレンジ|橙|だいだい|\borange\b/i, '#ef6c00', 'オレンジ' ],
	[ /黄色|黄(?=[くい色に])|きいろ|イエロー|\byellow\b/i, '#f9a825', '黄色' ],
	[ /緑|みどり|ミドリ|グリーン|\bgreen\b/i, '#2e7d32', '緑' ],
	[
		/青|紺|あお(?=[くい色字にっぽ])|アオ(?=[くい色字に])|ブルー|ネイビー|\bblue\b|\bnavy\b/i,
		'#1565c0',
		'青',
	],
	[
		/紫|むらさき|パープル|バイオレット|\bpurple\b|\bviolet\b/i,
		'#6a1b9a',
		'紫',
	],
	[ /ピンク|桃色|ももいろ|\bpink\b/i, '#d81b60', 'ピンク' ],
	[ /茶色|茶(?=[くい色に])|ちゃいろ|ブラウン|\bbrown\b/i, '#6d4c41', '茶色' ],
	[ /ベージュ|クリーム色|\bbeige\b/i, '#efe6d2', 'ベージュ' ],
	[ /金色|ゴールド|\bgold\b/i, '#c9a227', '金色' ],
	[ /銀色|シルバー|\bsilver\b/i, '#9e9e9e', '銀色' ],
	[
		/灰色|灰(?=[くい色に])|グレー|グレイ|はいいろ|\bgr[ae]y\b/i,
		'#9e9e9e',
		'グレー',
	],
	[
		/黒|くろ(?=[くい色字にっぽ])|クロ(?=[くい色字に])|ブラック|\bblack\b|濃い色/i,
		'#111111',
		'黒',
	],
	[
		/(?<![面余空告明])白(?!紙)|しろ(?=[くい色字にっぽ])|シロ(?=[くい色字に])|ホワイト|\bwhite\b/i,
		'#ffffff',
		'白',
	],
];

const COLOR_RESET =
	/(色|カラー).*(元に戻|もとに戻|戻して|リセット|なくし|無くし|消し|外し|解除|既定|デフォルト|標準に)|既定の色|デフォルトの色|テーマの色に戻/;

export interface ColorValue {
	/** "slug:accent-1", "#d32f2f", or undefined (back to the theme / the block's default). */
	value: string | undefined;
	label: string;
}

function rgb( hex: string ): [ number, number, number ] | null {
	const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec( hex.trim() );
	if ( ! m ) {
		return null;
	}
	const h =
		m[ 1 ].length === 3
			? m[ 1 ]
					.split( '' )
					.map( ( c ) => c + c )
					.join( '' )
			: m[ 1 ];
	return [ 0, 2, 4 ].map( ( i ) => parseInt( h.slice( i, i + 2 ), 16 ) ) as [
		number,
		number,
		number,
	];
}

function distance( a: string, b: string ): number {
	const x = rgb( a );
	const y = rgb( b );
	if ( ! x || ! y ) {
		return Infinity;
	}
	return (
		( x[ 0 ] - y[ 0 ] ) ** 2 * 0.3 +
		( x[ 1 ] - y[ 1 ] ) ** 2 * 0.59 +
		( x[ 2 ] - y[ 2 ] ) ** 2 * 0.11
	);
}

function hsl( hex: string ): [ number, number, number ] | null {
	const c = rgb( hex );
	if ( ! c ) {
		return null;
	}
	const [ r, g, b ] = c.map( ( v ) => v / 255 );
	const max = Math.max( r, g, b );
	const min = Math.min( r, g, b );
	const l = ( max + min ) / 2;
	const d = max - min;
	if ( ! d ) {
		return [ 0, 0, l ];
	}
	const sat = d / ( 1 - Math.abs( 2 * l - 1 ) );
	let h: number;
	if ( max === r ) {
		h = ( ( g - b ) / d ) % 6;
	} else if ( max === g ) {
		h = ( b - r ) / d + 2;
	} else {
		h = ( r - g ) / d + 4;
	}
	return [ ( h * 60 + 360 ) % 360, sat, l ];
}

/**
 * Whether a palette colour can stand for a colour word: same hue family (within 12°) and
 * similar strength, or both greys of similar lightness. Otherwise the word's own value is used
 * (a red is not replaced by the theme's orange).
 *
 * @param word   Value of the word.
 * @param colour Palette colour.
 */
export function close( word: string, colour: string ): boolean {
	const a = hsl( word );
	const b = hsl( colour );
	if ( ! a || ! b ) {
		return false;
	}
	const grey = ( c: number[] ) =>
		c[ 1 ] < 0.15 || c[ 2 ] > 0.95 || c[ 2 ] < 0.08;
	if ( grey( a ) || grey( b ) ) {
		return grey( a ) && grey( b ) && Math.abs( a[ 2 ] - b[ 2 ] ) < 0.12;
	}
	const hue = Math.min(
		Math.abs( a[ 0 ] - b[ 0 ] ),
		360 - Math.abs( a[ 0 ] - b[ 0 ] )
	);
	return (
		hue <= 12 &&
		Math.abs( a[ 2 ] - b[ 2 ] ) < 0.25 &&
		distance( word, colour ) < 4000
	);
}

/**
 * Colour named in a clause: reset words, a hex code, the theme's accent, a palette colour by
 * name or slug, or a colour word (snapped to a close palette colour).
 *
 * @param clause  Clause.
 * @param palette Theme colours.
 */
export function colorOf(
	clause: string,
	palette: PaletteColor[] = []
): ColorValue | null {
	if ( COLOR_RESET.test( clause ) ) {
		return { value: undefined, label: '元の色（テーマ・ブロックの既定）' };
	}
	const hex = /#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z])/i.exec( clause );
	if ( hex ) {
		return { value: hex[ 0 ].toLowerCase(), label: hex[ 0 ].toLowerCase() };
	}
	const named = ( item: PaletteColor ) => ( {
		value: `slug:${ item.slug }`,
		label: `${ item.name || item.slug }（サイトの配色）`,
	} );
	if (
		/アクセント|メインカラー|メインの色|ブランド(カラー|の色)?|テーマカラー|キーカラー|サイトの色/.test(
			clause
		)
	) {
		const accent =
			palette.find( ( item ) => item.slug === 'accent-1' ) ||
			palette.find( ( item ) => /^accent|primary/.test( item.slug ) );
		if ( accent ) {
			return named( accent );
		}
	}
	const lower = clause.toLowerCase();
	for ( const item of palette ) {
		const name = ( item.name || '' ).toLowerCase();
		if (
			( name.length >= 2 && lower.includes( name ) ) ||
			new RegExp( `(^|[^a-z0-9-])${ item.slug }([^a-z0-9-]|$)` ).test(
				lower
			)
		) {
			return named( item );
		}
	}
	const word = COLOR_WORDS.find( ( [ pattern ] ) => pattern.test( clause ) );
	if ( ! word ) {
		return null;
	}
	let best: PaletteColor | undefined;
	let gap = Infinity;
	for ( const item of palette ) {
		const d = distance( item.color, word[ 1 ] );
		if ( d < gap && close( word[ 1 ], item.color ) ) {
			gap = d;
			best = item;
		}
	}
	if ( best ) {
		return named( best );
	}
	return { value: word[ 1 ], label: `${ word[ 2 ] }（${ word[ 1 ] }）` };
}

/** Own colour attributes of blocks without core's colour setting. */
const OWN_COLOR: Partial< Record< PropKey, string[] > > = {
	textColor: [ 'textColor' ],
	bgColor: [ 'overlayColor', 'mediaBg', 'frameBg' ],
	buttonColor: [ 'buttonColor' ],
	buttonTextColor: [ 'buttonTextColor' ],
	accentColor: [ 'accentColor', 'lineColor', 'markerColor', 'color' ],
};

function info( env: PlainEnv, name: string ): BlockInfo {
	return env.blockInfo?.( name ) || {};
}

/**
 * Where a colour of a block is stored: core's colour setting (palette slug or custom value),
 * or the block's own attribute (a CSS colour).
 *
 * @param env  Environment.
 * @param node Block.
 * @param key  Colour property.
 */
export function colorPlace(
	env: PlainEnv,
	node: PlainNode,
	key: PropKey
):
	| { mode: 'core'; part: 'text' | 'background' }
	| { mode: 'attr'; attr: string }
	| null {
	const block = info( env, node.name );
	const color = block.color || {};
	// A standard button: its colour is the background, its text colour the text.
	let wanted = key;
	if ( node.name === 'core/button' ) {
		wanted =
			( { buttonColor: 'bgColor', buttonTextColor: 'textColor' }[
				key as string
			] as PropKey ) || key;
	}
	if ( wanted === 'textColor' && color.text ) {
		return { mode: 'core', part: 'text' };
	}
	if ( wanted === 'bgColor' && color.background ) {
		return { mode: 'core', part: 'background' };
	}
	if ( ! node.name.startsWith( 'core/' ) ) {
		const attrs = block.attributes || {};
		const own = ( OWN_COLOR[ wanted ] || [] ).find(
			( attr ) =>
				attrs[ attr ] &&
				( attrs[ attr ].type === 'string' ||
					attrs[ attr ].type === undefined ) &&
				( attr !== 'color' || node.name === 'neco/shape' )
		);
		if ( own ) {
			return { mode: 'attr', attr: own };
		}
	}
	return null;
}

function paletteHex( env: PlainEnv, slug: string ): string {
	const item = env.palette?.find( ( entry ) => entry.slug === slug );
	return item && /^#/.test( item.color )
		? item.color
		: `var(--wp--preset--color--${ slug })`;
}

function writeColor(
	env: PlainEnv,
	node: PlainNode,
	key: PropKey,
	value: string | undefined
): Record< string, unknown > {
	const place = colorPlace( env, node, key );
	if ( ! place ) {
		return {};
	}
	const slug = value?.startsWith( 'slug:' ) ? value.slice( 5 ) : undefined;
	if ( place.mode === 'attr' ) {
		// Own attributes hold a CSS colour; removing the value brings back the block's default.
		return { [ place.attr ]: slug ? paletteHex( env, slug ) : value };
	}
	const attr = place.part === 'text' ? 'textColor' : 'backgroundColor';
	const style = put(
		node.attributes.style,
		[ 'color', place.part ],
		slug ? undefined : value
	);
	return {
		[ attr ]: slug,
		style: Object.keys( style ).length ? style : undefined,
	};
}

function colorNow(
	env: PlainEnv,
	node: PlainNode,
	key: PropKey
): { value: string | undefined; label: string; source: Source } {
	const place = colorPlace( env, node, key );
	const a = node.attributes;
	if ( place?.mode === 'attr' ) {
		const own = a[ place.attr ];
		const fallback = info( env, node.name ).attributes?.[ place.attr ]
			?.default;
		const value =
			typeof own === 'string' && own
				? own
				: ( fallback as string | undefined );
		return {
			value,
			label: value || '指定なし',
			source: own ? 'own' : 'site',
		};
	}
	if ( place?.mode === 'core' ) {
		const slug = place.part === 'text' ? a.textColor : a.backgroundColor;
		if ( slug ) {
			const item = env.palette?.find( ( entry ) => entry.slug === slug );
			return {
				value: `slug:${ slug }`,
				label: item?.name || slug,
				source: 'own',
			};
		}
		const custom = a.style?.color?.[ place.part ];
		if ( custom ) {
			return { value: custom, label: custom, source: 'own' };
		}
	}
	return {
		value: undefined,
		label: '指定なし（テーマの色）',
		source: 'site',
	};
}

/**
 * Which colour a clause is about.
 * @param clause
 */
function colorProperty( clause: string ): PropKey {
	if ( /ボタン/.test( clause ) ) {
		return /ボタン(の)?(文字|字|テキスト|ラベル)/.test( clause )
			? 'buttonTextColor'
			: 'buttonColor';
	}
	if (
		/背景|地の色|地色|下地|バック|塗りつぶ|面の色|ベース(の)?色|帯の色|オーバーレイ|かぶせる色/.test(
			clause
		)
	) {
		return 'bgColor';
	}
	if ( /(下)?線|ライン|キーカラー(を|に|は)|マーカー|飾り/.test( clause ) ) {
		return 'accentColor';
	}
	return 'textColor';
}

/**
 * Colour or width-kind instructions ("文字を赤くして", "背景を白に", "全幅表示にして").
 *
 * @param clause Clause.
 * @param tree   Tree.
 * @param env    Environment.
 * @param kept   Properties the instruction asked to keep.
 * @param last   Target of the previous clause.
 */
function styleClause(
	clause: string,
	tree: PlainTree,
	env: PlainEnv,
	kept: Set< PropKey >,
	last?: Target
): { changes: PlainChange[]; notes: string[] } | null {
	const width = alignOf( clause );
	if ( width ) {
		return alignClause( clause, width, tree, env, kept );
	}
	if (
		/影|シャドウ|枠線|ボーダー|グラデーション|透明|不透明/.test( clause )
	) {
		return null;
	}
	const colour = colorOf( clause, env.palette );
	if ( ! colour ) {
		return null;
	}
	const self = tree.nodes[ tree.selected ];
	if ( ! self ) {
		return null;
	}
	const key = colorProperty( clause );
	if ( kept.has( key ) ) {
		return {
			changes: [],
			notes: [
				`「${ clause }」は色を変える指示ですが、変えないよう指定されているため提案しません。`,
			],
		};
	}
	// Target: a named part ("見出しを赤く"), the previous clause's block, or the selection.
	let target = targetOf( clause, tree, env ) ||
		last || {
			nodes: [ self ],
			label: titleOf( env, self ),
		};
	if ( key === 'buttonColor' || key === 'buttonTextColor' ) {
		const own = target.nodes.filter( ( node ) =>
			colorPlace( env, node, key )
		);
		if ( ! own.length ) {
			const scope = target.nodes[ 0 ];
			const buttons = descendants( tree, scope.clientId ).filter(
				( node ) => node.name === 'core/button'
			);
			if ( buttons.length ) {
				target = {
					nodes: buttons,
					label:
						buttons.length > 1
							? `ボタン（${ buttons.length }個）`
							: 'ボタン',
				};
			}
		}
	}
	let nodes = target.nodes.filter( ( node ) => colorPlace( env, node, key ) );
	let label = target.label;
	let reason = REASON[ key ];
	if ( ! nodes.length && key === 'textColor' ) {
		// A block without a text colour of its own: its text blocks get the colour.
		// The outermost inner blocks that have a text colour (a slide, a group, or the text
		// blocks themselves); the text inside them inherits it.
		const inner: PlainNode[] = [];
		const walk = ( id: string ) => {
			for ( const childId of tree.nodes[ id ]?.children || [] ) {
				const child = tree.nodes[ childId ];
				if ( ! child ) {
					continue;
				}
				if ( colorPlace( env, child, key ) ) {
					inner.push( child );
				} else {
					walk( childId );
				}
			}
		};
		target.nodes.forEach( ( node ) => walk( node.clientId ) );
		if ( inner.length ) {
			nodes = inner;
			label = `${ target.label }の中（${ inner.length }ブロック）`;
			reason = `${ target.label }には文字の色の設定が無いため、中のブロックの文字の色を変えます（その中の文字にも引き継がれます）。`;
		}
	}
	if ( ! nodes.length ) {
		return {
			changes: [],
			notes: [
				`「${ clause }」：${ target.label }では${ PROPERTY_LABEL[ key ] }を変えられません。`,
			],
		};
	}
	const now = colorNow( env, nodes[ 0 ], key );
	if ( now.value === colour.value && colour.value !== undefined ) {
		return {
			changes: [],
			notes: [
				`「${ clause }」：${ label }の${ PROPERTY_LABEL[ key ] }はすでにその色です。`,
			],
		};
	}
	serial += 1;
	return {
		changes: [
			{
				id: `c${ serial }`,
				clientIds: nodes.map( ( node ) => node.clientId ),
				target: label,
				key,
				property: PROPERTY_LABEL[ key ],
				device: 'base',
				before: now.value,
				beforeLabel: now.label,
				source: now.source,
				sourceLabel: SOURCE_LABEL[ now.source ],
				after: colour.value,
				afterLabel: colour.label,
				reason,
			},
		],
		notes: [],
	};
}

/* ----- width kind (align) ----- */

/**
 * Width kind named in a clause: "full" (全幅), "wide" (幅広), "none" (標準の幅).
 *
 * @param clause Clause.
 */
export function alignOf( clause: string ): 'full' | 'wide' | 'none' | null {
	// "画面幅の半分" is a width, not a width kind.
	if (
		/\d|半分|分の|割/.test( clause ) &&
		! /全幅|フル|端から端/.test( clause )
	) {
		return null;
	}
	if (
		/(全幅|フル幅|フルワイド|ワイド|幅広)(表示)?(を|は)?(やめ|解除|外|戻|なし|オフ|にしない)|通常の幅|標準の幅|普通の幅|本文(と同じ|の)幅|コンテンツ(の)?幅|元の幅|もとの幅|中央の幅/.test(
			clause
		)
	) {
		return 'none';
	}
	if (
		/全幅|フル幅|フルワイド|全画面幅|画面幅|画面の(横)?幅(いっぱい|全体|全部)?|ブラウザ(の)?幅|ウインドウ幅|ウィンドウ幅|横幅いっぱい|横いっぱい|左右いっぱい|端から端|端まで|ぶち抜き|フルブリード|full ?width|full ?bleed|alignfull/i.test(
			clause
		)
	) {
		return 'full';
	}
	if ( /幅広|ワイド|広い幅|広めの幅|\bwide\b|alignwide/i.test( clause ) ) {
		return 'wide';
	}
	return null;
}

function alignOptions( env: PlainEnv, node: PlainNode ): string[] {
	const support = info( env, node.name ).align;
	if ( support === true ) {
		return [ 'wide', 'full' ];
	}
	if ( Array.isArray( support ) ) {
		return support.filter( ( item ) => item === 'wide' || item === 'full' );
	}
	return [];
}

const ALIGN_LABEL: Record< string, string > = {
	full: '全幅（画面の端から端まで）',
	wide: '幅広',
	none: '標準の幅（本文と同じ）',
};

function alignClause(
	clause: string,
	width: 'full' | 'wide' | 'none',
	tree: PlainTree,
	env: PlainEnv,
	kept: Set< PropKey >
): { changes: PlainChange[]; notes: string[] } | null {
	const self = tree.nodes[ tree.selected ];
	if ( ! self ) {
		return null;
	}
	if ( kept.has( 'align' ) ) {
		return {
			changes: [],
			notes: [
				`「${ clause }」は幅の種類を変える指示ですが、変えないよう指定されているため提案しません。`,
			],
		};
	}
	const named = targetOf( clause, tree, env );
	const start = named?.nodes[ 0 ] || self;
	const fits = ( node: PlainNode ) =>
		width === 'none'
			? Boolean( node.attributes.align ) &&
			  alignOptions( env, node ).length > 0
			: alignOptions( env, node ).includes( width );
	// The block itself, else the nearest outer block that can take this width.
	const chain = [ start, ...ancestors( tree, start.clientId ) ];
	const node = chain.find( fits );
	if ( ! node ) {
		// "横幅いっぱい" on a block without width kinds: as wide as its parent instead.
		if ( width === 'full' && supportsProperty( env, start, 'width' ) ) {
			const change = propose(
				env,
				{
					nodes: [ start ],
					label: named?.label || titleOf( env, start ),
				},
				'width',
				'base',
				{ kind: 'value', value: '100%' },
				'このブロックは全幅（画面の端から端）にはできないため、親の幅いっぱいに広げます。端から端まで広げたいときは、外側のグループやセクションを全幅にします。'
			);
			if ( change ) {
				return { changes: [ change ], notes: [] };
			}
		}
		return {
			changes: [],
			notes: [
				width === 'none'
					? `「${ clause }」：すでに標準の幅です。`
					: `「${ clause }」：このブロックとその外側には「${ ALIGN_LABEL[ width ] }」の設定がありません。グループやカバーなど幅を選べるブロックで囲んでください。`,
			],
		};
	}
	const before = ( node.attributes.align as string ) || 'none';
	if ( before === width ) {
		return {
			changes: [],
			notes: [ `「${ clause }」：すでに${ ALIGN_LABEL[ width ] }です。` ],
		};
	}
	const outer = node !== start;
	serial += 1;
	return {
		changes: [
			{
				id: `c${ serial }`,
				clientIds: [ node.clientId ],
				target: outer
					? `外側の${ titleOf( env, node ) }`
					: named?.label || titleOf( env, node ),
				key: 'align',
				property: PROPERTY_LABEL.align,
				device: 'base',
				before: before === 'none' ? undefined : before,
				beforeLabel: ALIGN_LABEL[ before ] || before,
				source: node.attributes.align ? 'own' : 'site',
				sourceLabel:
					SOURCE_LABEL[ node.attributes.align ? 'own' : 'site' ],
				after: width === 'none' ? undefined : width,
				afterLabel: ALIGN_LABEL[ width ],
				reason: outer
					? `選んだブロックは${
							ALIGN_LABEL[ width ]
					  }にできないため、それを囲む${ titleOf( env, node ) }を${
							ALIGN_LABEL[ width ]
					  }にします。`
					: REASON.align,
			},
		],
		notes: [],
	};
}

/* ---------------------------------------------------------- diagnosis */

const ACTION_TEXT =
	/予約|申し?込|問い?合わ?せ|お問合せ|購入|注文|相談|来店|電話|reserve|book|contact/i;

function textOf( node: PlainNode ): string {
	return String(
		node.attributes.text || node.attributes.content || ''
	).replace( /<[^>]+>/g, '' );
}

/**
 * Questions such as "スマホで予約ボタンが見つけやすいか": the page is checked and the
 * findings come back as proposals with their reasons (works without AI).
 *
 * @param clause Clause.
 * @param tree   Tree.
 * @param env    Environment.
 * @param device Device.
 */
export function diagnose(
	clause: string,
	tree: PlainTree,
	env: PlainEnv,
	device: Device
): { changes: PlainChange[]; notes: string[] } | null {
	if (
		! /ボタン/.test( clause ) ||
		! /(見つけ|わかり|分かり|目立|押し)(やす|にく)|見つか|か$|かな|かどうか|大丈夫|チェック|確認|診断/.test(
			clause
		)
	) {
		return null;
	}
	const all = Object.values( tree.nodes );
	const buttons = all.filter(
		( node ) =>
			node.name === 'core/button' && ACTION_TEXT.test( textOf( node ) )
	);
	const notes: string[] = [];
	const changes: PlainChange[] = [];
	if ( ! buttons.length ) {
		notes.push(
			'予約・問い合わせのボタンが見つかりませんでした。ボタンの文字に「予約」「お問い合わせ」などの行動を書くと、迷わず押せます。'
		);
		return { changes, notes };
	}
	const rootOf = ( node: PlainNode ) => {
		const chain = [ node, ...ancestors( tree, node.clientId ) ];
		return chain[ chain.length - 1 ].clientId;
	};
	const first = Math.min(
		...buttons.map( ( node ) => tree.roots.indexOf( rootOf( node ) ) )
	);
	const where = device === 'base' ? '' : `${ DEVICE_LABEL[ device ] }では`;
	if ( first > 1 ) {
		notes.push(
			`${ where }最初の予約ボタンは上から${
				first + 1
			}番目のまとまりにあります。最初の画面（ヒーロー）にも同じボタンを置くと、スクロールせずに見つかります。`
		);
	} else {
		notes.push(
			`最初の画面の近く（上から${
				first + 1
			}番目のまとまり）に予約ボタンがあります。位置は問題ありません。`
		);
	}
	serial += 1;
	const quiet = buttons.filter( ( node ) =>
		/is-style-(outline|neco-text)/.test( className( node ) )
	);
	if ( quiet.length ) {
		changes.push( {
			id: `c${ serial }`,
			clientIds: quiet.map( ( node ) => node.clientId ),
			target: `予約ボタン（${ quiet.length }個）`,
			key: 'buttonStyle',
			property: PROPERTY_LABEL.buttonStyle,
			device: 'base',
			before: 'outline',
			beforeLabel: '枠線だけ／文字だけ',
			source: 'own',
			sourceLabel: SOURCE_LABEL.own,
			after: 'fill',
			afterLabel: '塗りつぶし',
			reason: '枠線や文字だけのボタンは背景に溶けやすく、スマホの小さな画面では見落とされがちです。いちばん押してほしいボタンは塗りつぶしにします。',
		} );
	}
	const small = buttons.filter( ( node ) => {
		const now = effective(
			env,
			node,
			'fontSize',
			device === 'base' ? 'mobile' : device
		);
		const px = toPx( now.value, env.fontSizes );
		return px !== undefined && px < 16;
	} );
	if ( small.length ) {
		const change = propose(
			env,
			{ nodes: small, label: `予約ボタン（${ small.length }個）` },
			'fontSize',
			'mobile',
			{ kind: 'step', steps: 1 },
			'スマホでは16px未満の文字は読みにくく、指で押す的も小さくなります。'
		);
		if ( change ) {
			changes.push( change );
		}
	}
	if ( ! changes.length ) {
		notes.push(
			'予約ボタンの見た目（塗りつぶし・文字の大きさ）は見つけやすい状態です。'
		);
	}
	return { changes, notes };
}

/* ------------------------------------------------------------ applying */

/**
 * Attribute changes per block for the chosen proposals, replayed in order on the current
 * attributes (an unchecked proposal leaves nothing behind).
 *
 * @param changes Chosen proposals.
 * @param tree    Tree with the current attributes.
 * @param env     Environment.
 */
export function patches(
	changes: PlainChange[],
	tree: PlainTree,
	env: PlainEnv
): Record< string, Record< string, unknown > > {
	const out: Record< string, Record< string, unknown > > = {};
	const current: Record< string, Record< string, any > > = {};
	for ( const change of changes ) {
		for ( const id of change.clientIds ) {
			const node = tree.nodes[ id ];
			if ( ! node ) {
				continue;
			}
			const attributes = current[ id ] || node.attributes;
			const patch = writeValue(
				env,
				{ ...node, attributes },
				change.key,
				change.device,
				change.after
			);
			current[ id ] = { ...attributes, ...patch };
			out[ id ] = { ...( out[ id ] || {} ), ...patch };
		}
	}
	return out;
}

/**
 * CSS shown with "CSSで見る": what the proposal means on the page.
 *
 * @param change Proposal.
 * @param tokens Spacing / font tokens.
 */
export function cssOf( change: PlainChange, tokens: SizeToken[] ): string {
	const property: Record< PropKey, string > = {
		gap: 'gap',
		padding: 'padding',
		margin: 'margin-block',
		minHeight: 'min-height',
		height: 'height',
		width: 'width',
		maxWidth: 'max-width',
		fontSize: 'font-size',
		buttonStyle: 'background',
		textColor: 'color',
		bgColor: 'background-color',
		buttonColor: 'background-color',
		buttonTextColor: 'color',
		accentColor: '--neco-h-accent',
		align: 'width',
	};
	const value = ( raw: string | undefined ) => {
		if ( change.key === 'align' ) {
			return (
				{
					full: '100vw /* alignfull：画面の端から端まで */',
					wide: 'var(--wp--style--global--wide-size) /* alignwide */',
				}[ raw || '' ] ||
				'var(--wp--style--global--content-size) /* 標準の幅 */'
			);
		}
		if ( raw?.startsWith( 'slug:' ) ) {
			return `var(--wp--preset--color--${ raw.slice( 5 ) })`;
		}
		if ( COLOR_PROPS.includes( change.key ) ) {
			return raw ?? 'unset /* テーマの色 */';
		}
		const slug = tokenSlug( raw );
		if ( slug ) {
			const token = tokens.find( ( item ) => item.slug === slug );
			const kind = /font-size/.test( raw || '' )
				? 'font-size'
				: 'spacing';
			return `var(--wp--preset--${ kind }--${ slug })${
				token ? ` /* ${ Math.round( token.px ) }px */` : ''
			}`;
		}
		return raw ?? 'unset /* 個別指定なし */';
	};
	const rule = `${ property[ change.key ] }: ${ value( change.after ) };`;
	if ( change.device === 'base' ) {
		return `.block { ${ rule } }`;
	}
	const query =
		change.device === 'mobile'
			? '(max-width: 781px)'
			: '(max-width: 1023px)';
	return `@media ${ query } {\n  .block { ${ rule } }\n}`;
}
