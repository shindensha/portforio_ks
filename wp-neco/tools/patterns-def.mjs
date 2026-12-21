/**
 * Block patterns of the theme, written as block trees: [ name, attributes, innerBlocks ].
 * tools/gen-patterns.mjs turns them into theme/patterns/*.php with the editor's own
 * serializer, so the saved markup is exactly what the editor expects (no "invalid block").
 * Only existing blocks and the theme's tokens (colors, sizes, block styles) are used.
 */

import { READY } from './patterns-ready.mjs';

const P = ( content, attrs = {} ) => [ 'core/paragraph', { content, ...attrs } ];
const H = ( content, level = 2, attrs = {} ) => [ 'core/heading', { content, level, ...attrs } ];
const BTN = ( text, url = '#', attrs = {} ) => [ 'core/button', { text, url, ...attrs } ];
const BTNS = ( list, attrs = {} ) => [ 'core/buttons', attrs, list ];
const GROUP = ( attrs, inner ) => [ 'core/group', { layout: { type: 'constrained' }, ...attrs }, inner ];
const COLS = ( list, attrs = {} ) => [ 'core/columns', attrs, list.map( ( inner ) => [ 'core/column', {}, inner ] ) ];
const LIST = ( items, attrs = {} ) => [ 'core/list', attrs, items.map( ( content ) => [ 'core/list-item', { content } ] ) ];
const SPACE = ( height = '24px' ) => [ 'core/spacer', { height } ];
const CENTER = { style: { typography: { textAlign: 'center' } } };
const CARD = ( inner ) => GROUP( { className: 'is-style-neco-card' }, inner );
const SECTION = ( title, lead, inner, attrs = {} ) =>
	GROUP( { align: 'full', ...attrs }, [
		H( title, 2, CENTER ),
		...( lead ? [ P( lead, CENTER ) ] : [] ),
		SPACE( '16px' ),
		...inner,
	] );

