/**
 * ヘッダー・フッタースタジオ — what each panel shows. One line per setting; the field
 * component draws it from its type.
 */
import { getAt, type Tree } from './model.ts';
import { ENTRANCE_LIST } from './entrances.ts';

export type Option = [ string, string ];
export type Field = {
	path: string;
	label: string;
	type:
		| 'range'
		| 'color'
		| 'select'
		| 'toggle'
		| 'text'
		| 'textarea'
		| 'media'
		| 'gradient'
		| 'link'
		| 'menu'
		| 'groups'
		| 'sns'
		| 'tabs'
		| 'buttons'
		| 'entrance'
		| 'shape'
		| 'heading';
	options?: Option[];
	min?: number;
	max?: number;
	step?: number;
	unit?: string;
	help?: string;
	/** A gradient that may be empty (off). */
	optional?: boolean;
	when?: ( s: Tree ) => boolean;
};
export type Section = {
	id: string;
	title: string;
	icon?: string;
	fields: Field[];
	open?: boolean;
};

const is =
	( path: string, ...values: unknown[] ) =>
	( s: Tree ) =>
		values.includes( getAt( s, path ) );
const not =
	( path: string, ...values: unknown[] ) =>
	( s: Tree ) =>
		! values.includes( getAt( s, path ) );
const on = ( path: string ) => ( s: Tree ) => !! getAt( s, path );
const hasPattern = ( s: Tree ) =>
	getAt( s, 'header.hero.show' ) !== 'none' &&
	getAt( s, 'header.hero.pattern' ) !== 'none';

const WIDTH: Option[] = [
	[ 'full', '画面いっぱい' ],
	[ 'wide', '幅広（サイトの幅広サイズ）' ],
	[ 'content', '本文の幅' ],
];
const SHADOW: Option[] = [
	[ 'none', 'なし' ],
	[ 'soft', 'うすく' ],
	[ 'strong', 'はっきり' ],
];
const TONE: Option[] = [
	[ 'original', 'そのまま' ],
	[ 'white', '白一色' ],
	[ 'black', '黒一色' ],
];
/** Entrances of the standard editor, in groups for the select (see fields.tsx). */
export const ENTRANCES: Option[] = ENTRANCE_LIST;
const GROUPS: Array< [ string, RegExp ] > = [
	[ 'フェード・移動', /^(fade|slide|light-speed|skew)/ ],
	[ 'ズーム・拡大縮小', /^(zoom|puff|scale|focus)/ ],
	[ 'ぼかし・ガラス', /^(blur|glass)/ ],
	[ '回転・3D', /^(rotate|flip|swing|door|spiral|roll)/ ],
	[
		'弾む・ゴム',
		/^(bounce|elastic|back|jelly|spring|rubber|pop|drop|jack)/,
	],
	[ '切り抜き・ワイプ', /^(clip|wipe|mask|unfold)/ ],
	[ '文字', /^(spacing|tracking)/ ],
];
/**
 * Group of an entrance (for the select).
 * @param name
 */
export const entranceGroup = ( name: string ): string =>
	GROUPS.find( ( [ , re ] ) => re.test( name ) )?.[ 0 ] || 'そのほか';
export const ENTRANCE_GROUPS = [ ...GROUPS.map( ( [ g ] ) => g ), 'そのほか' ];

const SEPARATOR: Option[] = [
	[ 'none', 'なし' ],
	[ 'line', '縦線 |' ],
	[ 'slash', 'スラッシュ /' ],
	[ 'dot', '点 •' ],
];
const ALIGN3: Option[] = [
	[ 'left', '左' ],
	[ 'center', '中央' ],
	[ 'right', '右' ],
];
const WEIGHT: Option[] = [
	[ '300', '細い (300)' ],
	[ '400', '標準 (400)' ],
	[ '500', 'やや太い (500)' ],
	[ '600', '太め (600)' ],
	[ '700', '太字 (700)' ],
	[ '800', '極太 (800)' ],
];

