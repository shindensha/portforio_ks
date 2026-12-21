/**
 * 「すぐ使えるブロック」: block-sized patterns that are finished except for the words and
 * pictures. Each one already has
 *   - its entrance animations (WP-NECO 動き: necoFx — headings rise, pictures zoom or open,
 *     rows of cards come one after another, cards lift on hover),
 *   - the space before / after it and inside it (theme spacing presets), and
 *   - a layout that turns into one column on phones.
 * Only existing blocks, the theme's tokens and block styles are used (no custom CSS).
 * Turned into theme/patterns/ready-*.php by tools/gen-patterns.mjs.
 */

const IMG = '{{THEME}}/assets/images/placeholder.svg';
const sp = ( slug ) => `var:preset|spacing|${ slug }`;

/* ---------------------------------------------------------- motion (necoFx) */

/** An entrance (reveal) and optionally a hover effect. */
const fx = ( effect, params = {}, hover = null ) => ( {
	necoFx: {
		v: 1,
		anim: effect ? [ { id: 'rv', effect, trigger: 'inview', params } ] : [],
		...( hover ? { interact: [ { id: 'hv', effect: hover, trigger: 'hover', params: {} } ] } : {} ),
	},
} );
const RISE = ( delay = 0 ) => fx( 'reveal.fade-up', delay ? { delay } : {} );
const STAGGER = fx( 'reveal.stagger' );
const ZOOM = ( delay = 0 ) => fx( 'reveal.zoom-out', delay ? { delay } : {} );
const OPEN = ( dir = 'up', delay = 0 ) => fx( `reveal.clip-${ dir }`, delay ? { delay, duration: 900 } : { duration: 900 } );
const POP = ( delay = 0 ) => fx( 'reveal.pop-up', delay ? { delay } : {}, 'hover.lift' );
const LIFT = fx( null, {}, 'hover.lift' );
const CHARS = fx( 'reveal.fade-up', { split: 'chars', stagger: 40 } );

/* ----------------------------------------------------------- block helpers */

const merge = ( ...parts ) => {
	const out = {};
	for ( const part of parts ) {
		for ( const [ k, v ] of Object.entries( part || {} ) ) {
			out[ k ] = k === 'style' && out.style ? deep( out.style, v ) : v;
		}
	}
	return out;
};
function deep( a, b ) {
	const out = { ...a };
	for ( const [ k, v ] of Object.entries( b ) ) {
		out[ k ] = v && typeof v === 'object' && ! Array.isArray( v ) && a[ k ] ? deep( a[ k ], v ) : v;
	}
	return out;
}
const CENTER = { style: { typography: { textAlign: 'center' } } };
const P = ( content, ...attrs ) => [ 'core/paragraph', merge( { content }, ...attrs ) ];
const H = ( content, level = 2, ...attrs ) => [ 'core/heading', merge( { content, level }, ...attrs ) ];
const LABEL = ( content, ...attrs ) => P( content, { fontSize: 's', textColor: 'accent-1', style: { typography: { fontWeight: '700', letterSpacing: '0.12em', textTransform: 'uppercase' } } }, ...attrs );
const BTN = ( text, url = '#', ...attrs ) => [ 'core/button', merge( { text, url }, ...attrs ) ];
const BTNS = ( list, ...attrs ) => [ 'core/buttons', merge( {}, ...attrs ), list ];
const BTNS_CENTER = { layout: { type: 'flex', justifyContent: 'center' } };
const IMAGE = ( ...attrs ) => [ 'core/image', merge( { url: IMG, alt: '', sizeSlug: 'large' }, ...attrs ) ];
const PHOTO = ( ratio = '4/3', ...attrs ) => IMAGE( { aspectRatio: ratio, scale: 'cover' }, ...attrs );
const LIST = ( items, ...attrs ) => [ 'core/list', merge( {}, ...attrs ), items.map( ( content ) => [ 'core/list-item', { content } ] ) ];
const GAP = ( slug ) => ( { style: { spacing: { blockGap: sp( slug ) } } } );
const GROUP = ( attrs, inner ) => [ 'core/group', merge( { layout: { type: 'constrained' } }, attrs ), inner ];
const STACK = ( inner, ...attrs ) => [ 'core/group', merge( { layout: { type: 'flex', orientation: 'vertical' } }, ...attrs ), inner ];
const COLS = ( list, ...attrs ) => [ 'core/columns', merge( {}, ...attrs ), list.map( ( col ) => ( Array.isArray( col[ 0 ] ) || col.length === 0 ? [ 'core/column', {}, col ] : col ) ) ];
const COL = ( attrs, inner ) => [ 'core/column', attrs, inner ];
const CARD = ( inner, ...attrs ) => GROUP( merge( { className: 'is-style-neco-card' }, GAP( 's' ), LIFT, ...attrs ), inner );

/**
 * A section of the page: full width band with the space above / below it inside, the
 * content at the site's width, no outer margin (sections stack without gaps).
 */
