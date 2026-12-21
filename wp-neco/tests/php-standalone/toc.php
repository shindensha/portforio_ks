<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) of 目次: heading ids (existing kept, no
 * duplicates), excluded classes, the nested list, the block marker filled with its own depth,
 * automatic insertion before the first heading (post types, minimum, page opt-out, block wins),
 * excerpts / feeds, and settings cleaning.
 * With an output path it also writes a public-like page for the browser check:
 * php tests/php-standalone/toc.php [out.html]
 */

namespace WPNeco\Core\Settings {
	/** Stand-in for the settings store (only the meta key). */
	final class Store {
		public const PAGE_META = '_neco_page';
		public const SCHEMA    = 1;
	}
}

namespace WPNeco\Core\Admin {
	/** Stand-in. */
	final class AdminPage {
		public const SLUG = 'wp-neco';
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	require __DIR__ . '/wp-stubs.php';
	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}
	$GLOBALS['options'] = array();
	$GLOBALS['meta']    = array();
	$GLOBALS['view']    = array( 'singular' => true, 'type' => 'post', 'id' => 7 );
	$GLOBALS['styles']  = array();
	$GLOBALS['filter']  = 'the_content';
	function get_option( $k, $d = false ) {
		return $GLOBALS['options'][ $k ] ?? $d;
	}
	function get_post_meta( $id, $key, $single = false ) {
		return $GLOBALS['meta'][ $id ][ $key ] ?? '';
	}
	function sanitize_key( $s ) {
		return strtolower( preg_replace( '/[^a-z0-9_\-]/i', '', (string) $s ) );
	}
	function sanitize_html_class( $s ) {
		return preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $s );
	}
	function wp_strip_all_tags( $s ) {
		return trim( strip_tags( (string) $s ) );
	}
	function doing_filter( $f ) {
		return $GLOBALS['filter'] === $f;
	}
	function is_feed() {
		return ! empty( $GLOBALS['view']['feed'] );
	}
	function is_singular( $types = '' ) {
		return ! empty( $GLOBALS['view']['singular'] ) && ( ! $types || in_array( $GLOBALS['view']['type'], (array) $types, true ) );
	}
	function is_front_page() {
		return ! empty( $GLOBALS['view']['front'] );
	}
	function get_the_ID() {
		return $GLOBALS['view']['id'];
	}
	function get_queried_object_id() {
		return $GLOBALS['view']['queried'] ?? $GLOBALS['view']['id'];
	}
	function post_password_required( $id ) {
		return false;
	}
	function is_admin() {
		return false;
	}
	function add_filter( ...$a ) {}
	function add_action( ...$a ) {}
	function generate_block_asset_handle( $name, $field ) {
		return 'neco-toc-style';
	}
	function wp_style_is( $h, $s ) {
		return true;
	}
	function wp_enqueue_style( $h ) {
		$GLOBALS['styles'][] = $h;
	}
	function wp_add_inline_style( $h, $css ) {
		$GLOBALS['inline'] = $css;
	}
	function get_block_wrapper_attributes( array $extra ) {
		$out = 'class="wp-block-neco-toc' . ( ! empty( $extra['class'] ) ? ' ' . $extra['class'] : '' ) . '"';
		unset( $extra['class'] );
		foreach ( $extra as $k => $v ) {
			$out .= ' ' . $k . '="' . esc_attr( $v ) . '"';
		}
		return $out;
	}

	require dirname( __DIR__, 2 ) . '/plugin/src/Modules/Blocks/Toc.php';
	use WPNeco\Modules\Blocks\Toc;

	function block( array $attributes ): string {
		ob_start();
		require dirname( __DIR__, 2 ) . '/packages/blocks/toc/render.php';
		return (string) ob_get_clean();
	}

	$body = '<p>はじめに</p>'
		. '<h2 class="wp-block-heading">ねこの<strong>種類</strong></h2><p>a</p>'
		. '<h3 class="wp-block-heading">長毛種</h3><p>b</p>'
		. '<h4 class="wp-block-heading">ペルシャ</h4><p>c</p>'
		. '<h3 class="wp-block-heading" id="short">短毛種</h3><p>d</p>'
		. '<h2 class="wp-block-heading neco-toc-exclude">広告</h2><p>e</p>'
		. '<h2 class="neco-heading is-level-2"><span class="neco-heading__text">ごはん &amp; おやつ</span></h2><p>f</p>'
		. '<h2 class="wp-block-heading"></h2>'
		. '<p id="toc-1">既存の id</p>'
		. '<h2 class="wp-block-heading skip-me">まとめ</h2><p>g</p>';

	/* ---- headings ---- */
	[ $html, $items ] = Toc::headings( $body, 3, array() );
	$texts            = array_column( $items, 'text' );
	check( 'headings: h2/h3 in order, h4 / excluded / empty left out', array( 'ねこの種類', '長毛種', '短毛種', 'ごはん & おやつ', 'まとめ' ) === $texts, json_encode( $texts, JSON_UNESCAPED_UNICODE ) );
	$ids = array_column( $items, 'id' );
	check( 'headings: existing id kept', 'short' === $ids[2] );
	check( 'headings: new ids avoid ids already on the page', ! in_array( 'toc-1', $ids, true ) && 5 === count( array_unique( $ids ) ), json_encode( $ids ) );
	check( 'headings: ids written to the headings', str_contains( $html, '<h2 class="wp-block-heading" id="' . $ids[0] . '">ねこの<strong>種類</strong></h2>' ) );
	check( 'headings: excluded heading untouched', str_contains( $html, '<h2 class="wp-block-heading neco-toc-exclude">広告</h2>' ) );
	[ , $items2 ] = Toc::headings( $body, 3, array( 'skip-me' ) );
	check( 'headings: classes from the settings excluded too', ! in_array( 'まとめ', array_column( $items2, 'text' ), true ) );

	/* ---- list ---- */
	$list = Toc::list_html( $items );
	check( 'list: nested', 1 === substr_count( $list, 'neco-toc__sub' ) && str_starts_with( $list, '<ol class="neco-toc__list">' ), $list );
	check( 'list: balanced tags', substr_count( $list, '<li' ) === substr_count( $list, '</li>' ) && substr_count( $list, '<ol' ) === substr_count( $list, '</ol>' ) );
	check( 'list: text escaped, links to ids', str_contains( $list, '>ごはん &amp; おやつ</a>' ) && str_contains( $list, 'href="#short"' ) );
	$deep = Toc::list_html(
		array(
			array( 'level' => 3, 'id' => 'a', 'text' => 'A' ),
			array( 'level' => 4, 'id' => 'b', 'text' => 'B' ),
			array( 'level' => 2, 'id' => 'c', 'text' => 'C' ),
		)
	);
	$many = array();
	foreach ( range( 1, 6 ) as $n ) {
		$many[] = array( 'level' => 2, 'id' => 'h' . $n, 'text' => '見出し' . $n );
		$many[] = array( 'level' => 3, 'id' => 's' . $n, 'text' => '小見出し' . $n );
	}
	$short = Toc::list_html( $many, 4 );
	check( 'more: top-level items after the 4th wait, their sub items with them', 2 === substr_count( $short, 'is-more' ) && str_contains( $short, '<li class="neco-toc__item is-level-2 is-more"><a href="#h5">' ) && ! str_contains( $short, 'is-level-3 is-more' ), $short );
	check( 'more: button with the total, balanced list', str_contains( $short, '<button type="button" class="neco-toc__more" aria-expanded="false" data-neco-toc-more>すべて表示（全 6 項目）</button>' ) && substr_count( $short, '<li' ) === substr_count( $short, '</li>' ) );
	check( 'more: short lists and 0 unchanged', Toc::list_html( $many, 6 ) === Toc::list_html( $many ) && ! str_contains( Toc::list_html( $many, 0 ), 'neco-toc__more' ) );
	check( 'more: setting cleaned', 0 === Toc::clean( array() )['more'] && 30 === Toc::clean( array( 'more' => 99 ) )['more'] && 0 === Toc::clean( array( 'more' => -3 ) )['more'] );
	check( 'list: starting deeper than H2 stays balanced', substr_count( $deep, '<li' ) === substr_count( $deep, '</li>' ) && substr_count( $deep, '<ol' ) === substr_count( $deep, '</ol>' ), $deep );

	/* ---- block ---- */
	$box = block( array( 'title' => '目次', 'maxLevel' => 2, 'collapsible' => true, 'initiallyOpen' => false, 'numbered' => true ) );
	check( 'block: marker, depth, closed details, numbered', str_contains( $box, Toc::MARKER ) && str_contains( $box, 'data-neco-toc-level="2"' ) && str_contains( $box, '<details class="neco-toc__details">' ) && str_contains( $box, 'is-numbered' ), $box );
	$GLOBALS['filter'] = 'render_block';
	check( 'block: nothing outside the page content', '' === block( array( 'maxLevel' => 2 ) ) );
	$GLOBALS['filter'] = 'the_content';
	$out               = Toc::filter( $box . $body );
	check( 'block: filled with H2 only', str_contains( $out, '>ねこの種類</a>' ) && ! str_contains( $out, '>長毛種</a>' ) && ! str_contains( $out, Toc::MARKER ) );
	check( 'block: heading ids added', (bool) preg_match( '/<h2 class="wp-block-heading" id="toc-\d+">ねこの/', $out ) );
	check( 'block: stylesheet and offset', in_array( 'neco-toc-style', $GLOBALS['styles'], true ) && ':root{--neco-toc-offset:80px}' === ( $GLOBALS['inline'] ?? '' ) );
	$none = Toc::filter( $box . '<p>見出しなし</p>' );
	check( 'block: removed when there are no headings', ! str_contains( $none, 'wp-block-neco-toc' ) && str_contains( $none, '見出しなし' ) );
	$GLOBALS['filter'] = 'get_the_excerpt';
	$ex                = Toc::filter( $box . $body );
	check( 'excerpt: block removed, headings untouched', ! str_contains( $ex, 'wp-block-neco-toc' ) && $ex === $body );
	$GLOBALS['filter'] = 'the_content';

	/* ---- automatic ---- */
	check( 'auto: off by default', $body === Toc::filter( $body ) );
	$GLOBALS['options']['neco_toc'] = array( 'auto' => true, 'min' => 3, 'maxLevel' => 3, 'title' => 'この記事の内容', 'collapsible' => false );
	$auto                           = Toc::filter( $body );
	$at                             = strpos( $auto, '<nav class="wp-block-neco-toc is-auto"' );
	check( 'auto: inserted before the first heading', false !== $at && $at === strpos( $auto, '<p>はじめに</p>' ) + strlen( '<p>はじめに</p>' ), substr( $auto, 0, 300 ) );
	check( 'auto: title, not collapsible', str_contains( $auto, '<p class="neco-toc__title">この記事の内容</p>' ) && ! str_contains( $auto, '<details' ) );
	$GLOBALS['options']['neco_toc']['min'] = 9;
	check( 'auto: needs the minimum number of headings', $body === Toc::filter( $body ) );
	$GLOBALS['options']['neco_toc']['min'] = 2;
	$GLOBALS['view']['type']               = 'page';
	check( 'auto: only for the chosen post types', $body === Toc::filter( $body ) );
	$GLOBALS['view']['type']              = 'post';
	$GLOBALS['meta'][7]['_neco_page']     = array( 'toc' => array( 'off' => true ) );
	check( 'auto: page opt-out', $body === Toc::filter( $body ) );
	$GLOBALS['meta']                      = array();
	$GLOBALS['view']['queried']           = 99;
	check( 'auto: not for other posts shown on the page', $body === Toc::filter( $body ) );
	unset( $GLOBALS['view']['queried'] );
	$with_block = Toc::filter( $box . $body );
	check( 'auto: a page with the block gets only the block', 1 === substr_count( $with_block, 'wp-block-neco-toc' ) );
	$GLOBALS['view']['feed'] = true;
	check( 'auto: not in feeds', $body === Toc::filter( $body ) );
	unset( $GLOBALS['view']['feed'] );

	/* ---- settings ---- */
	$clean = Toc::clean( array( 'min' => 99, 'maxLevel' => 1, 'offset' => -5, 'exclude' => 'a, b<x> a', 'title' => ' ' ) );
	check( 'settings: bounded and cleaned', 20 === $clean['min'] && 2 === $clean['maxLevel'] && 0 === $clean['offset'] && 'a bx' === $clean['exclude'] && '目次' === $clean['title'], json_encode( $clean, JSON_UNESCAPED_UNICODE ) );
	check( 'settings: defaults', array( 'post' ) === Toc::clean( array() )['postTypes'] && Toc::clean( array() )['collapsible'] && Toc::clean( array() )['open'] );

	/* ---- browser page ---- */
	if ( isset( $argv[1] ) ) {
		$GLOBALS['options']['neco_toc'] = array( 'offset' => 120 );
		$long                           = str_repeat( '<p>' . str_repeat( 'ねこは かわいい。', 40 ) . '</p>', 4 );
		$content                        = block( array( 'title' => '目次', 'maxLevel' => 3, 'collapsible' => true, 'initiallyOpen' => true, 'numbered' => true ) )
			. '<h2 class="wp-block-heading">ねこの種類</h2>' . $long
			. '<h3 class="wp-block-heading">長毛種</h3>' . $long
			. '<h3 class="wp-block-heading">短毛種</h3>' . $long
			. '<h2 class="wp-block-heading">ごはん</h2>' . $long
			. '<h2 class="wp-block-heading">まとめ</h2>' . $long . $long;
		$content                        = Toc::filter( $content );
		$GLOBALS['inline']              = ':root{--neco-toc-offset:' . Toc::settings()['offset'] . 'px}';
		$css                            = file_get_contents( dirname( __DIR__, 2 ) . '/packages/blocks/toc/style.css' );
		$html                           = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}header{position:fixed;top:0;left:0;right:0;height:100px;background:#333;color:#fff;z-index:5}main{max-width:760px;margin:0 auto;padding:120px 20px 20px}' . $css . $GLOBALS['inline'] . '</style></head><body><header>固定ヘッダー</header><main class="entry-content">' . $content . '</main></body></html>';
		file_put_contents( $argv[1], $html ); // phpcs:ignore
	}

	echo $failures ? "\n$failures failure(s)\n" : "\nall passed\n";
	exit( $failures ? 1 : 0 );
}