export const HEADER: Section[] = [
	{
		id: 'bar',
		title: 'ヘッダーバー（形・色）',
		open: true,
		fields: [
			{
				path: 'header.layout',
				label: '並び方',
				type: 'buttons',
				options: [
					[ 'logo-left', 'ロゴ左' ],
					[ 'logo-center', 'ロゴ中央' ],
					[ 'logo-right', 'ロゴ右' ],
					[ 'logo-center-stack', 'ロゴ中央＋下段メニュー' ],
				],
			},
			{
				path: 'header.width',
				label: '中身の幅',
				type: 'select',
				options: WIDTH,
			},
			{
				path: 'header.height',
				label: '高さ（PC）',
				type: 'range',
				min: 40,
				max: 240,
				unit: 'px',
			},
			{
				path: 'header.heightMobile',
				label: '高さ（スマホ）',
				type: 'range',
				min: 40,
				max: 160,
				unit: 'px',
			},
			{
				path: 'header.paddingX',
				label: '左右の余白',
				type: 'range',
				min: 0,
				max: 120,
				unit: 'px',
			},
			{ path: 'header.bg', label: '背景色', type: 'color' },
			{
				path: 'header.bgOpacity',
				label: '背景の不透明度',
				type: 'range',
				min: 0,
				max: 100,
				unit: '%',
			},
			{
				path: 'header.blur',
				label: '背景のぼかし（すりガラス）',
				type: 'range',
				min: 0,
				max: 40,
				unit: 'px',
				help: '背景を半透明にすると、後ろがぼけて見えます。',
			},
			{ path: 'header.text', label: '文字色', type: 'color' },
			{
				path: '',
				label: 'スクロールした後の色',
				type: 'heading',
				help: 'ページを下に進めると（「スクロールしたとき」の「見た目が変わる位置」より下）、ヘッダーバーはここの色に変わります。ここを触っている間は、プレビューもスクロールした後の見た目になります。',
			},
			{
				path: 'header.scroll.scrolledBg',
				label: 'スクロールした後の背景色',
				type: 'color',
				help: '空のときは上の背景色のままです。',
			},
			{
				path: 'header.scroll.scrolledBgOpacity',
				label: 'スクロールした後の背景の不透明度',
				type: 'range',
				min: 0,
				max: 100,
				unit: '%',
			},
			{
				path: 'header.scroll.scrolledText',
				label: 'スクロールした後の文字色',
				type: 'color',
				help: '空のときは上の文字色のままです。',
			},
			{
				path: 'header.scroll.scrolledShadow',
				label: 'スクロールした後の影',
				type: 'select',
				options: SHADOW,
			},
			{ path: '', label: 'ヘッダーバーの形', type: 'heading' },
			{ path: 'header.border', label: '下に罫線を引く', type: 'toggle' },
			{
				path: 'header.borderColor',
				label: '罫線の色',
				type: 'color',
				when: on( 'header.border' ),
			},
			{
				path: 'header.shadow',
				label: '影',
				type: 'select',
				options: SHADOW,
			},
			{
				path: 'header.overlayHero',
				label: 'ページタイトルエリアに重ねる（透明ヘッダー）',
				type: 'toggle',
				help: 'オンにすると、ページ上部ではヘッダーの背景が透明になり、ページタイトルエリアの上に重なります。スクロールすると「スクロール時」の色に変わります。',
			},
			{
				path: 'header.overlayBlockHero',
				label: 'ページの先頭がヒーローブロックなら重ねる',
				type: 'toggle',
				help: 'ページタイトルエリアを出さないページで、本文の最初のブロックが「WP-NECO ヒーロー」か「カバー」なら、ヘッダーを透明にしてその上に重ねます。タイトルが本文の上に出るテンプレートでは重ねません。',
			},
			{
				path: 'header.overlayText',
				label: '重なっているときの文字色',
				type: 'color',
				when: ( s ) =>
					on( 'header.overlayHero' )( s ) ||
					on( 'header.overlayBlockHero' )( s ),
			},
			{
				path: 'header.barAnimation',
				label: 'ページを開いたときのバーの登場',
				type: 'entrance',
			},
		],
	},
	{
		id: 'logo',
		title: 'サイトロゴ',
		fields: [
			{
				path: 'header.logo.source',
				label: 'ロゴ',
				type: 'select',
				options: [
					[ 'site', 'サイトのロゴ（外観で設定したもの）' ],
					[ 'custom', '画像を選ぶ' ],
					[ 'text', 'サイト名を文字で' ],
				],
			},
			{
				path: 'header.logo.url',
				label: 'ロゴ画像',
				type: 'media',
				when: is( 'header.logo.source', 'custom' ),
			},
			{
				path: 'header.logo.width',
				label: 'ロゴの幅（PC）',
				type: 'range',
				min: 20,
				max: 600,
				unit: 'px',
			},
			{
				path: 'header.logo.widthMobile',
				label: 'ロゴの幅（スマホ）',
				type: 'range',
				min: 20,
				max: 400,
				unit: 'px',
			},
			{
				path: 'header.logo.textSize',
				label: 'サイト名の文字サイズ',
				type: 'range',
				min: 10,
				max: 60,
				unit: 'px',
				help: 'ロゴ画像がないときに使います。',
			},
			{
				path: 'header.logo.tone',
				label: 'ロゴの色',
				type: 'buttons',
				options: TONE,
				help: '白一色・黒一色は、画像の形はそのままで色だけをそろえます。',
			},
			{
				path: 'header.logo.toneOverlay',
				label: 'ページタイトルエリアやヒーローに重なっているときのロゴの色',
				type: 'buttons',
				options: TONE,
				when: ( s ) =>
					on( 'header.overlayHero' )( s ) ||
					on( 'header.overlayBlockHero' )( s ),
			},
			{
				path: 'header.logo.overlayUrl',
				label: '重なっているときに使う別のロゴ画像',
				type: 'media',
				help: '白抜きのロゴなど。選ぶと、重なっている間（スクロールする前）だけこの画像をそのまま表示します。',
				when: ( s ) =>
					on( 'header.overlayHero' )( s ) ||
					on( 'header.overlayBlockHero' )( s ),
			},
			{
				path: 'header.logo.showTagline',
				label: 'キャッチフレーズも表示',
				type: 'toggle',
			},
		],
	},
	{
		id: 'menu',
		title: 'ヘッダーメニュー',
		fields: [
			{
				path: 'header.menu.items',
				label: 'メニューの項目',
				type: 'menu',
			},
			{
				path: 'header.menu.position',
				label: 'メニューの位置',
				type: 'buttons',
				options: [
					[ 'left', '左寄せ' ],
					[ 'center', '中央' ],
					[ 'right', '右寄せ' ],
				],
			},
			{
				path: 'header.menu.fontSize',
				label: '文字サイズ',
				type: 'range',
				min: 10,
				max: 32,
				unit: 'px',
			},
			{
				path: 'header.menu.weight',
				label: '文字の太さ',
				type: 'select',
				options: WEIGHT,
			},
			{
				path: 'header.menu.letterSpacing',
				label: '字間',
				type: 'range',
				min: 0,
				max: 0.5,
				step: 0.01,
				unit: 'em',
			},
			{
				path: 'header.menu.gap',
				label: '項目の間隔',
				type: 'range',
				min: 0,
				max: 80,
				unit: 'px',
			},
			{
				path: 'header.menu.uppercase',
				label: '英字を大文字にする',
				type: 'toggle',
			},
			{
				path: 'header.menu.separator',
				label: '項目の区切り',
				type: 'select',
				options: SEPARATOR,
			},
			{
				path: 'header.menu.shape',
				label: '項目の形（罫線）',
				type: 'buttons',
				options: [
					[ 'none', 'なし' ],
					[ 'underline', '下線' ],
					[ 'box', '四角の枠' ],
					[ 'pill', '丸い枠' ],
				],
			},
			{
				path: 'header.menu.borderWidth',
				label: '罫線の太さ',
				type: 'range',
				min: 0,
				max: 6,
				unit: 'px',
				when: not( 'header.menu.shape', 'none' ),
			},
			{
				path: 'header.menu.radius',
				label: '角の丸み',
				type: 'range',
				min: 0,
				max: 40,
				unit: 'px',
				when: ( s ) =>
					getAt( s, 'header.menu.shape' ) === 'box' ||
					[ 'fill', 'box' ].includes(
						getAt( s, 'header.menu.hover' )
					),
			},
			{
				path: 'header.menu.hover',
				label: 'マウスを乗せたときの動き',
				type: 'select',
				options: [
					[ 'none', 'なし' ],
					[ 'underline', '下線が左から伸びる' ],
					[ 'underline-center', '下線が中央から広がる' ],
					[ 'overline', '上線が伸びる' ],
					[ 'fade', 'ほかの項目がうすくなる' ],
					[ 'color', '文字色が変わる' ],
					[ 'lift', '少し浮き上がる' ],
					[ 'fill', '背景がうっすら塗られる' ],
					[ 'box', '枠が出る' ],
					[ 'flip', '文字が下から入れ替わる' ],
				],
			},
			{
				path: 'header.menu.hoverColor',
				label: '動きの色',
				type: 'color',
				help: '空のときは文字と同じ色（「文字色が変わる」はアクセント色）。',
				when: not( 'header.menu.hover', 'none', 'fade', 'lift' ),
			},
			{
				path: 'header.menu.activeMark',
				label: '表示中のページに下線の印',
				type: 'toggle',
			},
			{
				path: 'header.menu.dropdown',
				label: 'サブメニューの出方',
				type: 'select',
				options: [
					[ 'fade', 'ふわっと' ],
					[ 'slide', '下からすっと' ],
					[ 'scale', '広がる' ],
				],
			},
			{
				path: 'header.menu.dropdownBg',
				label: 'サブメニューの背景色',
				type: 'color',
			},
			{
				path: 'header.menu.dropdownText',
				label: 'サブメニューの文字色',
				type: 'color',
			},
		],
	},
	{
		id: 'tools',
		title: 'ボタン・検索・言語・SNS',
		fields: [
			{
				path: 'header.cta.show',
				label: 'ボタンを置く（お問い合わせなど）',
				type: 'toggle',
			},
			{
				path: 'header.cta.label',
				label: 'ボタンの文字',
				type: 'text',
				when: on( 'header.cta.show' ),
			},
			{
				path: 'header.cta.url',
				label: 'ボタンのリンク先',
				type: 'link',
				when: on( 'header.cta.show' ),
			},
			{
				path: 'header.cta.style',
				label: 'ボタンの形',
				type: 'buttons',
				options: [
					[ 'fill', '塗り' ],
					[ 'outline', '枠線' ],
					[ 'text', '文字だけ' ],
				],
				when: on( 'header.cta.show' ),
			},
			{
				path: 'header.cta.bg',
				label: 'ボタンの色',
				type: 'color',
				help: '「塗り」では背景、「枠線」では枠の色です。空のときはヘッダーの文字色に合わせます。',
				when: on( 'header.cta.show' ),
			},
			{
				path: 'header.cta.color',
				label: 'ボタンの文字色',
				type: 'color',
				help: '空のとき、「塗り」は白、「枠線」「文字だけ」はヘッダーの文字色（スクロールした後はその文字色）に合わせます。',
				when: on( 'header.cta.show' ),
			},
			{
				path: 'header.cta.radius',
				label: 'ボタンの角の丸み',
				type: 'range',
				min: 0,
				max: 40,
				unit: 'px',
				when: on( 'header.cta.show' ),
			},
			{
				path: 'header.search',
				label: 'サイト内検索を置く',
				type: 'toggle',
			},
			{
				path: 'header.searchStyle',
				label: '検索の形',
				type: 'buttons',
				options: [
					[ 'field', '入力欄' ],
					[ 'icon', 'アイコン（押すと全画面で検索）' ],
				],
				when: on( 'header.search' ),
			},
			{
				path: 'header.language',
				label: '言語の切り替えを置く',
				type: 'toggle',
				help: '多言語化（Polylang）で2つ以上の言語があるときに表示されます。スマホのメニューにも言語の一覧が入ります。',
			},
			{
				path: 'header.langStyle',
				label: '言語の切り替えの見た目',
				type: 'select',
				options: [
					[ 'dropdown', 'ドロップダウン（🌐 日本語 ▾）' ],
					[ 'globe', '地球アイコンと略称（🌐 JA ▾）' ],
					[ 'code', '略称を並べる（JA / EN）' ],
					[ 'name', '言語名を並べる（日本語 / English）' ],
				],
				when: on( 'header.language' ),
			},
			{
				path: 'header.langHideCurrent',
				label: 'いまの言語は並べない',
				type: 'toggle',
				help: '略称・言語名を並べるときだけ。切り替え先の言語だけが出ます。',
				when: ( s: Tree ) =>
					!! getAt( s, 'header.language' ) &&
					[ 'code', 'name' ].includes(
						String( getAt( s, 'header.langStyle' ) )
					),
			},
			{
				path: 'header.langUntranslated',
				label: '翻訳がないページでは',
				type: 'select',
				options: [
					[ 'home', 'その言語のトップページへ移動する' ],
					[ 'hide', 'その言語を出さない' ],
				],
				when: on( 'header.language' ),
			},
			{
				path: 'header.langMobileBar',
				label: 'スマホのヘッダーにも言語ボタンを出す',
				type: 'toggle',
				help: 'メニューボタンの横に「🌐 JA」のボタンを出します。',
				when: on( 'header.language' ),
			},
			{
				path: 'header.sns',
				label: 'SNSのアイコンを置く',
				type: 'toggle',
				help: 'リンク先は「共通（SNS）」タブで設定します。',
			},
		],
	},
	{
		id: 'hero',
		title: 'ページタイトルエリア',
		fields: [
			{
				path: 'header.hero.show',
				label: '表示するページ',
				type: 'select',
				options: [
					[ 'all', 'すべてのページ' ],
					[ 'pages', 'トップページ以外' ],
					[ 'front', 'トップページだけ' ],
					[ 'none', '表示しない' ],
				],
				help: '表示するページでは、ページ本文の先頭のタイトルの代わりにここへ大きく表示します。',
			},
			{
				path: 'header.hero.height',
				label: '高さ（PC）',
				type: 'range',
				min: 10,
				max: 100,
				unit: 'vh',
				when: not( 'header.hero.show', 'none' ),
				help: '画面の高さに対する割合です。',
			},
			{
				path: 'header.hero.heightFront',
				label: '高さ（トップページ）',
				type: 'range',
				min: 10,
				max: 100,
				unit: 'vh',
				when: is( 'header.hero.show', 'all', 'front' ),
			},
			{
				path: 'header.hero.heightMobile',
				label: '高さ（スマホ）',
				type: 'range',
				min: 10,
				max: 100,
				unit: 'vh',
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.bgType',
				label: '背景',
				type: 'buttons',
				options: [
					[ 'color', '色' ],
					[ 'gradient', 'グラデーション' ],
					[ 'image', '画像' ],
				],
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.bgColor',
				label: '背景色',
				type: 'color',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.bgType' ) !== 'gradient',
			},
			{
				path: 'header.hero.gradient',
				label: 'グラデーション',
				type: 'gradient',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.bgType' ) === 'gradient',
			},
			{
				path: 'header.hero.image',
				label: '背景画像',
				type: 'media',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.bgType' ) === 'image',
			},
			{
				path: 'header.hero.useFeatured',
				label: 'アイキャッチ画像があればそれを使う',
				type: 'toggle',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.bgType' ) === 'image',
			},
			{
				path: 'header.hero.overlayColor',
				label: '画像に重ねる色',
				type: 'color',
				when: is( 'header.hero.bgType', 'image' ),
			},
			{
				path: 'header.hero.overlayOpacity',
				label: '重ねる色の濃さ',
				type: 'range',
				min: 0,
				max: 100,
				unit: '%',
				when: is( 'header.hero.bgType', 'image' ),
			},
			{
				path: 'header.hero.imageEffect',
				label: '画像の動き',
				type: 'select',
				options: [
					[ 'none', 'なし' ],
					[ 'zoom-out', '表示時にゆっくりズームアウト' ],
					[ 'kenburns', 'ゆっくり動き続ける（ケン・バーンズ）' ],
				],
				when: is( 'header.hero.bgType', 'image' ),
			},
			{
				path: 'header.hero.imageFilter',
				label: '画像のフィルター',
				type: 'select',
				options: [
					[ 'none', 'なし' ],
					[ 'mono', '白黒' ],
					[ 'sepia', 'セピア' ],
					[ 'soft', 'ぼかす' ],
					[ 'vivid', '鮮やかに' ],
					[ 'light', '明るく淡く' ],
				],
				when: is( 'header.hero.bgType', 'image' ),
			},
			{
				path: '',
				label: '重ねる層と模様',
				type: 'heading',
				help: '背景の上に、グラデーションと模様を重ねられます（下から 背景 → 重ねる色 → グラデーション → 模様 の順）。',
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.layerGradient',
				label: '重ねるグラデーション',
				type: 'gradient',
				optional: true,
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.layerOpacity',
				label: 'グラデーションの濃さ',
				type: 'range',
				min: 0,
				max: 100,
				unit: '%',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					!! getAt( s, 'header.hero.layerGradient' ),
			},
			{
				path: 'header.hero.pattern',
				label: '模様',
				type: 'select',
				options: [
					[ 'none', 'なし' ],
					[ 'dots', 'ドット' ],
					[ 'stripes', '斜線' ],
					[ 'cross', '斜めの格子' ],
					[ 'grid', '方眼' ],
					[ 'lines-h', '横線' ],
					[ 'lines-v', '縦線' ],
					[ 'check', 'チェック' ],
				],
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.patternColor',
				label: '模様の色',
				type: 'color',
				when: hasPattern,
			},
			{
				path: 'header.hero.patternOpacity',
				label: '模様の濃さ',
				type: 'range',
				min: 0,
				max: 100,
				unit: '%',
				when: hasPattern,
			},
			{
				path: 'header.hero.patternWeight',
				label: '線の太さ・点の大きさ',
				type: 'range',
				min: 1,
				max: 20,
				unit: 'px',
				when: ( s ) =>
					hasPattern( s ) &&
					getAt( s, 'header.hero.pattern' ) !== 'check',
			},
			{
				path: 'header.hero.patternSize',
				label: '模様の間隔',
				type: 'range',
				min: 4,
				max: 80,
				unit: 'px',
				when: hasPattern,
			},
			{
				path: 'header.hero.frontTitle',
				label: 'トップページの見出し',
				type: 'text',
				help: '空のときはサイト名を表示します。',
				when: is( 'header.hero.show', 'all', 'front' ),
			},
			{
				path: 'header.hero.frontSubtitle',
				label: 'トップページの小見出し',
				type: 'text',
				help: '空のときはキャッチフレーズを表示します。',
				when: is( 'header.hero.show', 'all', 'front' ),
			},
			{
				path: 'header.hero.showSubtitle',
				label: '小見出し（抜粋・説明文）を表示',
				type: 'toggle',
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.titleSize',
				label: 'タイトルの文字サイズ（PC）',
				type: 'range',
				min: 14,
				max: 120,
				unit: 'px',
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.titleSizeMobile',
				label: 'タイトルの文字サイズ（スマホ）',
				type: 'range',
				min: 12,
				max: 80,
				unit: 'px',
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.titleColor',
				label: 'タイトルの文字色',
				type: 'color',
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.titleWeight',
				label: 'タイトルの太さ',
				type: 'select',
				options: WEIGHT,
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.titleSpacing',
				label: 'タイトルの字間',
				type: 'range',
				min: 0,
				max: 0.5,
				step: 0.01,
				unit: 'em',
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.titleAlign',
				label: 'タイトルの横位置',
				type: 'buttons',
				options: ALIGN3,
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.titleVAlign',
				label: 'タイトルの縦位置',
				type: 'buttons',
				options: [
					[ 'top', '上' ],
					[ 'center', '中央' ],
					[ 'bottom', '下' ],
				],
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.titleAnimation',
				label: 'タイトルの登場',
				type: 'entrance',
				help: '標準エディターの「動き」と同じ種類から選べます。小見出しは少し遅れて同じ動きで出ます。',
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.titleSplit',
				label: '1文字ずつ順番に出す',
				type: 'toggle',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.titleAnimation' ) !== 'none',
			},
			{
				path: 'header.hero.titleDuration',
				label: '登場の速さ（短いほど速い）',
				type: 'range',
				min: 200,
				max: 4000,
				step: 50,
				unit: 'ミリ秒',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.titleAnimation' ) !== 'none',
			},
			{
				path: 'header.hero.shape',
				label: '下端の形',
				type: 'shape',
				help: '形の外側は切り抜かれて、下のページの背景が見えます。',
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.shapeHeight',
				label: '下端の形の高さ',
				type: 'range',
				min: 0,
				max: 240,
				unit: 'px',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.shape' ) !== 'none',
			},
			{
				path: 'header.hero.shapeScale',
				label: '広い画面では形の高さも合わせる',
				type: 'toggle',
				help: '上の高さは幅 1440px の画面での高さです。それより広い画面（1920px など）では、形が横に引き伸ばされないよう、幅に合わせて高さも上げます。狭い画面では上の高さのままです。',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.shape' ) !== 'none',
			},
			{
				path: 'header.hero.shapeScaleMax',
				label: '高さの上限',
				type: 'range',
				min: 100,
				max: 300,
				step: 10,
				unit: '%',
				help: '上で決めた高さに対する割合です。これを超える広さの画面では、少し横に伸びます。',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.shape' ) !== 'none' &&
					!! getAt( s, 'header.hero.shapeScale' ),
			},
			{
				path: 'header.hero.accent',
				label: 'アクセントカラー（形にそって出る色）',
				type: 'color',
				help: '空のときは使いません。色を選ぶと、同じ形の帯が下端から少しずらして見えます。',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.shape' ) !== 'none',
			},
			{
				path: 'header.hero.accentWidth',
				label: 'アクセントの太さ',
				type: 'range',
				min: 0,
				max: 60,
				unit: 'px',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.shape' ) !== 'none' &&
					getAt( s, 'header.hero.accent' ) !== '',
			},
			{
				path: 'header.hero.shapeFlip',
				label: '形を左右反転',
				type: 'toggle',
				when: ( s ) =>
					getAt( s, 'header.hero.show' ) !== 'none' &&
					getAt( s, 'header.hero.shape' ) !== 'none',
			},
			{
				path: 'header.hero.scrollEffect',
				label: 'スクロールしたときの動き',
				type: 'select',
				options: [
					[ 'none', 'なし' ],
					[ 'parallax', '背景がゆっくり動く（パララックス）' ],
					[ 'fade', 'うすくなって消える' ],
					[ 'zoom', '背景がズーム' ],
					[ 'blur', '背景がぼける' ],
				],
				when: not( 'header.hero.show', 'none' ),
			},
			{
				path: 'header.hero.breadcrumbs',
				label: 'パンくずリストを表示',
				type: 'toggle',
				when: not( 'header.hero.show', 'none', 'front' ),
			},
			{
				path: 'header.hero.breadcrumbsAlign',
				label: 'パンくずリストの位置',
				type: 'buttons',
				options: ALIGN3,
				when: on( 'header.hero.breadcrumbs' ),
			},
		],
	},
	{
		id: 'scroll',
		title: 'スクロールしたとき',
		fields: [
			{
				path: 'header.scroll.mode',
				label: 'ヘッダーの動き',
				type: 'select',
				options: [
					[ 'static', '追従しない（ページと一緒に流れる）' ],
					[ 'sticky', '常に上に固定（追従）' ],
					[ 'smart', '下へ進むと隠れ、上へ戻すと出る' ],
					[ 'hide', '下へ進んだら隠す（上に戻ると出る）' ],
				],
			},
			{
				path: 'header.scroll.hideAnimation',
				label: '隠すときのアニメーション',
				type: 'buttons',
				options: [
					[ 'slide', '上へスライド' ],
					[ 'fade', 'フェード' ],
					[ 'slide-fade', 'スライド＋フェード' ],
					[ 'scale', '縮んで消える' ],
				],
				when: is( 'header.scroll.mode', 'smart', 'hide' ),
			},
			{
				path: 'header.scroll.solidAfter',
				label: '「スクロール後」の見た目に変わる位置',
				type: 'range',
				min: 0,
				max: 1000,
				unit: 'px',
			},
			{
				path: 'header.scroll.shrink',
				label: 'スクロール後はヘッダーを低くする',
				type: 'toggle',
				when: not( 'header.scroll.mode', 'static' ),
			},
			{
				path: 'header.scroll.heightScrolled',
				label: 'スクロール後の高さ',
				type: 'range',
				min: 40,
				max: 200,
				unit: 'px',
				when: on( 'header.scroll.shrink' ),
			},
			{
				path: 'header.scroll.progress',
				label: '読んだ量のバーを表示',
				type: 'toggle',
			},
			{
				path: 'header.scroll.progressColor',
				label: 'バーの色',
				type: 'color',
				when: on( 'header.scroll.progress' ),
			},
		],
	},
	{
		id: 'mobile',
		title: 'スマホのメニュー',
		fields: [
			{
				path: 'header.mobile.breakpoint',
				label: 'スマホ表示に切り替える画面幅',
				type: 'range',
				min: 480,
				max: 1440,
				step: 10,
				unit: 'px',
				help: 'この幅以下でメニューボタン（ハンバーガー）になります。',
			},
			{
				path: 'header.mobile.toggleStyle',
				label: 'メニューボタンの絵柄',
				type: 'buttons',
				options: [
					[ 'lines', '三本線' ],
					[ 'lines-short', '長さ違いの線' ],
					[ 'dots', '点' ],
					[ 'text', '文字 MENU' ],
				],
			},
			{
				path: 'header.mobile.toggleLabel',
				label: '線の下に MENU の文字',
				type: 'toggle',
				when: not( 'header.mobile.toggleStyle', 'text' ),
			},
			{
				path: 'header.mobile.toggleShape',
				label: 'メニューボタンの形',
				type: 'buttons',
				options: [
					[ 'square', '四角' ],
					[ 'round', '丸' ],
					[ 'none', '背景なし' ],
				],
			},
			{
				path: 'header.mobile.toggleSize',
				label: 'メニューボタンの大きさ',
				type: 'range',
				min: 32,
				max: 80,
				unit: 'px',
			},
			{
				path: 'header.mobile.toggleBg',
				label: 'メニューボタンの色',
				type: 'color',
				when: not( 'header.mobile.toggleShape', 'none' ),
			},
			{
				path: 'header.mobile.toggleColor',
				label: 'メニューボタンの線の色',
				type: 'color',
			},
			{
				path: 'header.mobile.panel',
				label: 'メニューの開き方',
				type: 'select',
				options: [
					[ 'slide-right', '右からスライド' ],
					[ 'slide-left', '左からスライド' ],
					[ 'slide-down', '上から下りてくる' ],
					[ 'fade', 'フェード（全画面）' ],
					[ 'circle', 'ボタンから円が広がる（全画面）' ],
					[ 'scale', 'ズームして出る（全画面）' ],
				],
			},
			{
				path: 'header.mobile.panelWidth',
				label: 'メニューの幅',
				type: 'range',
				min: 50,
				max: 100,
				unit: 'vw',
				when: is( 'header.mobile.panel', 'slide-right', 'slide-left' ),
			},
			{
				path: 'header.mobile.cover',
				label: 'メニューを開いたときに覆う範囲',
				type: 'select',
				options: [
					[ 'content', 'メニューの部分だけ' ],
					[ 'dim', 'メニューの外側を暗くする' ],
					[ 'full', '画面全体をメニューの背景で覆う' ],
				],
				help: '「画面全体」にすると、メニューの幅や開き方にかかわらず、背景が画面いっぱいに広がります。',
			},
			{
				path: 'header.mobile.panelBg',
				label: 'メニューの背景色',
				type: 'color',
			},
			{
				path: 'header.mobile.panelOpacity',
				label: 'メニューの背景の不透明度',
				type: 'range',
				min: 0,
				max: 100,
				unit: '%',
			},
			{
				path: 'header.mobile.panelBlur',
				label: '後ろのぼかし',
				type: 'range',
				min: 0,
				max: 40,
				unit: 'px',
			},
			{
				path: 'header.mobile.panelText',
				label: 'メニューの文字色',
				type: 'color',
			},
			{
				path: 'header.mobile.fontSize',
				label: 'メニューの文字サイズ',
				type: 'range',
				min: 12,
				max: 40,
				unit: 'px',
			},
			{
				path: 'header.mobile.itemGap',
				label: '項目の上下の間隔',
				type: 'range',
				min: 0,
				max: 48,
				unit: 'px',
			},
			{
				path: 'header.mobile.align',
				label: '項目の並び',
				type: 'buttons',
				options: [
					[ 'left', '左寄せ' ],
					[ 'center', '中央' ],
				],
			},
			{
				path: 'header.mobile.itemAnimation',
				label: '項目の出方',
				type: 'entrance',
			},
			{
				path: 'header.mobile.itemStagger',
				label: '項目を上から順番に出す',
				type: 'toggle',
				when: not( 'header.mobile.itemAnimation', 'none' ),
			},
			{
				path: 'header.mobile.showSearch',
				label: 'サイト内検索も表示',
				type: 'toggle',
				help: 'メニューのいちばん上に検索欄を出します（PC の「サイト内検索」とは別に選べます）。',
			},
			{
				path: 'header.mobile.showCta',
				label: 'ボタン（お問い合わせなど）も表示',
				type: 'toggle',
			},
			{
				path: 'header.mobile.showSns',
				label: 'SNSのアイコンも表示',
				type: 'toggle',
			},
		],
	},
	{
		id: 'drawer',
		title: 'PCのドロワーメニュー',
		fields: [
			{
				path: 'header.drawer.pc',
				label: 'PCでもメニューボタンを使う',
				type: 'select',
				options: [
					[ 'off', '使わない（スマホだけ）' ],
					[ 'button', 'メニューの横にボタンを追加する' ],
					[ 'replace', 'メニューをボタンにまとめる' ],
				],
				help: 'ボタンを押すと、画面の横からメニュー（ドロワー）が出ます。色・文字サイズ・検索欄・SNS・ボタンの表示は「スマホのメニュー」の設定を使います。',
			},
			{
				path: 'header.drawer.side',
				label: 'PCで出てくる向き',
				type: 'buttons',
				options: [
					[ 'right', '右から' ],
					[ 'left', '左から' ],
				],
				when: not( 'header.drawer.pc', 'off' ),
			},
			{
				path: 'header.drawer.width',
				label: 'PCでのドロワーの幅',
				type: 'range',
				min: 260,
				max: 640,
				step: 10,
				unit: 'px',
				when: not( 'header.drawer.pc', 'off' ),
			},
			{
				path: '',
				label: 'メニューに加える項目（スマホ・PC共通）',
				type: 'heading',
				help: '空にした項目は表示しません。',
			},
			{
				path: 'header.drawer.tel.number',
				label: '電話番号',
				type: 'text',
				help: '押すと電話をかけられるリンクになります（例：03-1234-5678）。',
			},
			{
				path: 'header.drawer.tel.label',
				label: '電話番号の上の文字',
				type: 'text',
				help: '例：お電話でのお問い合わせ（平日 9〜18時）',
			},
			{
				path: 'header.drawer.contact.label',
				label: 'お問い合わせボタンの文字',
				type: 'text',
			},
			{
				path: 'header.drawer.contact.url',
				label: 'お問い合わせボタンのリンク先',
				type: 'link',
			},
			{
				path: 'header.drawer.note',
				label: 'ひとこと（メニューのいちばん下）',
				type: 'textarea',
			},
		],
	},
	{
		id: 'notice',
		title: 'お知らせバー',
		fields: [
			{
				path: 'header.notice.show',
				label: 'ヘッダーの上にお知らせを表示',
				type: 'toggle',
			},
			{
				path: 'header.notice.text',
				label: 'お知らせの文',
				type: 'text',
				when: on( 'header.notice.show' ),
			},
			{
				path: 'header.notice.url',
				label: 'リンク先（任意）',
				type: 'link',
				when: on( 'header.notice.show' ),
			},
			{
				path: 'header.notice.bg',
				label: '背景色',
				type: 'color',
				when: on( 'header.notice.show' ),
			},
			{
				path: 'header.notice.color',
				label: '文字色',
				type: 'color',
				when: on( 'header.notice.show' ),
			},
			{
				path: 'header.notice.dismissible',
				label: '閉じるボタンを付ける',
				type: 'toggle',
				help: '閉じたお知らせは、文を変えるまでその人には表示しません。',
				when: on( 'header.notice.show' ),
			},
		],
	},
];