const SECTION = ( inner, ...attrs ) =>
	GROUP(
		merge(
			{
				align: 'full',
				style: { spacing: { padding: { top: sp( '2xl' ), bottom: sp( '2xl' ), left: sp( 'm' ), right: sp( 'm' ) }, margin: { top: '0', bottom: '0' }, blockGap: sp( 'l' ) } },
			},
			...attrs
		),
		inner
	);
/** A block inside an article: space before and after it, no band. */
const BLOCK = ( inner, ...attrs ) =>
	GROUP( merge( { style: { spacing: { margin: { top: sp( 'xl' ), bottom: sp( 'xl' ) }, blockGap: sp( 'm' ) } } }, ...attrs ), inner );
/** Title of a section: small label, heading and lead, centred, rising in. */
const TITLE = ( label, title, lead ) =>
	GROUP( merge( { layout: { type: 'constrained', contentSize: '680px' } }, GAP( 's' ), RISE() ), [
		...( label ? [ LABEL( label, CENTER ) ] : [] ),
		H( title, 2, CENTER ),
		...( lead ? [ P( lead, CENTER, { textColor: 'contrast-2' } ) ] : [] ),
	] );

const R = ( slug, title, category, keywords, description, blocks ) => ( {
	slug: `ready-${ slug }`,
	title: `${ title }`,
	categories: [ `neco-ready-${ category }` ],
	keywords: [ 'すぐ使える', ...keywords ],
	description: `${ description }動き・余白は設定済みです。文章と画像を差し替えるだけで完成します。`,
	blocks: Array.isArray( blocks[ 0 ] ) ? blocks : [ blocks ],
} );

/* ---------------------------------------------------------------- patterns */

export const READY_CATEGORIES = {
	'neco-ready-hero': 'すぐ使えるブロック：導入・ヒーロー',
	'neco-ready-feature': 'すぐ使えるブロック：特徴・サービス',
	'neco-ready-media': 'すぐ使えるブロック：画像と文章',
	'neco-ready-info': 'すぐ使えるブロック：数字・流れ・料金',
	'neco-ready-voice': 'すぐ使えるブロック：お客様の声・人物',
	'neco-ready-cta': 'すぐ使えるブロック：行動の呼びかけ',
	'neco-ready-text': 'すぐ使えるブロック：見出し・文章',
};

const feature = ( icon, title, text, delay ) => CARD( [ P( icon, { fontSize: '2xl' } ), H( title, 3, { fontSize: 'l' } ), P( text, { textColor: 'contrast-2' } ) ] );