export const PATTERNS = [
	// ---------- ヒーロー ----------
	{
		slug: 'hero-center',
		title: 'ヒーロー：中央の大見出しと2つのボタン',
		categories: [ 'neco-hero' ],
		keywords: [ 'ヒーロー', 'トップ', 'メインビジュアル' ],
		description: '濃い背景に大きな見出し、説明、2つのボタンを中央に置いた帯。',
		blocks: [
			GROUP( { align: 'full', backgroundColor: 'contrast', textColor: 'base' }, [
				SPACE( '64px' ),
				P( 'WELCOME', { ...CENTER, fontSize: 's' } ),
				H( 'ここにサイトのキャッチコピー', 1, { ...CENTER, fontSize: '3xl' } ),
				P( 'どんなサイトなのか、誰のためのサービスなのかを1〜2文で書きます。', CENTER ),
				BTNS( [ BTN( 'サービスを見る', '#services' ), BTN( 'お問い合わせ', '/contact/', { className: 'is-style-outline' } ) ], { layout: { type: 'flex', justifyContent: 'center' } } ),
				SPACE( '64px' ),
			] ),
		],
	},
	{
		slug: 'hero-split',
		title: 'ヒーロー：左に文章、右に画像',
		categories: [ 'neco-hero' ],
		keywords: [ 'ヒーロー', '2列', '画像' ],
		description: '左に見出し・説明・ボタン、右に画像を並べた導入。スマホでは縦に並びます。',
		blocks: [
			GROUP( { align: 'wide' }, [
				COLS(
					[
						[
							P( 'NEW SERVICE', { fontSize: 's', textColor: 'accent-1' } ),
							H( '見出しは短く、強く', 1, { fontSize: '2xl' } ),
							P( 'サービスの魅力を、読み手の目線で具体的に書きます。数字や実績があると伝わりやすくなります。' ),
							BTNS( [ BTN( '詳しく見る', '#', { className: 'is-style-neco-arrow' } ) ] ),
						],
						[ [ 'core/image', { sizeSlug: 'large', className: 'is-style-neco-shadow', alt: '', url: '{{THEME}}/assets/images/placeholder.svg' } ] ],
					],
					{ verticalAlignment: 'center' }
				),
			] ),
		],
	},
	{
		slug: 'hero-message',
		title: 'ヒーロー：一言メッセージ（明るい背景）',
		categories: [ 'neco-hero' ],
		keywords: [ 'ヒーロー', 'メッセージ', 'コピー' ],
		description: '明るい背景に一言のメッセージと補足だけを置いた、静かな導入。',
		blocks: [
			GROUP( { align: 'full', backgroundColor: 'base-2' }, [
				SPACE( '48px' ),
				H( '毎日を、少しだけ心地よく。', 1, { ...CENTER, fontSize: '2xl', className: 'is-style-neco-underline' } ),
				P( 'ブランドやお店の想いを、短い言葉で伝えます。', { ...CENTER, textColor: 'contrast-2' } ),
				SPACE( '48px' ),
			] ),
		],
	},
	// ---------- 企業サイト ----------
	{
		slug: 'features-three',
		title: '特徴を3つ並べる',
		categories: [ 'neco-corporate' ],
		keywords: [ '特徴', '強み', '3列', 'カード' ],
		description: '見出しと説明、カード3枚で強みを紹介するセクション。',
		blocks: [
			SECTION( '選ばれる3つの理由', 'お客様に選ばれている理由をご紹介します。', [
				COLS( [
					[ CARD( [ P( '01', { fontSize: 'xl', textColor: 'accent-1' } ), H( 'ていねいな対応', 3 ), P( 'ご相談からアフターサポートまで、同じ担当者が責任を持って対応します。' ) ] ) ],
					[ CARD( [ P( '02', { fontSize: 'xl', textColor: 'accent-1' } ), H( 'わかりやすい料金', 3 ), P( '追加費用がかからない明朗な料金体系で、安心してご依頼いただけます。' ) ] ) ],
					[ CARD( [ P( '03', { fontSize: 'xl', textColor: 'accent-1' } ), H( '豊富な実績', 3 ), P( 'これまでに多くの業種のお客様をご支援してきました。' ) ] ) ],
				] ),
			] ),
		],
	},
	{
		slug: 'services-grid',
		title: 'サービス一覧（2列×2段）',
		categories: [ 'neco-corporate' ],
		keywords: [ 'サービス', '事業', '一覧' ],
		description: 'サービスを4つ、見出し・説明・リンクで紹介します。',
		blocks: [
			SECTION( 'サービス', '', [
				COLS( [
					[ CARD( [ H( 'ウェブサイト制作', 3 ), P( '目的に合わせた設計から公開後の運用まで。' ), BTNS( [ BTN( '詳しく', '#', { className: 'is-style-neco-text' } ) ] ) ] ) ],
					[ CARD( [ H( 'ブランディング', 3 ), P( 'ロゴや色、言葉づかいまで一貫した印象をつくります。' ), BTNS( [ BTN( '詳しく', '#', { className: 'is-style-neco-text' } ) ] ) ] ) ],
				] ),
				COLS( [
					[ CARD( [ H( '撮影・映像', 3 ), P( '商品や人の魅力が伝わる写真と動画を撮影します。' ), BTNS( [ BTN( '詳しく', '#', { className: 'is-style-neco-text' } ) ] ) ] ) ],
					[ CARD( [ H( '運用サポート', 3 ), P( '更新代行やアクセス解析で、公開後も伴走します。' ), BTNS( [ BTN( '詳しく', '#', { className: 'is-style-neco-text' } ) ] ) ] ) ],
				] ),
			] ),
		],
	},
	{
		slug: 'numbers',
		title: '数字で見る実績',
		categories: [ 'neco-corporate' ],
		keywords: [ '実績', '数字', 'データ' ],
		description: '大きな数字と短い説明を4つ並べた帯。',
		blocks: [
			GROUP( { align: 'full', backgroundColor: 'base-2' }, [
				H( '数字で見る私たち', 2, CENTER ),
				COLS( [
					[ P( '<strong>120</strong>社', { ...CENTER, fontSize: '2xl' } ), P( 'お取引先', { ...CENTER, fontSize: 's' } ) ],
					[ P( '<strong>98</strong>%', { ...CENTER, fontSize: '2xl' } ), P( '継続率', { ...CENTER, fontSize: 's' } ) ],
					[ P( '<strong>15</strong>年', { ...CENTER, fontSize: '2xl' } ), P( '創業から', { ...CENTER, fontSize: 's' } ) ],
					[ P( '<strong>24</strong>時間', { ...CENTER, fontSize: '2xl' } ), P( '以内にご返信', { ...CENTER, fontSize: 's' } ) ],
				] ),
			] ),
		],
	},
	{
		slug: 'flow',
		title: 'ご利用の流れ（番号付き）',
		categories: [ 'neco-corporate' ],
		keywords: [ '流れ', '手順', 'ステップ' ],
		description: 'お問い合わせから納品までの流れを、番号丸のリストで示します。',
		blocks: [
			SECTION( 'ご利用の流れ', '', [
				LIST(
					[
						'<strong>お問い合わせ</strong>：フォームまたはお電話でご連絡ください。',
						'<strong>ヒアリング</strong>：ご要望や課題をうかがいます。',
						'<strong>お見積もり・ご提案</strong>：内容と費用をご提示します。',
						'<strong>制作・実施</strong>：途中経過を共有しながら進めます。',
						'<strong>納品・アフターサポート</strong>：公開後もお手伝いします。',
					],
					{ ordered: true, className: 'is-style-neco-number' }
				),
			] ),
		],
	},
	{
		slug: 'pricing',
		title: '料金プラン（3つ）',
		categories: [ 'neco-corporate' ],
		keywords: [ '料金', 'プラン', '価格' ],
		description: '3つのプランを、含まれる内容のチェックリストとボタンで比べます。',
		blocks: [
			SECTION( '料金プラン', '表示価格はすべて税込みです。', [
				COLS( [
					[ CARD( [ H( 'ライト', 3 ), P( '<strong>¥30,000</strong>〜', { fontSize: 'xl' } ), LIST( [ 'ページ数 5まで', 'スマホ対応', 'お問い合わせフォーム' ], { className: 'is-style-neco-check' } ), BTNS( [ BTN( '相談する', '/contact/', { className: 'is-style-outline' } ) ] ) ] ) ],
					[ CARD( [ H( 'スタンダード', 3 ), P( '<strong>¥80,000</strong>〜', { fontSize: 'xl' } ), LIST( [ 'ページ数 15まで', 'スマホ対応', 'ブログ機能', '更新の手引き' ], { className: 'is-style-neco-check' } ), BTNS( [ BTN( '相談する', '/contact/' ) ] ) ] ) ],
					[ CARD( [ H( 'プレミアム', 3 ), P( '<strong>¥150,000</strong>〜', { fontSize: 'xl' } ), LIST( [ 'ページ数 無制限', '多言語対応', '撮影・原稿作成', '3か月の運用サポート' ], { className: 'is-style-neco-check' } ), BTNS( [ BTN( '相談する', '/contact/', { className: 'is-style-outline' } ) ] ) ] ) ],
				] ),
			] ),
		],
	},
	{
		slug: 'faq',
		title: 'よくある質問（開閉）',
		categories: [ 'neco-corporate', 'neco-article' ],
		keywords: [ 'FAQ', '質問', 'Q&A' ],
		description: '質問を押すと答えが開く、よくある質問の一覧。',
		blocks: [
			SECTION( 'よくある質問', '', [
				[ 'core/details', { summary: '料金はいつ支払えばよいですか？' }, [ P( 'ご契約時に半額、納品時に残りの半額をお支払いいただきます。' ) ] ],
				[ 'core/details', { summary: '修正は何回までできますか？' }, [ P( '各工程で2回まで無料で修正いたします。それ以上はご相談ください。' ) ] ],
				[ 'core/details', { summary: '遠方でも依頼できますか？' }, [ P( 'はい。打ち合わせはオンラインで行えます。' ) ] ],
				[ 'core/details', { summary: '公開後の更新は自分でできますか？' }, [ P( 'できます。更新のしかたをまとめた手引きをお渡しします。' ) ] ],
			] ),
		],
	},
	{
		slug: 'cta-band',
		title: 'お問い合わせの帯',
		categories: [ 'neco-corporate' ],
		keywords: [ 'CTA', 'お問い合わせ', 'ボタン' ],
		description: 'ページの最後に置く、見出しとボタンの帯。',
		blocks: [
			GROUP( { align: 'full', backgroundColor: 'accent-1', textColor: 'base' }, [
				SPACE( '32px' ),
				H( 'まずはお気軽にご相談ください', 2, CENTER ),
				P( 'ご相談・お見積もりは無料です。2営業日以内にご返信します。', CENTER ),
				BTNS( [ BTN( 'お問い合わせはこちら', '/contact/', { className: 'is-style-neco-pill', backgroundColor: 'base', textColor: 'accent-1' } ) ], { layout: { type: 'flex', justifyContent: 'center' } } ),
				SPACE( '32px' ),
			] ),
		],
	},
	{
		slug: 'company-profile',
		title: '会社概要（表）',
		categories: [ 'neco-corporate' ],
		keywords: [ '会社概要', '会社情報', '表' ],
		description: '会社名・所在地などを罫線の少ない表で並べます。',
		blocks: [
			SECTION( '会社概要', '', [
				[
					'core/table',
					{
						className: 'is-style-neco-borderless',
						hasFixedLayout: false,
						body: [
							[ '会社名', '株式会社サンプル' ],
							[ '所在地', '〒000-0000 東京都○○区○○ 1-2-3' ],
							[ '設立', '2010年4月' ],
							[ '代表者', '代表取締役　山田 太郎' ],
							[ '事業内容', 'ウェブサイト制作、ブランディング、運用サポート' ],
						].map( ( [ th, td ] ) => ( { cells: [ { content: th, tag: 'th' }, { content: td, tag: 'td' } ] } ) ),
					},
				],
			] ),
		],
	},
	{
		slug: 'testimonials',
		title: 'お客様の声（3つ）',
		categories: [ 'neco-corporate' ],
		keywords: [ 'お客様の声', 'レビュー', '引用' ],
		description: 'お客様のコメントを引用の形で3つ並べます。',
		blocks: [
			SECTION( 'お客様の声', '', [
				COLS( [
					[ [ 'core/quote', { citation: '飲食店 オーナー様' }, [ P( '相談しやすく、こちらの想いをくみ取った提案をしていただけました。' ) ] ] ],
					[ [ 'core/quote', { citation: '学習塾 運営者様' }, [ P( '公開後のお問い合わせが目に見えて増えました。' ) ] ] ],
					[ [ 'core/quote', { citation: '雑貨店 店長様' }, [ P( '更新のしかたまで教えていただき、自分で運用できています。' ) ] ] ],
				] ),
			] ),
		],
	},
	{
		slug: 'horizontal-cards',
		title: 'スクロールで横に流れるカード',
		categories: [ 'neco-corporate', 'neco-hero' ],
		keywords: [ '横スクロール', 'カード', 'スライド', '事例', '実績' ],
		description: '下にスクロールすると、カードの列が横に流れていきます（PC）。スマホでは指で横にスワイプして見られます。カードの幅は「動き」の「横スクロールセクション」で変えられます。',
		blocks: [
			GROUP( {}, [ P( 'WORKS', { fontSize: 's', textColor: 'accent-1' } ), H( '制作事例', 2 ), P( '下にスクロールすると、事例のカードが横に流れていきます。' ) ] ),
			[
				'core/group',
				{
					align: 'full',
					layout: { type: 'grid', minimumColumnWidth: '16rem' },
					necoFx: { anim: [ { trigger: 'scroll', effect: 'scroll.horizontal', params: { width: 360, widthMobile: 80 } } ] },
					// Images of any size in equal frames (whole image shown).
					necoBoxMedia: { on: true, ratio: '4/3', fit: 'contain' },
				},
				[ '01', '02', '03', '04', '05', '06' ].map( ( n ) =>
					CARD( [
						[ 'core/image', { sizeSlug: 'large', alt: '', url: '{{THEME}}/assets/images/placeholder.svg' } ],
						P( n, { fontSize: 's', textColor: 'accent-1' } ),
						H( `事例のタイトル ${ n }`, 3 ),
						P( '事例の内容を1〜2文で紹介します。' ),
					] )
				),
			],
		],
	},
	// ---------- 記事装飾 ----------
	{
		slug: 'point-box',
		title: 'ポイントのまとめ（チェックリスト）',
		categories: [ 'neco-article' ],
		keywords: [ 'ポイント', 'まとめ', 'チェック' ],
		description: '記事の要点をチェックリストでまとめる囲み。',
		blocks: [ GROUP( { className: 'is-style-neco-point' }, [ H( 'この記事のポイント', 3 ), LIST( [ 'ポイントを1行で書きます', '読者が持ち帰れることを書きます', '3つ程度にまとめると読みやすくなります' ], { className: 'is-style-neco-check' } ) ] ) ],
	},
	{
		slug: 'note-warning',
		title: '補足と注意の囲み',
		categories: [ 'neco-article' ],
		keywords: [ '注意', '補足', '警告' ],
		description: '補足（注意）と、気をつけてほしいこと（警告）の2つの囲み。',
		blocks: [
			GROUP( { className: 'is-style-neco-note' }, [ P( '<strong>補足：</strong>ここに、知っておくと便利な情報を書きます。' ) ] ),
			GROUP( { className: 'is-style-neco-warning' }, [ P( '<strong>注意：</strong>ここに、失敗しやすいことや気をつけてほしいことを書きます。' ) ] ),
		],
	},
	{
		slug: 'summary-box',
		title: 'まとめの枠',
		categories: [ 'neco-article', 'neco-blog' ],
		keywords: [ 'まとめ', '結論' ],
		description: '記事の最後に置く、枠線で囲んだまとめと次の行動。',
		blocks: [ GROUP( { className: 'is-style-neco-outline' }, [ H( 'まとめ', 3 ), P( 'この記事で伝えたいことを、もう一度短くまとめます。' ), BTNS( [ BTN( '関連する記事を読む', '#', { className: 'is-style-neco-arrow' } ) ] ) ] ) ],
	},
	// ---------- ブログ・記事一覧 ----------
	{
		slug: 'latest-posts',
		title: '新着記事（カード3列）',
		categories: [ 'neco-posts', 'neco-blog' ],
		keywords: [ '新着', 'ブログ', '記事一覧', 'お知らせ' ],
		description: '見出し、最新の記事カード、一覧へのボタン。',
		blocks: [
			SECTION( '新着記事', '', [
				[ 'neco/post-cards', { count: 3, columns: 3 } ],
				BTNS( [ BTN( '記事一覧へ', '/blog/', { className: 'is-style-outline' } ) ], { layout: { type: 'flex', justifyContent: 'center' } } ),
			] ),
		],
	},
	{
		slug: 'news-list',
		title: 'お知らせ（日付付きの一覧）',
		categories: [ 'neco-posts', 'neco-corporate' ],
		keywords: [ 'お知らせ', 'ニュース', '一覧' ],
		description: '画像を使わない、日付と見出しだけのお知らせ一覧。',
		blocks: [
			GROUP( { align: 'wide' }, [
				H( 'お知らせ', 2, { className: 'is-style-neco-underline' } ),
				[ 'neco/post-cards', { count: 5, columns: 1, showImage: false, showExcerpt: false } ],
			] ),
		],
	},
	// ---------- すぐ使えるブロック（tools/patterns-ready.mjs） ----------
	...READY,
];