export const FOOTER: Section[] = [
	{
		id: 'footer-base',
		title: 'フッターエリア（形・色）',
		open: true,
		fields: [
			{
				path: 'footer.layout',
				label: '並び方',
				type: 'buttons',
				options: [
					[ 'columns', 'ロゴ＋列のメニュー' ],
					[ 'center', '中央そろえ' ],
					[ 'simple', '1行でシンプル' ],
				],
			},
			{
				path: 'footer.width',
				label: '中身の幅',
				type: 'select',
				options: WIDTH,
			},
			{
				path: 'footer.paddingY',
				label: '上下の余白',
				type: 'range',
				min: 0,
				max: 200,
				unit: 'px',
			},
			{ path: 'footer.bg', label: '背景色', type: 'color' },
			{ path: 'footer.bgImage', label: '背景画像', type: 'media' },
			{
				path: 'footer.overlayOpacity',
				label: '画像に重ねる背景色の濃さ',
				type: 'range',
				min: 0,
				max: 100,
				unit: '%',
				when: ( s ) => '' !== getAt( s, 'footer.bgImage' ),
			},
			{ path: 'footer.text', label: '文字色', type: 'color' },
			{ path: 'footer.link', label: 'リンクの色', type: 'color' },
			{
				path: 'footer.linkHover',
				label: 'マウスを乗せたときのリンクの色',
				type: 'color',
			},
			{
				path: 'footer.shape',
				label: '上端の形',
				type: 'shape',
				help: 'ヘッダーの形を上下逆さにして使います。',
			},
			{
				path: 'footer.shapeHeight',
				label: '上端の形の高さ',
				type: 'range',
				min: 0,
				max: 240,
				unit: 'px',
				when: not( 'footer.shape', 'none' ),
			},
			{
				path: 'footer.shapeScale',
				label: '広い画面では形の高さも合わせる',
				type: 'toggle',
				help: '上の高さは幅 1440px の画面での高さです。それより広い画面（1920px など）では、形が横に引き伸ばされないよう、幅に合わせて高さも上げます。狭い画面では上の高さのままです。',
				when: not( 'footer.shape', 'none' ),
			},
			{
				path: 'footer.shapeScaleMax',
				label: '高さの上限',
				type: 'range',
				min: 100,
				max: 300,
				step: 10,
				unit: '%',
				help: '上で決めた高さに対する割合です。これを超える広さの画面では、少し横に伸びます。',
				when: ( s ) =>
					getAt( s, 'footer.shape' ) !== 'none' &&
					!! getAt( s, 'footer.shapeScale' ),
			},
			{
				path: 'footer.shapeFlip',
				label: '形を左右反転',
				type: 'toggle',
				when: not( 'footer.shape', 'none' ),
			},
			{
				path: 'footer.shapeAccent',
				label: 'アクセントカラー（形にそって出る色）',
				type: 'color',
				help: '空のときは使いません。',
				when: not( 'footer.shape', 'none' ),
			},
			{
				path: 'footer.shapeAccentWidth',
				label: 'アクセントの太さ',
				type: 'range',
				min: 0,
				max: 60,
				unit: 'px',
				when: ( s ) =>
					getAt( s, 'footer.shape' ) !== 'none' &&
					getAt( s, 'footer.shapeAccent' ) !== '',
			},
			{
				path: 'footer.animation',
				label: '表示されるときの動き',
				type: 'entrance',
				help: 'フッターが画面に入ったときに一度だけ動きます。',
			},
			{
				path: 'footer.stagger',
				label: '列ごとに順番に出す',
				type: 'toggle',
				when: not( 'footer.animation', 'none' ),
			},
		],
	},
	{
		id: 'footer-brand',
		title: 'ロゴ・紹介文',
		fields: [
			{
				path: 'footer.logo.show',
				label: 'ロゴを表示',
				type: 'toggle',
				help: 'ロゴはヘッダーと同じものを使います。',
			},
			{
				path: 'footer.logo.tone',
				label: 'ロゴの色',
				type: 'buttons',
				options: TONE,
				when: on( 'footer.logo.show' ),
			},
			{
				path: 'footer.logo.width',
				label: 'ロゴの幅',
				type: 'range',
				min: 20,
				max: 500,
				unit: 'px',
				when: on( 'footer.logo.show' ),
			},
			{
				path: 'footer.about',
				label: '紹介文・住所など',
				type: 'textarea',
			},
		],
	},
	{
		id: 'footer-menu',
		title: 'フッターメニュー',
		fields: [
			{
				path: 'footer.groups',
				label: 'メニューのまとまり',
				type: 'groups',
			},
			{
				path: 'footer.menuDisplay',
				label: '表示のしかた',
				type: 'buttons',
				options: [
					[ 'columns', '列に分ける' ],
					[ 'row', '横一列' ],
					[ 'list', '縦一列' ],
				],
			},
			{
				path: 'footer.menuAlign',
				label: 'メニューの位置',
				type: 'buttons',
				options: ALIGN3,
			},
			{
				path: 'footer.fontSize',
				label: '文字サイズ',
				type: 'range',
				min: 10,
				max: 24,
				unit: 'px',
			},
			{
				path: 'footer.titleSize',
				label: '見出しの文字サイズ',
				type: 'range',
				min: 10,
				max: 24,
				unit: 'px',
				when: not( 'footer.menuDisplay', 'row' ),
			},
			{
				path: 'footer.hover',
				label: 'マウスを乗せたときの動き',
				type: 'select',
				options: [
					[ 'none', 'なし' ],
					[ 'underline', '下線が伸びる' ],
					[ 'slide', '右へ少し動く' ],
					[ 'color', '色だけ変わる' ],
					[ 'fade', 'ほかの項目がうすくなる' ],
				],
			},
			{
				path: 'footer.separator',
				label: '項目の区切り（横一列のとき）',
				type: 'select',
				options: SEPARATOR,
				when: is( 'footer.menuDisplay', 'row' ),
			},
		],
	},
	{
		id: 'footer-sns',
		title: 'SNS・コピーライト',
		fields: [
			{
				path: 'footer.snsShow',
				label: 'SNSのアイコンを表示',
				type: 'toggle',
				help: 'リンク先は「共通（SNS）」タブで設定します。',
			},
			{
				path: 'footer.snsShape',
				label: 'アイコンの形',
				type: 'buttons',
				options: [
					[ 'circle', '丸枠' ],
					[ 'square', '四角枠' ],
					[ 'none', '枠なし' ],
				],
				when: on( 'footer.snsShow' ),
			},
			{
				path: 'footer.snsSize',
				label: 'アイコンの大きさ',
				type: 'range',
				min: 24,
				max: 64,
				unit: 'px',
				when: on( 'footer.snsShow' ),
			},
			{
				path: 'footer.copyright',
				label: 'コピーライト',
				type: 'text',
				help: '{year} は今年、{site} はサイト名に置き換わります。',
			},
		],
	},
	{
		id: 'footer-top',
		title: 'ページトップボタン',
		fields: [
			{
				path: 'footer.backToTop.show',
				label: 'ページトップへ戻るボタンを表示',
				type: 'toggle',
				help: '少しスクロールすると右下に出ます。',
			},
			{
				path: 'footer.backToTop.style',
				label: 'ボタンの形',
				type: 'select',
				options: [
					[ 'circle', '丸' ],
					[ 'square', '四角' ],
					[ 'rounded', '角丸' ],
					[ 'text', '文字付き' ],
					[ 'outline-circle', '枠線の丸' ],
					[ 'outline-square', '枠線の四角' ],
					[ 'plain', '印だけ（背景なし）' ],
					[ 'vertical', '縦書きの文字' ],
					[ 'progress', '読み進めた量が輪で見える丸' ],
				],
				when: on( 'footer.backToTop.show' ),
			},
			{
				path: 'footer.backToTop.icon',
				label: '印',
				type: 'buttons',
				options: [
					[ 'chevron', '∧' ],
					[ 'arrow', '↑' ],
					[ 'double', '︽' ],
					[ 'triangle', '▲' ],
				],
				when: on( 'footer.backToTop.show' ),
			},
			{
				path: 'footer.backToTop.label',
				label: 'ボタンの文字',
				type: 'text',
				when: ( s ) =>
					on( 'footer.backToTop.show' )( s ) &&
					is( 'footer.backToTop.style', 'text', 'vertical' )( s ),
			},
			{
				path: 'footer.backToTop.size',
				label: '大きさ',
				type: 'buttons',
				options: [
					[ 's', '小' ],
					[ 'm', '中' ],
					[ 'l', '大' ],
				],
				when: on( 'footer.backToTop.show' ),
			},
			{
				path: 'footer.backToTop.position',
				label: '位置',
				type: 'buttons',
				options: [
					[ 'right', '右下' ],
					[ 'center', '中央下' ],
					[ 'left', '左下' ],
				],
				when: on( 'footer.backToTop.show' ),
			},
			{
				path: 'footer.backToTop.bg',
				label: 'ボタンの色',
				type: 'color',
				when: on( 'footer.backToTop.show' ),
			},
			{
				path: 'footer.backToTop.color',
				label: '矢印の色',
				type: 'color',
				when: on( 'footer.backToTop.show' ),
			},
		],
	},
];