export const READY = [
	/* ----- 導入・ヒーロー ----- */
	R( 'hero-photo-left', '写真と見出し（写真が左）', 'hero', [ 'ヒーロー', '写真', '2列' ], '左に写真、右に見出し・説明・ボタン。写真がズームで、文章が順に現れます。',
		SECTION( [
			COLS( [
				COL( { verticalAlignment: 'center', width: '55%' }, [ PHOTO( '4/3', { className: 'is-style-neco-shadow' }, ZOOM() ) ] ),
				COL( { verticalAlignment: 'center' }, [
					STACK( [ LABEL( 'Welcome' ), H( 'ひと目で伝わる、短い見出し', 1, { fontSize: '2xl' } ), P( '誰のための、どんなサービスなのかを1〜2文で書きます。読み手の悩みや願いから書き始めると伝わりやすくなります。', { textColor: 'contrast-2' } ), BTNS( [ BTN( '詳しく見る', '#', POP( 200 ) ), BTN( 'お問い合わせ', '#', { className: 'is-style-outline' } ) ] ) ], GAP( 'm' ), STAGGER ),
				] ),
			], { verticalAlignment: 'center' }, GAP( 'xl' ) ),
		], { align: 'full' } )
	),
	R( 'hero-photo-right', '写真と見出し（写真が右）', 'hero', [ 'ヒーロー', '写真', '2列' ], '左に見出し・説明・ボタン、右に写真。文章が順に、写真が下から開くように現れます。',
		SECTION( [
			COLS( [
				COL( { verticalAlignment: 'center' }, [
					STACK( [ LABEL( 'New' ), H( 'あなたの毎日に、ちょうどいい', 1, { fontSize: '2xl' } ), P( 'サービスの魅力を、読み手の目線で具体的に書きます。数字や実績があると説得力が増します。', { textColor: 'contrast-2' } ), BTNS( [ BTN( '今すぐ始める', '#', POP( 200 ) ) ] ) ], GAP( 'm' ), STAGGER ),
				] ),
				COL( { verticalAlignment: 'center', width: '50%' }, [ PHOTO( '1', OPEN( 'up', 150 ) ) ] ),
			], { verticalAlignment: 'center' }, GAP( 'xl' ) ),
		] )
	),
	R( 'hero-cover-center', '背景写真に大きな見出し', 'hero', [ 'ヒーロー', 'カバー', '背景画像' ], '写真の上に、中央ぞろえの見出しとボタン。文字が下から現れます。',
		[ 'core/cover', { url: IMG, dimRatio: 50, overlayColor: 'contrast', minHeight: 70, minHeightUnit: 'vh', align: 'full', isUserOverlayColor: true, style: { spacing: { padding: { top: sp( '3xl' ), bottom: sp( '3xl' ), left: sp( 'm' ), right: sp( 'm' ) }, margin: { top: '0', bottom: '0' } } } }, [
			GROUP( merge( { layout: { type: 'constrained', contentSize: '760px' } }, GAP( 'm' ), STAGGER ), [
				LABEL( 'Since 2010', CENTER, { textColor: 'base' } ),
				H( '写真の上に、心に残るひと言', 1, CENTER, { fontSize: '3xl', textColor: 'base' } ),
				P( 'お店や会社の想いを、短い言葉で伝えます。', CENTER, { textColor: 'base' } ),
				BTNS( [ BTN( '詳しく見る', '#', { backgroundColor: 'base', textColor: 'contrast' }, POP() ) ], BTNS_CENTER ),
			] ),
		] ]
	),
	R( 'hero-big-type', '大きな文字だけの導入', 'hero', [ 'ヒーロー', 'タイポグラフィ', 'シンプル' ], '大きな見出しが1文字ずつ現れる、写真を使わない導入。',
		SECTION( [
			GROUP( merge( { layout: { type: 'constrained', contentSize: '900px' } }, GAP( 'l' ) ), [
				H( '言葉ひとつで、印象は変わる。', 1, { fontSize: '4xl', style: { typography: { lineHeight: '1.15' } } }, CHARS ),
				P( '一番伝えたいことを、短く、大きく。補足はこの段落に書きます。', { fontSize: 'l', textColor: 'contrast-2' }, RISE( 400 ) ),
				BTNS( [ BTN( 'はじめる', '#', { className: 'is-style-neco-arrow' }, POP( 600 ) ) ] ),
			] ),
		], { style: { spacing: { padding: { top: sp( '4xl' ), bottom: sp( '3xl' ) } } } } )
	),
	R( 'hero-stats', '見出しと3つの数字', 'hero', [ 'ヒーロー', '実績', '数字' ], '見出しの下に、実績を表す3つの数字が順に現れます。',
		SECTION( [
			TITLE( 'Results', '数字で見る、選ばれる理由', '実績を数字で示すと、初めての人にも信頼が伝わります。' ),
			COLS( [
				[ P( '<strong>120</strong>社', CENTER, { fontSize: '3xl', textColor: 'accent-1' } ), P( '導入企業', CENTER, { fontSize: 's' } ) ],
				[ P( '<strong>98</strong>%', CENTER, { fontSize: '3xl', textColor: 'accent-1' } ), P( '満足度', CENTER, { fontSize: 's' } ) ],
				[ P( '<strong>24</strong>h', CENTER, { fontSize: '3xl', textColor: 'accent-1' } ), P( '以内にご返信', CENTER, { fontSize: 's' } ) ],
			], STAGGER, GAP( 'l' ) ),
		], { backgroundColor: 'base-2' } )
	),
	R( 'page-intro', 'ページの最初の導入', 'hero', [ '導入', 'ページタイトル', 'リード' ], 'ページの冒頭に置く、ラベル・見出し・リード文。',
		SECTION( [ TITLE( 'About', 'このページで分かること', 'ページの内容を2〜3行で紹介します。読む人が「自分に関係がある」と感じる言葉を選びます。' ) ], { style: { spacing: { padding: { top: sp( '3xl' ), bottom: sp( 'xl' ) } } } } )
	),

	/* ----- 特徴・サービス ----- */
	R( 'features-icons', '特徴3つ（アイコン付きカード）', 'feature', [ '特徴', '強み', 'カード', '3列' ], 'アイコン・見出し・説明のカードが3枚、順に現れ、マウスを乗せると浮き上がります。',
		SECTION( [
			TITLE( 'Features', '選ばれる3つの理由', 'お客様に選ばれている理由をご紹介します。' ),
			COLS( [
				[ feature( '🌿', 'ていねいな対応', '最初のご相談から、同じ担当者が責任を持って対応します。' ) ],
				[ feature( '💡', 'わかりやすい料金', '追加費用のかからない、明朗な料金体系です。' ) ],
				[ feature( '🤝', '豊富な実績', 'これまで多くのお客様をご支援してきました。' ) ],
			], STAGGER, GAP( 'l' ) ),
		] )
	),
	R( 'features-photos', '特徴3つ（写真付きカード）', 'feature', [ '特徴', 'サービス', '写真', 'カード' ], '写真・見出し・説明のカードが3枚。順に現れ、マウスで浮き上がります。',
		SECTION( [
			TITLE( 'Service', 'サービス', '提供しているサービスを、写真と短い説明で紹介します。' ),
			COLS( [ 1, 2, 3 ].map( ( n ) => [ CARD( [ PHOTO( '3/2' ), H( `サービス${ n }の名前`, 3, { fontSize: 'l' } ), P( 'どんな人の、どんな困りごとを解決するのかを書きます。', { textColor: 'contrast-2' } ) ], { style: { spacing: { padding: { top: '0', left: '0', right: '0', bottom: sp( 'm' ) } } } } ) ] ), STAGGER, GAP( 'l' ) ),
		] )
	),
	R( 'features-grid4', '特徴4つ（2列×2段）', 'feature', [ '特徴', '4つ', 'グリッド' ], '番号・見出し・説明を2列×2段で。順に現れます。',
		SECTION( [
			TITLE( 'Points', '4つのポイント', '' ),
			COLS( [ [ CARD( [ LABEL( '01' ), H( 'ポイントの見出し', 3, { fontSize: 'l' } ), P( '短い説明を書きます。', { textColor: 'contrast-2' } ) ] ) ], [ CARD( [ LABEL( '02' ), H( 'ポイントの見出し', 3, { fontSize: 'l' } ), P( '短い説明を書きます。', { textColor: 'contrast-2' } ) ] ) ] ], STAGGER, GAP( 'l' ) ),
			COLS( [ [ CARD( [ LABEL( '03' ), H( 'ポイントの見出し', 3, { fontSize: 'l' } ), P( '短い説明を書きます。', { textColor: 'contrast-2' } ) ] ) ], [ CARD( [ LABEL( '04' ), H( 'ポイントの見出し', 3, { fontSize: 'l' } ), P( '短い説明を書きます。', { textColor: 'contrast-2' } ) ] ) ] ], STAGGER, GAP( 'l' ) ),
		], { backgroundColor: 'base-2' } )
	),
	R( 'features-checklist', 'チェックリストと写真', 'feature', [ 'チェックリスト', 'メリット', '写真' ], '左にメリットのチェックリスト、右に写真。リストが1行ずつ現れます。',
		SECTION( [
			COLS( [
				COL( { verticalAlignment: 'center' }, [
					STACK( [ LABEL( 'Merit' ), H( 'こんな方におすすめです', 2 ), LIST( [ '初めてで何から始めればいいか分からない', 'できるだけ費用をおさえたい', '公開後も相談できる相手がほしい' ], { className: 'is-style-neco-check' }, STAGGER ) ], GAP( 'm' ), RISE() ),
				] ),
				COL( { verticalAlignment: 'center', width: '45%' }, [ PHOTO( '4/3', { className: 'is-style-neco-shadow' }, ZOOM( 150 ) ) ] ),
			], { verticalAlignment: 'center' }, GAP( 'xl' ) ),
		] )
	),
	R( 'service-alternate', 'サービス紹介（写真と文章が交互に2段）', 'feature', [ 'サービス', '交互', 'ジグザグ' ], '写真と文章が左右交互に並ぶ2段。それぞれ横から現れます。',
		SECTION( [
			TITLE( 'Service', '私たちにできること', '' ),
			COLS( [
				COL( { verticalAlignment: 'center' }, [ PHOTO( '4/3', fx( 'reveal.fade-right' ) ) ] ),
				COL( { verticalAlignment: 'center' }, [ STACK( [ LABEL( '01' ), H( 'ひとつ目のサービス', 3 ), P( 'サービスの内容と、利用するとどう変わるのかを書きます。', { textColor: 'contrast-2' } ), BTNS( [ BTN( '詳しく', '#', { className: 'is-style-neco-arrow' } ) ] ) ], GAP( 's' ), fx( 'reveal.fade-left' ) ) ] ),
			], { verticalAlignment: 'center' }, GAP( 'xl' ) ),
			COLS( [
				COL( { verticalAlignment: 'center' }, [ STACK( [ LABEL( '02' ), H( 'ふたつ目のサービス', 3 ), P( 'サービスの内容と、利用するとどう変わるのかを書きます。', { textColor: 'contrast-2' } ), BTNS( [ BTN( '詳しく', '#', { className: 'is-style-neco-arrow' } ) ] ) ], GAP( 's' ), fx( 'reveal.fade-right' ) ) ] ),
				COL( { verticalAlignment: 'center' }, [ PHOTO( '4/3', fx( 'reveal.fade-left' ) ) ] ),
			], { verticalAlignment: 'center' }, GAP( 'xl' ) ),
		] )
	),
	R( 'service-links', 'サービス一覧（リンク付きカード3枚）', 'feature', [ 'サービス', 'リンク', '一覧' ], '見出し・説明・「詳しく」リンクのカード3枚。順に現れ、マウスで浮き上がります。',
		SECTION( [
			TITLE( 'Menu', 'メニュー', '' ),
			COLS( [ 'ベーシック', 'スタンダード', 'プレミアム' ].map( ( name ) => [ CARD( [ H( name, 3, { fontSize: 'l' } ), P( 'こんな方に向いています。内容を短く書きます。', { textColor: 'contrast-2' } ), BTNS( [ BTN( '詳しく見る', '#', { className: 'is-style-neco-arrow' } ) ] ) ] ) ] ), STAGGER, GAP( 'l' ) ),
		], { backgroundColor: 'base-2' } )
	),

	/* ----- 画像と文章 ----- */
	R( 'media-left', '画像と文章（画像が左）', 'media', [ '画像', '文章', '2列' ], '左に画像、右に見出しと文章。画像が左から開くように現れます。',
		BLOCK( [ COLS( [ COL( { verticalAlignment: 'center' }, [ PHOTO( '4/3', OPEN( 'right' ) ) ] ), COL( { verticalAlignment: 'center' }, [ STACK( [ H( '画像についての見出し', 3 ), P( '画像の内容や、伝えたいことを2〜3文で書きます。', { textColor: 'contrast-2' } ) ], GAP( 's' ), RISE( 150 ) ) ] ) ], { verticalAlignment: 'center' }, GAP( 'l' ) ) ] )
	),
	R( 'media-right', '画像と文章（画像が右）', 'media', [ '画像', '文章', '2列' ], '左に見出しと文章、右に画像。画像が右から開くように現れます。',
		BLOCK( [ COLS( [ COL( { verticalAlignment: 'center' }, [ STACK( [ H( '画像についての見出し', 3 ), P( '画像の内容や、伝えたいことを2〜3文で書きます。', { textColor: 'contrast-2' } ) ], GAP( 's' ), RISE() ) ] ), COL( { verticalAlignment: 'center' }, [ PHOTO( '4/3', OPEN( 'left', 150 ) ) ] ) ], { verticalAlignment: 'center' }, GAP( 'l' ) ) ] )
	),
	R( 'media-wide', '大きな画像とキャプション', 'media', [ '画像', 'ワイド', 'キャプション' ], '幅広の大きな画像と説明文。画像がゆっくりズームアウトして現れます。',
		BLOCK( [ IMAGE( { align: 'wide', aspectRatio: '16/9', scale: 'cover', caption: 'ここに写真の説明を書きます' }, ZOOM() ) ], { align: 'wide' } )
	),
	R( 'gallery-three', '写真3枚の並び', 'media', [ 'ギャラリー', '写真', '3枚' ], '同じ大きさの写真3枚が順に現れ、マウスを乗せると少し拡大します。',
		BLOCK( [ COLS( [ 1, 2, 3 ].map( () => [ PHOTO( '1', fx( null, {}, 'hover.zoom' ) ) ] ), STAGGER, GAP( 'm' ) ) ], { align: 'wide' } )
	),
	R( 'image-quote', '写真とひと言', 'media', [ '写真', '引用', 'メッセージ' ], '写真の横に、大きな引用のひと言と名前。',
		BLOCK( [ COLS( [ COL( { verticalAlignment: 'center', width: '40%' }, [ PHOTO( '3/4', ZOOM() ) ] ), COL( { verticalAlignment: 'center' }, [ [ 'core/quote', merge( { className: 'is-style-plain' }, RISE( 150 ) ), [ P( '大切にしているのは、目の前の一人に向き合うことです。', { fontSize: 'xl' } ), P( '— 名前（肩書き）', { fontSize: 's', textColor: 'contrast-2' } ) ] ] ] ) ], { verticalAlignment: 'center' }, GAP( 'xl' ) ) ] )
	),
	R( 'photo-cards-wide', '写真カード4枚（横並び）', 'media', [ '写真', 'カード', '4枚' ], '写真と短い見出しのカード4枚。順に現れ、マウスで浮き上がります。',
		BLOCK( [ COLS( [ 1, 2, 3, 4 ].map( ( n ) => [ CARD( [ PHOTO( '1' ), H( `見出し${ n }`, 3, { fontSize: 'm' } ) ], { style: { spacing: { padding: { top: '0', left: '0', right: '0', bottom: sp( 's' ) } } } } ) ] ), STAGGER, GAP( 'm' ) ) ], { align: 'wide' } )
	),

	/* ----- 数字・流れ・料金 ----- */
	R( 'numbers-four', '数字で見る実績（4つ）', 'info', [ '実績', '数字', 'データ' ], '大きな数字と説明を4つ。順に現れます。',
		SECTION( [
			TITLE( '', '数字で見る私たち', '' ),
			COLS( [ [ '120', '社', 'お取引先' ], [ '98', '%', '継続率' ], [ '15', '年', '創業から' ], [ '3', '拠点', '全国の窓口' ] ].map( ( [ n, u, t ] ) => [ P( `<strong>${ n }</strong>${ u }`, CENTER, { fontSize: '2xl', textColor: 'accent-1' } ), P( t, CENTER, { fontSize: 's' } ) ] ), STAGGER, GAP( 'm' ) ),
		], { backgroundColor: 'base-2' } )
	),
	R( 'flow-four', 'ご利用の流れ（4ステップ）', 'info', [ '流れ', 'ステップ', '手順' ], '番号・見出し・説明の4ステップが、左から順に現れます。',
		SECTION( [
			TITLE( 'Flow', 'ご利用の流れ', 'お問い合わせから完了までの流れです。' ),
			COLS( [ [ '01', 'お問い合わせ' ], [ '02', 'ヒアリング' ], [ '03', 'ご提案' ], [ '04', 'ご契約・開始' ] ].map( ( [ n, t ] ) => [ CARD( [ P( n, { fontSize: 'xl', textColor: 'accent-1', style: { typography: { fontWeight: '700' } } } ), H( t, 3, { fontSize: 'l' } ), P( 'この段階ですることを短く書きます。', { fontSize: 's', textColor: 'contrast-2' } ) ] ) ] ), STAGGER, GAP( 'm' ) ),
		] )
	),
	R( 'pricing-three', '料金プラン（3つ・中央おすすめ）', 'info', [ '料金', 'プラン', '価格' ], '3つのプラン。中央のおすすめが目立ち、順に現れます。',
		SECTION( [
			TITLE( 'Price', '料金プラン', '税込みの価格です。' ),
			COLS( [
				[ CARD( [ H( 'ライト', 3, CENTER, { fontSize: 'l' } ), P( '<strong>¥5,000</strong>/月', CENTER, { fontSize: '2xl' } ), LIST( [ '基本の機能', 'メールサポート' ], { className: 'is-style-neco-check' } ), BTNS( [ BTN( '申し込む', '#', { className: 'is-style-outline' } ) ], BTNS_CENTER ) ] ) ],
				[ CARD( [ LABEL( 'おすすめ', CENTER ), H( 'スタンダード', 3, CENTER, { fontSize: 'l' } ), P( '<strong>¥10,000</strong>/月', CENTER, { fontSize: '2xl', textColor: 'accent-1' } ), LIST( [ 'ライトのすべて', '電話サポート', '月1回の打ち合わせ' ], { className: 'is-style-neco-check' } ), BTNS( [ BTN( '申し込む', '#', POP() ) ], BTNS_CENTER ) ], { style: { border: { width: '2px', color: 'var:preset|color|accent-1' } } } ) ],
				[ CARD( [ H( 'プレミアム', 3, CENTER, { fontSize: 'l' } ), P( '<strong>¥20,000</strong>/月', CENTER, { fontSize: '2xl' } ), LIST( [ 'スタンダードのすべて', '専任の担当者' ], { className: 'is-style-neco-check' } ), BTNS( [ BTN( '申し込む', '#', { className: 'is-style-outline' } ) ], BTNS_CENTER ) ] ) ],
			], STAGGER, GAP( 'l' ) ),
		], { backgroundColor: 'base-2' } )
	),
	R( 'faq-four', 'よくある質問（開閉・4問）', 'info', [ 'FAQ', '質問', 'Q&A' ], '開閉できる質問4つが順に現れます。',
		SECTION( [
			TITLE( 'FAQ', 'よくある質問', '' ),
			GROUP( merge( { layout: { type: 'constrained', contentSize: '760px' } }, GAP( 's' ), STAGGER ), [ [ '料金はいつ支払いますか？', '月末締め、翌月末のお支払いです。' ], [ '途中でプランを変えられますか？', 'はい、いつでも変更できます。' ], [ '解約に費用はかかりますか？', 'かかりません。' ], [ '相談だけでもできますか？', 'もちろんです。お気軽にお問い合わせください。' ] ].map( ( [ q, a ] ) => [ 'core/details', { summary: q, className: 'is-style-neco-card' }, [ P( a ) ] ] ) ),
		] )
	),
	R( 'history', '沿革（年と出来事）', 'info', [ '沿革', '歴史', '年表' ], '年と出来事の一覧が1行ずつ現れます。',
		BLOCK( [ H( '沿革', 2, { className: 'is-style-neco-underline' }, RISE() ), [ 'core/table', merge( { className: 'is-style-neco-borderless', hasFixedLayout: false, body: [ [ '2010年', '創業' ], [ '2015年', '本社を移転' ], [ '2020年', '新しいサービスを開始' ], [ '2024年', '全国に3拠点' ] ].map( ( [ y, t ] ) => ( { cells: [ { content: y, tag: 'th' }, { content: t, tag: 'td' } ] } ) ) }, RISE( 150 ) ) ] ] )
	),
	R( 'spec-table', '概要の表', 'info', [ '概要', '表', '会社情報' ], '項目と内容の表。下から現れます。',
		BLOCK( [ H( '概要', 2, RISE() ), [ 'core/table', merge( { className: 'is-style-neco-borderless', hasFixedLayout: false, body: [ [ '名称', 'ここに名称' ], [ '所在地', 'ここに住所' ], [ '営業時間', '10:00〜18:00' ], [ '定休日', '土日祝' ] ].map( ( [ a, b ] ) => ( { cells: [ { content: a, tag: 'th' }, { content: b, tag: 'td' } ] } ) ) }, RISE( 150 ) ) ] ] )
	),

	/* ----- お客様の声・人物 ----- */
	R( 'voices-three', 'お客様の声（3つ）', 'voice', [ 'お客様の声', 'レビュー', '口コミ' ], '写真・コメント・名前のカード3枚が順に現れます。',
		SECTION( [
			TITLE( 'Voice', 'お客様の声', '' ),
			COLS( [ 1, 2, 3 ].map( () => [ CARD( [ P( '「ここに、お客様の感想を書きます。具体的なエピソードがあると伝わります。」' ), STACK( [ IMAGE( { width: '56px', height: '56px', scale: 'cover', className: 'is-style-rounded', sizeSlug: 'thumbnail' } ), P( '<strong>お名前</strong><br>ご職業・年代', { fontSize: 's' } ) ], { layout: { type: 'flex', flexWrap: 'nowrap' } }, GAP( 's' ) ) ] ) ] ), STAGGER, GAP( 'l' ) ),
		], { backgroundColor: 'base-2' } )
	),
	R( 'voice-big', '大きなお客様の声（1つ）', 'voice', [ 'お客様の声', '引用', '大きく' ], '中央に大きな引用と名前。ふわっと現れます。',
		SECTION( [ GROUP( merge( { layout: { type: 'constrained', contentSize: '760px' } }, GAP( 'm' ), STAGGER ), [ P( '“', CENTER, { fontSize: '4xl', textColor: 'accent-1', style: { typography: { lineHeight: '1' } } } ), P( 'ここに、いちばん伝えたいお客様の言葉を書きます。', CENTER, { fontSize: 'xl' } ), P( 'お名前（ご職業）', CENTER, { fontSize: 's', textColor: 'contrast-2' } ) ] ) ] )
	),
	R( 'team-three', 'スタッフ紹介（3人）', 'voice', [ 'スタッフ', 'チーム', '人物' ], '丸い写真・名前・役割の3人が順に現れます。',
		SECTION( [
			TITLE( 'Team', 'スタッフ紹介', '' ),
			COLS( [ 1, 2, 3 ].map( () => [ STACK( [ IMAGE( { aspectRatio: '1', scale: 'cover', width: '160px', className: 'is-style-rounded', align: 'center' } ), H( 'お名前', 3, CENTER, { fontSize: 'l' } ), P( '役割・担当', CENTER, { fontSize: 's', textColor: 'contrast-2' } ) ], { layout: { type: 'flex', orientation: 'vertical', justifyContent: 'center' } }, GAP( 'xs' ) ) ] ), STAGGER, GAP( 'l' ) ),
		] )
	),
	R( 'message', '代表あいさつ', 'voice', [ 'あいさつ', '代表', 'メッセージ' ], '写真・あいさつ文・署名。写真と文章が順に現れます。',
		SECTION( [
			COLS( [
				COL( { verticalAlignment: 'top', width: '40%' }, [ PHOTO( '3/4', ZOOM() ) ] ),
				COL( { verticalAlignment: 'center' }, [ STACK( [ LABEL( 'Message' ), H( '代表あいさつ', 2 ), P( 'ここに、あいさつの文章を書きます。どんな想いで始めたのか、これからどうしていきたいのかを、自分の言葉で書くと伝わります。' ), P( '代表　お名前', { textColor: 'contrast-2' } ) ], GAP( 'm' ), RISE( 150 ) ) ] ),
			], GAP( 'xl' ) ),
		] )
	),
	R( 'logos', '取引先のロゴ（6つ）', 'voice', [ 'ロゴ', '取引先', '導入実績' ], 'ロゴ画像6つを横に並べます。順に現れます。',
		BLOCK( [ P( '導入いただいている企業', CENTER, { fontSize: 's', textColor: 'contrast-2' } ), COLS( [ 1, 2, 3, 4, 5, 6 ].map( () => [ IMAGE( { aspectRatio: '3/2', scale: 'contain', sizeSlug: 'medium' } ) ] ), STAGGER, GAP( 'm' ), { isStackedOnMobile: false } ) ], { align: 'wide' } )
	),

	/* ----- 行動の呼びかけ ----- */
	R( 'cta-band', '色帯の問い合わせ', 'cta', [ 'CTA', 'お問い合わせ', 'ボタン' ], 'アクセント色の帯に見出しとボタン。ボタンがポンと現れ、マウスで浮き上がります。',
		SECTION( [ GROUP( merge( { layout: { type: 'constrained', contentSize: '680px' } }, GAP( 'm' ), RISE() ), [ H( 'まずはお気軽にご相談ください', 2, CENTER ), P( 'ご相談・お見積もりは無料です。', CENTER ), BTNS( [ BTN( 'お問い合わせはこちら', '#', { className: 'is-style-neco-pill', backgroundColor: 'base', textColor: 'accent-1' }, POP( 250 ) ) ], BTNS_CENTER ) ] ) ], { backgroundColor: 'accent-1', textColor: 'base' } )
	),
	R( 'cta-image', '写真と問い合わせ', 'cta', [ 'CTA', '写真', '予約' ], '左に写真、右に呼びかけとボタン。',
		SECTION( [ COLS( [ COL( { verticalAlignment: 'center' }, [ PHOTO( '4/3', ZOOM() ) ] ), COL( { verticalAlignment: 'center' }, [ STACK( [ H( 'ご予約・お問い合わせ', 2 ), P( '空き状況の確認や、ちょっとしたご相談もお気軽にどうぞ。', { textColor: 'contrast-2' } ), BTNS( [ BTN( '予約する', '#', POP( 200 ) ), BTN( '電話で問い合わせる', 'tel:', { className: 'is-style-outline' } ) ] ) ], GAP( 'm' ), RISE( 150 ) ) ] ) ], { verticalAlignment: 'center' }, GAP( 'xl' ) ) ], { backgroundColor: 'base-2' } )
	),
	R( 'cta-two-choices', '2つの選択肢', 'cta', [ 'CTA', '選択', '2つ' ], '「まず相談」「すぐ申し込む」など2つの行動をカードで並べます。',
		SECTION( [ TITLE( '', '次の一歩を選んでください', '' ), COLS( [ [ CARD( [ H( 'まずは相談したい', 3, { fontSize: 'l' } ), P( '無料で30分、お話をうかがいます。', { textColor: 'contrast-2' } ), BTNS( [ BTN( '相談を予約する', '#', { className: 'is-style-outline' } ) ] ) ] ) ], [ CARD( [ H( 'すぐに始めたい', 3, { fontSize: 'l' } ), P( 'オンラインで今日から始められます。', { textColor: 'contrast-2' } ), BTNS( [ BTN( '申し込む', '#', POP() ) ] ) ] ) ] ], STAGGER, GAP( 'l' ) ) ] )
	),
	R( 'cta-phone', '電話番号を大きく', 'cta', [ '電話', '問い合わせ', '営業時間' ], '電話番号と受付時間を大きく見せる帯。',
		SECTION( [ GROUP( merge( {}, GAP( 's' ), STAGGER ), [ P( 'お電話でのお問い合わせ', CENTER, { fontSize: 's' } ), P( '<a href="tel:0000000000">00-0000-0000</a>', CENTER, { fontSize: '3xl', style: { typography: { fontWeight: '700' } } } ), P( '受付 10:00〜18:00（土日祝を除く）', CENTER, { fontSize: 's', textColor: 'contrast-2' } ) ] ) ], { backgroundColor: 'base-2' } )
	),
	R( 'cta-card', '中央のカードで呼びかけ', 'cta', [ 'CTA', 'カード', '中央' ], '背景の上に白いカードで見出しとボタン。',
		SECTION( [ GROUP( merge( { className: 'is-style-neco-card', layout: { type: 'constrained', contentSize: '640px' } }, GAP( 'm' ), RISE() ), [ H( 'ニュースや特典を受け取る', 2, CENTER ), P( 'お得な情報をいち早くお届けします。', CENTER, { textColor: 'contrast-2' } ), BTNS( [ BTN( '登録する', '#', POP( 200 ) ) ], BTNS_CENTER ) ] ) ], { backgroundColor: 'contrast', style: { spacing: { padding: { top: sp( '3xl' ), bottom: sp( '3xl' ) } } } } )
	),

	/* ----- 見出し・文章 ----- */
	R( 'heading-label', 'ラベル付きの見出し', 'text', [ '見出し', '英字', 'ラベル' ], '小さな英字ラベルと見出し。下から現れます。',
		BLOCK( [ GROUP( merge( {}, GAP( 'xs' ), RISE() ), [ LABEL( 'Section title' ), H( 'セクションの見出し', 2 ) ] ) ] )
	),
	R( 'lead', 'リード文（大きめの文章）', 'text', [ 'リード', '導入文', '文章' ], '大きめの文字で読ませる導入の文章。読みやすい幅にしてあります。',
		BLOCK( [ GROUP( merge( { layout: { type: 'constrained', contentSize: '720px' } }, RISE() ), [ P( 'ここに、読み手を引き込むリード文を書きます。最初の1文で「自分に関係がある」と感じてもらえるように書き出すのがコツです。', { fontSize: 'l', style: { typography: { lineHeight: '1.9' } } } ) ] ) ] )
	),
	R( 'two-columns-text', '2段組の文章', 'text', [ '2段組', '文章', 'コラム' ], '見出しと文章を2段に並べます。順に現れます。',
		BLOCK( [ COLS( [ [ H( '見出し', 3 ), P( '文章を書きます。長い文章も2段に分けると読みやすくなります。' ) ], [ H( '見出し', 3 ), P( '文章を書きます。長い文章も2段に分けると読みやすくなります。' ) ] ], STAGGER, GAP( 'l' ) ) ] )
	),
	R( 'callout', '強調メモ', 'text', [ 'メモ', '強調', 'ポイント' ], '大事なことを目立たせる囲み。ふわっと現れます。',
		BLOCK( [ GROUP( merge( { className: 'is-style-neco-point' }, RISE() ), [ P( '<strong>ポイント：</strong>ここに、読者に覚えておいてほしいことを書きます。' ) ] ) ] )
	),
	R( 'divider-title', '区切り線と見出し', 'text', [ '区切り', '見出し', '線' ], '短い区切り線と中央の見出しで、話題の切り替わりを示します。',
		BLOCK( [ GROUP( merge( {}, GAP( 's' ), STAGGER ), [ [ 'core/separator', { className: 'is-style-default', backgroundColor: 'accent-1' } ], H( '次の話題の見出し', 2, CENTER ) ] ) ] )
	),
	R( 'pullquote', '大きな引用', 'text', [ '引用', 'プルクオート', '強調' ], '文章の途中で目を引く大きな引用。',
		BLOCK( [ [ 'core/pullquote', merge( { value: 'ここに、記事の中でいちばん伝えたい一文を書きます。', citation: '名前' }, RISE() ) ] ] )
	),
];
