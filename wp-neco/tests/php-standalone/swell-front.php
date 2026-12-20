<?php
/**
 * Stand-alone page writer (plain PHP, no WordPress) for the browser checks of the third set of
 * features: タブ, ふきだし, PR 表記, the short 目次, a file link card, the left sidebar, the
 * published / updated dates and the view counter script. Also checks the balloon and tab
 * markup.
 * php tests/php-standalone/swell-front.php [out-dir]
 */

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	define( 'NECO_URL', 'https://example.jp/wp-content/plugins/wp-neco-core/' );
	define( 'NECO_VERSION', '0.1.0' );
	define( 'NECO_REST_NAMESPACE', 'neco/v1' );
	define( 'HOUR_IN_SECONDS', 3600 );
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
	$GLOBALS['footer']  = array();
	$GLOBALS['view']    = array();
	function get_option( $k, $d = false ) {
		return $GLOBALS['options'][ $k ] ?? $d;
	}
	function apply_filters( $hook, $value, ...$args ) {
		return $value;
	}
	function add_filter() {}
	function add_action( $hook, $cb = null ) {
		if ( 'wp_footer' === $hook ) {
			$GLOBALS['footer'][] = $cb;
		}
	}
	function wp_print_inline_script_tag( $js, $attrs = array() ) {
		echo '<script id="' . $attrs['id'] . '">' . $js . '</script>';
	}
	function wp_unique_id( $prefix = '' ) {
		static $n = 0;
		return $prefix . ( ++$n );
	}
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
	function wp_get_attachment_image( $id, $size = '', $icon = false, $attr = array() ) {
		$svg = 'data:image/svg+xml,' . rawurlencode( '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#f2c94c"/><circle cx="32" cy="26" r="12" fill="#7a5c00"/><rect x="14" y="42" width="36" height="22" rx="11" fill="#7a5c00"/></svg>' );
		return 5 === (int) $id ? '<img src="' . $svg . '" class="' . esc_attr( $attr['class'] ?? '' ) . '" alt="" width="64" height="64">' : '';
	}
	function wp_rand() {
		return random_int( 0, 999999 );
	}
	function wp_kses_post( $s ) {
		return (string) $s;
	}
	function wp_parse_url( $url, $c = -1 ) {
		return parse_url( $url, $c );
	}
	function add_query_arg( $k, $v, $url ) {
		return $url;
	}
	function is_singular( $t = null ) {
		return ! empty( $GLOBALS['view']['is_singular'] );
	}
	function is_preview() {
		return false;
	}
	function is_user_logged_in() {
		return false;
	}
	function get_queried_object_id() {
		return 42;
	}
	function get_post( $id ) {
		return 42 === (int) $id ? (object) array( 'ID' => 42, 'post_type' => 'post', 'post_status' => 'publish', 'post_password' => '' ) : null;
	}
	function rest_url( $p = '' ) {
		return 'https://example.jp/wp-json/' . $p;
	}

	/** Stand-in block: name, attributes, inner blocks, render(). */
	final class Fake_Block {
		public string $name;
		public array $attributes;
		public array $inner_blocks;
		public string $html;
		public function __construct( string $name, array $attributes, string $html = '', array $inner = array() ) {
			$this->name         = $name;
			$this->attributes   = $attributes;
			$this->html         = $html;
			$this->inner_blocks = $inner;
		}
		public function render(): string {
			return $this->html;
		}
	}
	function render_file( string $block, array $attributes, string $content = '', ?Fake_Block $instance = null ): string {
		$GLOBALS['block_name'] = $block;
		$file                  = __DIR__ . '/../../packages/blocks/' . explode( '/', $block )[1] . '/render.php';
		return ( static function () use ( $file, $attributes, $content, $instance ): string {
			$block = $instance;
			ob_start();
			include $file;
			return (string) ob_get_clean();
		} )();
	}

	use WPNeco\Modules\Article\Pr;
	use WPNeco\Modules\Article\Views;
	use WPNeco\Modules\Blocks\Toc;

	/* ---- tabs ---- */
	$tabs = render_file(
		'neco/tabs',
		array( 'tabStyle' => 'underline', 'justify' => 'start', 'label' => '記事の切り替え' ),
		'',
		new Fake_Block(
			'neco/tabs',
			array(),
			'',
			array(
				new Fake_Block( 'neco/tab', array( 'title' => '新着記事' ), '<ul><li>新しい記事 A</li><li>新しい記事 B</li></ul>' ),
				new Fake_Block( 'neco/tab', array( 'title' => '人気記事' ), '<ul><li>人気の記事 X</li></ul><p id="deep-link">人気のまとめ</p>' ),
				new Fake_Block( 'neco/tab', array( 'title' => '' ), '<p>名前のないタブにだけある言葉：ねこじゃらし</p>' ),
			)
		)
	);
	check( 'tabs: a tab list with three tabs, first chosen', 3 === substr_count( $tabs, 'role="tab"' ) && str_contains( $tabs, 'role="tablist" aria-label="記事の切り替え"' ) && 1 === substr_count( $tabs, 'aria-selected="true"' ), $tabs );
	check( 'tabs: panels linked to their tabs, later ones hidden until found', 2 === substr_count( $tabs, 'hidden="until-found"' ) && str_contains( $tabs, 'id="neco-tabs-1-panel-2" aria-labelledby="neco-tabs-1-tab-2"' ) );
	check( 'tabs: untitled tab gets a number', str_contains( $tabs, '>タブ 3</button>' ) );
	check( 'tabs: nothing without tabs', '' === render_file( 'neco/tabs', array(), '', new Fake_Block( 'neco/tabs', array() ) ) );
	$tabs2 = render_file( 'neco/tabs', array( 'tabStyle' => 'pill', 'justify' => 'stretch' ), '', new Fake_Block( 'neco/tabs', array(), '', array( new Fake_Block( 'neco/tab', array( 'title' => 'A' ), '<p>a</p>' ), new Fake_Block( 'neco/tab', array( 'title' => 'B' ), '<p>b</p>' ) ) ) );
	check( 'tabs: two blocks on a page get their own ids', str_contains( $tabs2, 'neco-tabs-2-tab-1' ) && str_contains( $tabs2, 'is-tabs-pill is-justify-stretch' ) );

	/* ---- balloons ---- */
	$GLOBALS['options']['neco_speakers'] = array(
		array( 'id' => 'neko', 'name' => 'ねこ先生', 'image' => 5, 'shape' => 'circle', 'position' => 'left', 'color' => 'yellow' ),
		array( 'id' => 'inu', 'name' => 'いぬ', 'image' => 0, 'shape' => 'square', 'position' => 'right', 'color' => 'blue' ),
	);
	$b1 = render_file( 'neco/balloon', array( 'speaker' => 'neko', 'name' => '古い名前' ), '<p>こんにちは。今日は<strong>ふきだし</strong>の話です。</p>' );
	$b2 = render_file( 'neco/balloon', array( 'speaker' => 'inu' ), '<p>ぼくは右から話します。少し長めのセリフで、ふきだしが二行以上になったときの見え方も確かめます。</p>' );
	$b3 = render_file( 'neco/balloon', array( 'speaker' => 'gone', 'name' => '<消えた人>', 'image' => 0, 'bubble' => 'think', 'position' => 'right', 'color' => 'white' ), '<p>うーん、どうしようかな。</p>' );
	$b4 = render_file( 'neco/balloon', array( 'speaker' => 'neko', 'position' => 'right', 'color' => 'green' ), '<p>今回だけ右から。</p>' );
	check( 'balloon: registered person (name, picture, look)', str_contains( $b1, 'is-left is-speech is-color-yellow is-shape-circle' ) && str_contains( $b1, '>ねこ先生</span>' ) && ! str_contains( $b1, '古い名前' ) && str_contains( $b1, 'class="neco-balloon__img"' ), $b1 );
	check( 'balloon: no picture → first letter; square; registered side', str_contains( $b2, '<span class="neco-balloon__initial" aria-hidden="true">い</span>' ) && str_contains( $b2, 'is-right is-speech is-color-blue is-shape-square' ) );
	check( 'balloon: deleted person → name kept in the block, escaped', str_contains( $b3, '&lt;消えた人&gt;' ) && str_contains( $b3, 'is-right is-think is-color-white' ) );
	check( 'balloon: the block can change side and color', str_contains( $b4, 'is-right is-speech is-color-green' ) );
	$c = \WPNeco\Modules\Article\Speakers::clean(
		array(
			array( 'name' => ' ' ),
			array( 'id' => 'NEKO!', 'name' => '<b>ねこ</b>', 'color' => 'purple', 'shape' => 'x', 'position' => 'right' ),
			array( 'id' => 'neko', 'name' => '二人目' ),
			array( 'id' => 'x1', 'name' => '消す', 'delete' => '1' ),
		)
	);
	check( 'speakers: empty and deleted rows dropped, values cleaned, ids unique', 2 === count( $c ) && 'neko' === $c[0]['id'] && 'ねこ' === $c[0]['name'] && 'gray' === $c[0]['color'] && 'circle' === $c[0]['shape'] && 'right' === $c[0]['position'] && 'neko' !== $c[1]['id'] && '' !== $c[1]['id'], json_encode( $c, JSON_UNESCAPED_UNICODE ) );

	/* ---- link card for a file ---- */
	$card = render_file( 'neco/smart-embed', array( 'url' => 'https://www.city.example.lg.jp/files/案内.pdf', 'kind' => 'card', 'title' => '案内.pdf', 'description' => 'PDF ファイル', 'siteName' => 'www.city.example.lg.jp', 'fileType' => 'PDF', 'aspectRatio' => '16/9' ) );
	check( 'file card: type label before the site', str_contains( $card, '<span class="neco-embed__site"><span class="neco-embed__file">PDF</span>www.city.example.lg.jp</span>' ), $card );
	$manual = render_file( 'neco/smart-embed', array( 'url' => 'https://blocked.example.jp/page', 'kind' => 'card', 'title' => '手で入れたタイトル', 'description' => '取得できなかったので説明を書きました', 'siteName' => '', 'aspectRatio' => '16/9' ) );
	check( 'typed-in card: no site name → host', str_contains( $manual, '>手で入れたタイトル<' ) && str_contains( $manual, '<span class="neco-embed__site">blocked.example.jp</span>' ) );

	/* ---- PR notice, short table of contents, view counter ---- */
	$GLOBALS['options']['neco_article'] = array(
		'pr'    => array( 'mode' => 'all', 'style' => 'box' ),
		'views' => array( 'enabled' => true ),
	);
	$pr    = Pr::markup();
	$items = array();
	foreach ( array( 'ねこの種類', '毎日のごはん', 'トイレの選び方', '爪とぎ', 'おもちゃ', 'まとめ' ) as $n => $text ) {
		$items[] = array( 'level' => 2, 'id' => 'h' . $n, 'text' => $text );
		$items[] = array( 'level' => 3, 'id' => 's' . $n, 'text' => $text . 'のポイント' );
	}
	$toc = '<nav class="wp-block-neco-toc is-auto" aria-label="目次">' . Toc::inner( '目次', true, true, Toc::list_html( $items, 3 ) ) . '</nav>';
	ob_start();
	foreach ( $GLOBALS['footer'] as $cb ) {
		$cb();
	}
	$footer               = (string) ob_get_clean();
	$GLOBALS['view']      = array( 'is_singular' => true );
	ob_start();
	Views::script();
	$views = (string) ob_get_clean();
	check( 'page parts ready', str_contains( $footer, 'data-neco-toc-more' ) && str_contains( $views, 'sendBeacon' ) && str_contains( $pr, 'neco-pr is-style-box' ) );

	$out_dir = $argv[1] ?? '';
	if ( '' !== $out_dir ) {
		@mkdir( $out_dir, 0777, true ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
		$css  = static fn( string $rel ): string => '<link rel="stylesheet" href="file://' . realpath( __DIR__ . '/../../' . $rel ) . '">';
		$head = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>swell-front</title>'
			. $css( 'packages/blocks/tabs/style.css' ) . $css( 'packages/blocks/balloon/style.css' ) . $css( 'packages/blocks/toc/style.css' ) . $css( 'packages/blocks/smart-embed/style.css' )
			. $css( 'theme/assets/css/blocks/core-columns.css' ) . $css( 'theme/assets/css/blocks/core-post-date.css' )
			. '<style>' . Pr::css() . 'body{font-family:sans-serif;margin:24px auto;max-width:880px;padding:0 16px;line-height:1.7;color:#1e1e1e}.wp-block-columns{display:flex;gap:32px}.wp-block-column{min-width:0}@media (max-width:781px){.wp-block-columns{flex-wrap:wrap}.wp-block-column{flex-basis:100%!important}}.wp-block-group.meta{display:flex;gap:12px;font-size:14px}</style></head>';
		$page = $head . '<body class="single"><main>'
			. '<div class="wp-block-group meta"><div class="wp-block-post-date is-neco-published"><time datetime="2026-01-05">2026年1月5日</time></div><div class="wp-block-post-date is-neco-modified"><time datetime="2026-12-01">2026年12月1日</time></div></div>'
			. $pr . $toc . '<h2>タブ</h2>' . $tabs . $tabs2 . '<h2>ふきだし</h2>' . $b1 . $b2 . $b3 . $b4
			. '<h2>ファイルのカード</h2>' . $card . $manual
			. '<h2>サイドバー（左）</h2><div class="wp-block-columns is-style-neco-sidebar-left" id="cols"><div class="wp-block-column" style="flex-basis:70%" id="main-col"><p>本文の列です。</p></div><div class="wp-block-column" style="flex-basis:30%" id="side-col"><p>サイドバー</p></div></div>'
			. '</main>' . $footer . $views . '</body></html>';
		file_put_contents( $out_dir . '/swell-front.html', $page ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		echo "page written to $out_dir\n";
	}

	echo $failures ? "\n$failures FAILED\n" : "\nall swell-front checks passed\n";
	exit( $failures ? 1 : 0 );
}