FOOTER.push( {
	id: 'footer-mbar',
	title: 'スマホ下部の固定バー',
	fields: [
		{
			path: 'footer.mobileBar.show',
			label: 'スマホの画面下にボタンのバーを固定する',
			type: 'toggle',
			help: 'メニューが切り替わる幅（「スマホのメニュー」の切り替え幅）以下で表示します。フッターを使わない設定でも表示します。',
		},
		{
			path: 'footer.mobileBar.tabs',
			label: 'ボタン（最大5つ）',
			type: 'tabs',
			help: '「メニュー」はこのスタジオのヘッダーを使っているときだけ、「目次」は目次のあるページだけ表示します。',
			when: on( 'footer.mobileBar.show' ),
		},
		{
			path: 'footer.mobileBar.labels',
			label: 'アイコンの下に文字を出す',
			type: 'toggle',
			when: on( 'footer.mobileBar.show' ),
		},
		{
			path: 'footer.mobileBar.height',
			label: 'バーの高さ',
			type: 'range',
			min: 48,
			max: 88,
			unit: 'px',
			when: on( 'footer.mobileBar.show' ),
		},
		{
			path: 'footer.mobileBar.bg',
			label: '背景色',
			type: 'color',
			when: on( 'footer.mobileBar.show' ),
		},
		{
			path: 'footer.mobileBar.color',
			label: 'アイコンと文字の色',
			type: 'color',
			when: on( 'footer.mobileBar.show' ),
		},
		{
			path: 'footer.mobileBar.accent',
			label: '表示中のページ・開いているボタンの色',
			type: 'color',
			when: on( 'footer.mobileBar.show' ),
		},
		{
			path: 'footer.mobileBar.border',
			label: '上に区切り線を付ける',
			type: 'toggle',
			when: on( 'footer.mobileBar.show' ),
		},
	],
} );

