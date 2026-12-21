<?php
/**
 * Stand-alone page writer (plain PHP, no WordPress) for the browser checks of the fourth set of
 * features: 見出し付きの囲み枠, 著者ボックス, 投稿カードのリスト型・文字だけ・画像の上のカテゴリー,
 * サイト全体の見出し（H2〜H4）, スクロールに追従するグループ and the ad 「目次の前」. Also checks
 * their markup.
 * php tests/php-standalone/genique-front.php [out-dir]
 */

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	define( 'NECO_URL', 'https://example.jp/wp-content/plugins/wp-neco-core/' );
	define( 'NECO_VERSION', '0.1.0' );
	define( 'NECO_REST_NAMESPACE', 'neco/v1' );
	require __DIR__ . '/wp-stubs.php';
	spl_autoload_register(
		static function ( string $class ): void {
			if ( 0 === strpos( $class, 'WPNeco\\' ) ) {
				$file = __DIR__ . '/../../plugin/src/' . str_replace( '\\', '/', substr( $class, 7 ) ) . '.php';
				if ( is_readable( $file ) ) {
					require $file;
				}
			}
		}
	);
	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}

	/* ---- WordPress stand-ins ---- */
	$GLOBALS['options'] = array();
	$GLOBALS['meta']    = array();
	$GLOBALS['view']    = array( 'singular' => true );
	$GLOBALS['post_id'] = 42;
	function get_option( $k, $d = false ) {
		return $GLOBALS['options'][ $k ] ?? $d;
	}
	function apply_filters( $hook, $value, ...$args ) {
		return $value;
	}
	function add_filter() {}
	function add_action() {}
	function get_block_wrapper_attributes( array $extra = array() ) {
		$class = 'wp-block-' . str_replace( '/', '-', $GLOBALS['block_name'] ) . ( isset( $extra['class'] ) ? ' ' . $extra['class'] : '' );
		$out   = 'class="' . esc_attr( $class ) . '"';
		foreach ( $extra as $k => $v ) {
			if ( 'class' !== $k && '' !== $v ) {
				$out .= ' ' . $k . '="' . esc_attr( $v ) . '"';
			}
		}
		return $out;
	}
	function wp_kses( $s, $allowed ) {
		return strip_tags( (string) $s, '<' . implode( '><', array_keys( $allowed ) ) . '>' );
	}
	function sanitize_key( $k ) {
		return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) );
	}
	function wp_strip_all_tags( $s ) {
		return strip_tags( (string) $s );
	}
	function wpautop( $s ) {
		return '<p>' . str_replace( "\n", '<br>', (string) $s ) . '</p>';
	}
	function is_admin() {
		return false;
	}
	function is_feed() {
		return false;
	}
	function doing_filter( $h = null ) {
		return false;
	}
	function doing_action( $h = null ) {
		return false;
	}
	function is_front_page() {
		return false;
	}
	function is_singular( $t = null ) {
		return ! empty( $GLOBALS['view']['singular'] );
	}
	function post_password_required( $id = null ) {
		return false;
	}
	function get_queried_object_id() {
		return 42;
	}
	function get_the_ID() {
		return $GLOBALS['post_id'];
	}
	function get_post_meta( $id, $key, $single = false ) {
		return $GLOBALS['meta'][ $id ][ $key ] ?? '';
	}
	function get_post_type( $id = null ) {
		return 'post';
	}

	/* ---- posts and the author ---- */
	final class WP_Post {
		public int $ID;
		public int $post_author;
		public function __construct( int $id, int $author ) {
			$this->ID          = $id;
			$this->post_author = $author;
		}
	}
	final class WP_User {
		public int $ID             = 7;
		public string $display_name = 'ねこ山 たま';
		public string $user_url     = 'https://tama.example.jp/';
	}
	function get_post( $id ) {
		return 42 === (int) $id ? new WP_Post( 42, 7 ) : ( 43 === (int) $id ? new WP_Post( 43, 0 ) : null );
	}
	function get_userdata( $id ) {
		return 7 === (int) $id ? new WP_User() : false;
	}
	function get_author_posts_url( $id ) {
		return 'https://example.jp/author/tama/';
	}
	function get_user_meta( $id, $key, $single = false ) {
		$meta = array(
			'neco_job' => '編集長・ねこの写真家',
			'neco_sns' => array(
				'x'         => 'https://x.com/tama',
				'instagram' => 'https://instagram.com/tama',
				'youtube'   => 'javascript:alert(1)',
			),
		);
		return $meta[ $key ] ?? '';
	}
	function get_the_author_meta( $field, $id ) {
		return "ねこと暮らして 10 年。毎日のごはんや遊びのことを書いています。\n<script>alert(1)</script>";
	}
	function get_avatar( $id, $size, $d = '', $alt = '', $args = array() ) {
		$svg = 'data:image/svg+xml,' . rawurlencode( '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#f2c94c"/><circle cx="32" cy="26" r="12" fill="#7a5c00"/><rect x="14" y="42" width="36" height="22" rx="11" fill="#7a5c00"/></svg>' );
		return '<img alt="" src="' . $svg . '" class="avatar ' . esc_attr( $args['class'] ?? '' ) . '" width="' . (int) $size . '" height="' . (int) $size . '">';
	}

	/* ---- the post list ---- */
	final class WP_Query {
		public int $current_post = -1;
		private int $n;
		public function __construct( array $args ) {
			$this->n = min( 5, (int) $args['posts_per_page'] );
		}
		public function have_posts(): bool {
			return $this->current_post + 1 < $this->n;
		}
		public function the_post(): void {
			++$this->current_post;
			$GLOBALS['post_id'] = 100 + $this->current_post;
		}
	}
	function wp_reset_postdata() {
		$GLOBALS['post_id'] = 42;
	}
	function get_permalink( $id = 0 ) {
		return 'https://example.jp/p/' . $id . '/';
	}
	function get_the_title( $id = 0 ) {
		$titles = array( 'ねこのごはんの選び方', '爪とぎを長持ちさせるコツ', '夏の暑さ対策', 'はじめてのトイレしつけ', 'おもちゃの手作り' );
		return $titles[ $id - 100 ] ?? '記事';
	}
	function get_the_date( $f = '', $id = 0 ) {
		return 'c' === $f ? '2026-12-01T09:00:00+09:00' : '2026年12月1日';
	}
	function get_the_modified_date( $f = '', $id = 0 ) {
		return get_the_date( $f, $id );
	}
	function get_the_category( $id = 0 ) {
		$names = array( 'ごはん', '暮らし', '健康', 'しつけ', 'あそび' );
		return array( (object) array( 'name' => $names[ $id - 100 ] ?? 'その他' ) );
	}
	function get_the_excerpt( $id = 0 ) {
		return '毎日のことだからこそ、少しの工夫で変わります。ねこの好みと体調に合わせた選び方を、写真といっしょに紹介します。';
	}
	function get_the_post_thumbnail( $id, $size = '', $attr = array() ) {
		$colors = array( '#2a9d8f', '#e76f51', '#264653', '#f4a261', '#8ab17d' );
		$svg    = 'data:image/svg+xml,' . rawurlencode( '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect width="160" height="100" fill="' . ( $colors[ $id - 100 ] ?? '#999' ) . '"/></svg>' );
		return '<img src="' . $svg . '" alt="" loading="lazy" width="160" height="100">';
	}

	/** Stand-in block with a context. */
	final class Fake_Block {
		public array $context;
		public function __construct( array $context = array() ) {
			$this->context = $context;
		}
	}
	function render_file( string $name, array $attributes, string $content = '', ?Fake_Block $instance = null ): string {
		$GLOBALS['block_name'] = $name;
		$file                  = __DIR__ . '/../../packages/blocks/' . explode( '/', $name )[1] . '/render.php';
		return ( static function () use ( $file, $attributes, $content, $instance ): string {
			$block = $instance ?? new Fake_Block();
			ob_start();
			include $file;
			return (string) ob_get_clean();
		} )();
	}

	use WPNeco\Modules\Ads\AutoInsert;
	use WPNeco\Modules\Article\Author;
	use WPNeco\Modules\Studio\PartsStyle;

	/* ---- 見出し付きの囲み枠 ---- */
	$boxes = '';
	foreach ( array( 'band', 'tab', 'legend', 'side', 'simple' ) as $i => $design ) {
		$tones  = array( 'accent', 'blue', 'green', 'red', 'orange' );
		$icons  = array( 'check', 'info', 'alert', 'idea', '' );
		$lines  = array( 'solid', 'dashed', 'dotted', 'double', 'solid' );
		$boxes .= render_file(
			'neco/caption-box',
			array( 'label' => 'ポイント ' . ( $i + 1 ), 'design' => $design, 'tone' => $tones[ $i ], 'icon' => $icons[ $i ], 'line' => $lines[ $i ] ),
			'<p>囲み枠の中の本文です。「' . $design . '」の形で、ラベルと枠の重なり方を確かめます。</p>'
		);
	}
	$cap = render_file( 'neco/caption-box', array( 'label' => '<strong>大事</strong><script>x</script>', 'design' => 'evil', 'tone' => 'evil', 'icon' => 'evil', 'line' => 'evil' ), '<p>a</p>' );
	check( 'caption: classes for design, line, tone, icon', str_contains( $boxes, 'class="wp-block-neco-caption-box neco-caption is-design-tab is-line-dashed is-tone-blue has-icon is-icon-info"' ), $boxes );
	check( 'caption: unknown values fall back, label keeps <strong> only', str_contains( $cap, 'neco-caption is-design-band is-line-solid is-tone-accent"' ) && str_contains( $cap, '<div class="neco-caption__label"><strong>大事</strong>x</div>' ), $cap );
	$nolabel = render_file( 'neco/caption-box', array( 'label' => '  ', 'design' => 'band', 'tone' => 'gray' ), '<p>ラベルのない枠</p>' );
	check( 'caption: no label → no label element', str_contains( $nolabel, ' has-no-label"' ) && ! str_contains( $nolabel, 'neco-caption__label' ) && str_contains( $nolabel, '<div class="neco-caption__body"><p>ラベルのない枠</p></div>' ) );
	$boxes .= $nolabel;

	/* ---- 著者ボックス ---- */
	$author = render_file( 'neco/author-box', array( 'title' => 'この記事を書いた人', 'showBio' => true, 'showSns' => true, 'showPosts' => true ), '', new Fake_Block( array( 'postId' => 42 ) ) );
	check( 'author: name, job, picture, link to the posts', str_contains( $author, '<p class="neco-author__name"><a href="https://example.jp/author/tama/">ねこ山 たま</a></p>' ) && str_contains( $author, '<p class="neco-author__job">編集長・ねこの写真家</p>' ) && str_contains( $author, 'neco-author__avatar' ) && str_contains( $author, 'ねこ山 たま の記事一覧' ), $author );
	check( 'author: bio escaped', str_contains( $author, '&lt;script&gt;' ) && ! str_contains( $author, '<script>' ) );
	check( 'author: website first, then SNS; unsafe links dropped', (bool) preg_match( '#<ul class="neco-author__sns"><li><a href="https://tama.example.jp/"[^>]*aria-label="サイト">.*aria-label="X".*aria-label="Instagram"#u', $author ) && ! str_contains( $author, 'javascript:' ) && ! str_contains( $author, 'YouTube' ), $author );
	$bare = render_file( 'neco/author-box', array( 'title' => '', 'showBio' => false, 'showSns' => false, 'showPosts' => false ), '', new Fake_Block( array( 'postId' => 42 ) ) );
	check( 'author: parts can be turned off', ! str_contains( $bare, 'neco-author__title' ) && ! str_contains( $bare, 'neco-author__bio' ) && ! str_contains( $bare, 'neco-author__sns' ) && ! str_contains( $bare, 'neco-author__more' ) && str_contains( $bare, 'aria-label="著者"' ) );
	check( 'author: nothing for a post without an author', '' === render_file( 'neco/author-box', array(), '', new Fake_Block( array( 'postId' => 43 ) ) ) );
	$GLOBALS['options']['neco_article'] = array( 'author' => array( 'auto' => true, 'postTypes' => array( 'post' ) ) );
	$appended                           = Author::append( '<p>本文</p>' );
	check( 'author: added after the content when on', str_starts_with( $appended, '<p>本文</p><section class="neco-author"' ) );
	check( 'author: not twice when the block is in the content', '<p>本文</p>' . $author === Author::append( '<p>本文</p>' . $author ) );
	$GLOBALS['meta'][42]['_neco_page'] = array( 'article' => array( 'noAuthor' => true ) );
	check( 'author: off for one post', '<p>本文</p>' === Author::append( '<p>本文</p>' ) );
	$GLOBALS['meta']                   = array();
	$GLOBALS['options']['neco_article'] = array();
	check( 'author: off by default', '<p>本文</p>' === Author::append( '<p>本文</p>' ) );

	/* ---- 投稿カード ---- */
	$base  = array( 'count' => 3, 'columns' => 1, 'columnsMobile' => 1, 'showImage' => true, 'showDate' => true, 'showCategory' => true, 'showExcerpt' => true, 'headingLevel' => 3, 'excerptLength' => 60 );
	$list  = render_file( 'neco/post-cards', $base + array( 'layout' => 'list', 'categoryPlace' => 'image', 'moreText' => '続きを読む' ) );
	$text  = render_file( 'neco/post-cards', array_merge( $base, array( 'layout' => 'text', 'categoryPlace' => 'image' ) ) );
	$cards = render_file( 'neco/post-cards', array_merge( $base, array( 'columns' => 3, 'categoryPlace' => 'image', 'moreText' => '続きを読む' ) ) );
	$meta  = render_file( 'neco/post-cards', array_merge( $base, array( 'columns' => 3 ) ) );
	check( 'cards: list layout class, label on the picture, more text', str_contains( $list, 'class="wp-block-neco-post-cards is-neco-list"' ) && 3 === substr_count( $list, '<span class="neco-post-card__label">' ) && ! str_contains( $list, 'neco-post-card__category' ) && 3 === substr_count( $list, '<span class="neco-post-card__more" aria-hidden="true">続きを読む</span>' ), $list );
	check( 'cards: label inside the media box', (bool) preg_match( '#<div class="neco-post-card__media"><img [^>]+><span class="neco-post-card__label">ごはん</span></div>#u', $list ) );
	check( 'cards: text layout has no picture, category in the meta', str_contains( $text, 'is-neco-text' ) && ! str_contains( $text, 'neco-post-card__media' ) && str_contains( $text, '<span class="neco-post-card__category">ごはん</span>' ) );
	check( 'cards: default card layout, category in the meta, no more text', str_contains( $meta, 'is-neco-card' ) && str_contains( $meta, 'neco-post-card__category' ) && ! str_contains( $meta, 'neco-post-card__more' ) && ! str_contains( $meta, 'neco-post-card__label' ) );

	/* ---- 見出し（H2〜H4） ---- */
	$GLOBALS['options']['neco_site'] = array( 'design' => array( 'headingStyle' => 'bar-band', 'heading3Style' => 'number', 'heading4Style' => 'marker' ) );
	$css                             = PartsStyle::css();
	check( 'headings: one rule per level, own block styles left alone', str_contains( $css, ':is(h2.wp-block-heading,.wp-block-post-content>h2):not([class*="is-style-"]){padding:.45em .7em;border-left:5px solid' ) && str_contains( $css, 'counter-increment:neco-h3' ) && str_contains( $css, ':is(h4.wp-block-heading,.wp-block-post-content>h4):not([class*="is-style-"]){text-decoration:underline' ), $css );
	check( 'headings: H3 numbers start again after each H2', str_contains( $css, ' :is(h2.wp-block-heading,.wp-block-post-content>h2){counter-reset:neco-h3}' ) );
	$all = array();
	foreach ( PartsStyle::HEADINGS as $kind ) {
		$GLOBALS['options']['neco_site'] = array( 'design' => array( 'headingStyle' => $kind ) );
		$all[ $kind ]                    = PartsStyle::css();
	}
	check( 'headings: every style but none prints CSS', '' === $all['none'] && 11 === count( array_filter( $all ) ), implode( ',', array_keys( array_filter( $all, static fn( $c ) => '' === $c ) ) ) );
	$GLOBALS['options']['neco_site'] = array( 'design' => array( 'headingStyle' => 'evil', 'heading3Style' => 'evil' ) );
	check( 'headings: unknown styles print nothing', '' === PartsStyle::css() );
	$GLOBALS['options']['neco_site'] = array( 'design' => array( 'headingStyle' => 'two-tone', 'heading3Style' => 'bar', 'heading4Style' => 'dot' ) );
	$css                             = PartsStyle::css();

	/* ---- 広告「目次の前」 ---- */
	$rules = array( 'position' => 'before-toc', 'nth' => 1, 'gap' => 0, 'max' => 3 );
	$with  = array(
		array( 'blockName' => 'core/paragraph' ),
		array( 'blockName' => 'core/heading', 'attrs' => array( 'level' => 2 ) ),
		array( 'blockName' => 'neco/toc' ),
		array( 'blockName' => 'core/heading', 'attrs' => array( 'level' => 2 ) ),
	);
	$without = array(
		array( 'blockName' => 'core/paragraph' ),
		array( 'blockName' => 'core/paragraph' ),
		array( 'blockName' => 'core/heading', 'attrs' => array( 'level' => 3 ) ),
		array( 'blockName' => 'core/heading', 'attrs' => array( 'level' => 2 ) ),
	);
	check( 'ad before toc: before the toc block', array( 2 ) === array_keys( AutoInsert::spots( $with, $rules ) ), json_encode( AutoInsert::spots( $with, $rules ) ) );
	check( 'ad before toc: no toc block → before the first heading', array( 2 ) === array_keys( AutoInsert::spots( $without, $rules ) ), json_encode( AutoInsert::spots( $without, $rules ) ) );
	check( 'ad before toc: no headings → none', array() === AutoInsert::spots( array( array( 'blockName' => 'core/paragraph' ) ), $rules ) );

	$out_dir = $argv[1] ?? '';
	if ( '' !== $out_dir ) {
		@mkdir( $out_dir, 0777, true ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
		$link = static fn( string $rel ): string => '<link rel="stylesheet" href="file://' . realpath( __DIR__ . '/../../' . $rel ) . '">';
		$page = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>genique-front</title>'
			. $link( 'packages/blocks/caption-box/style.css' ) . $link( 'packages/blocks/author-box/style.css' ) . $link( 'packages/blocks/post-cards/style.css' ) . $link( 'packages/blocks/hero/style.css' ) . $link( 'theme/assets/css/blocks/core-group.css' )
			. '<style>:root{--wp--preset--color--accent-1:#0e4ea3;--wp--preset--color--base-2:#f3f5f9;--wp--preset--color--border:#d5dae3}body{font-family:sans-serif;margin:0;line-height:1.7;color:#1e1e1e}.wp-site-blocks{max-width:1100px;margin:0 auto;padding:24px 16px}.cols{display:flex;gap:32px}.cols>main{flex:1 1 0;min-width:0}.cols>aside{flex:0 0 260px}@media (max-width:781px){.cols{display:block}}</style>'
			. '<style id="parts">' . $css . '</style></head><body><div class="wp-site-blocks"><div class="cols"><main><div class="wp-block-post-content">'
			. '<h2 class="wp-block-heading" id="h2">二色の下線の見出し（H2）</h2><h3 class="wp-block-heading" id="h3">左の線の見出し（H3）</h3><h4 class="wp-block-heading" id="h4">点の見出し（H4）</h4>'
			. '<h2 id="h2-classic">クラシックの本文の H2</h2><h2 class="wp-block-heading is-style-neco-plain" id="h2-own">自分のスタイルがある H2</h2>'
			. '<h2 class="wp-block-heading">見出し付きの囲み枠</h2>' . $boxes
			. '<h2 class="wp-block-heading">投稿カード（リスト）</h2>' . $list
			. '<h2 class="wp-block-heading">投稿カード（文字だけ）</h2>' . $text
			. '<h2 class="wp-block-heading">投稿カード（画像の上にカテゴリー）</h2>' . $cards
			. '<h2 class="wp-block-heading">著者ボックス</h2>' . $author
			. '<h2 class="wp-block-heading">ヒーローの模様</h2><div class="wp-block-neco-hero"><div class="neco-hero__slides"><div class="neco-hero-slide is-filter-mono has-layer has-pat-dots" id="slide" style="--neco-hero-min-height:260px;--neco-layer:linear-gradient(180deg,#000000,#0e4ea3);--neco-layer-o:0.5;--neco-pat-c:#ffffff;--neco-pat-o:0.4;--neco-pat-s:16px;--neco-pat-w:3px;background:#2a9d8f"><div class="neco-hero-slide__content"><h2 style="color:#fff;margin:0">模様と重ねる層</h2></div></div></div></div>'
			. str_repeat( '<p>本文のダミーです。追従するサイドバーの確認用に長く続きます。</p>', 40 )
			. '</div></main><aside class="wp-block-column" id="side"><div class="wp-block-template-part"><div class="wp-block-group" style="display:flex;flex-direction:column;gap:24px"><div class="wp-block-group">サイドバーの上のほう</div><div class="wp-block-group"><p>カテゴリー</p></div><div class="wp-block-group is-style-neco-sticky" id="sticky" style="padding:16px;background:#f3f5f9">追従する広告やおすすめ</div></div></div></aside></div></div></body></html>';
		file_put_contents( $out_dir . '/genique-front.html', $page ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		echo "page written to $out_dir\n";
	}

	echo $failures ? "\n$failures FAILED\n" : "\nall genique-front checks passed\n";
	exit( $failures ? 1 : 0 );
}