/** スマホ下部の固定バー: what a button does, and the icons to choose from. */
export const BAR_KINDS: Option[] = [
	[ 'link', 'リンク' ],
	[ 'menu', 'メニューを開く' ],
	[ 'search', '検索' ],
	[ 'toc', '目次へ移動' ],
	[ 'top', 'ページの先頭へ' ],
];
export const BAR_ICONS: Option[] = [
	[ 'home', 'ホーム' ],
	[ 'menu', 'メニュー' ],
	[ 'search', '検索' ],
	[ 'toc', '目次' ],
	[ 'up', '上向き' ],
	[ 'phone', '電話' ],
	[ 'mail', 'メール' ],
	[ 'chat', '吹き出し' ],
	[ 'cart', 'カート' ],
	[ 'user', '人' ],
	[ 'calendar', 'カレンダー' ],
	[ 'map', '地図' ],
	[ 'star', '星' ],
	[ 'info', 'お知らせ' ],
];
export const BAR_MAX = 5;

export const COMMON: Section[] = [
	{
		id: 'sns',
		title: 'SNSのリンク',
		open: true,
		fields: [
			{
				path: 'sns',
				label: 'SNS',
				type: 'sns',
				help: 'ヘッダー・スマホメニュー・フッターで共通に使います。URLが空のものは表示しません。',
			},
		],
	},
];

export const SNS_SERVICES: Option[] = [
	[ 'x', 'X' ],
	[ 'instagram', 'Instagram' ],
	[ 'facebook', 'Facebook' ],
	[ 'youtube', 'YouTube' ],
	[ 'line', 'LINE' ],
	[ 'tiktok', 'TikTok' ],
	[ 'note', 'note' ],
	[ 'github', 'GitHub' ],
	[ 'linkedin', 'LinkedIn' ],
	[ 'rss', 'RSS' ],
];

export const GRADIENTS: Option[] = [
	[ 'linear-gradient(135deg, #0e4ea3, #3b7dd8)', '青' ],
	[ 'linear-gradient(135deg, #0b0d12, #232a3d)', '夜' ],
	[ 'linear-gradient(135deg, #0f6b5c, #4fb39f)', '緑' ],
	[ 'linear-gradient(135deg, #f6d365, #fda085)', '夕焼け' ],
	[ 'linear-gradient(180deg, #efe9df, #fbfaf7)', '生成り' ],
	[ 'linear-gradient(135deg, #a18cd1, #fbc2eb)', 'ラベンダー' ],
];

/** Every path the panels edit (tests check them against the defaults). */
export const ALL_PATHS = [ ...HEADER, ...FOOTER, ...COMMON ].flatMap(
	( section ) =>
		section.fields
			.filter( ( field ) => field.type !== 'heading' )
			.map( ( field ) => field.path )
);

/** Settings shown in the scrolled state (the preview then shows the bar scrolled). */
export const SCROLLED_PATHS = [
	'header.scroll.scrolledBg',
	'header.scroll.scrolledBgOpacity',
	'header.scroll.scrolledText',
	'header.scroll.scrolledShadow',
	'header.scroll.shrink',
	'header.scroll.heightScrolled',
	'header.scroll.progress',
	'header.scroll.progressColor',
];
