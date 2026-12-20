<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) of the SEO・計測 module and AdSense auto ads:
 * page settings sanitising, description / OGP / canonical / noindex per view, the JSON-LD graph
 * and breadcrumbs (skipped when the block wrote them), code insertion by place / device / admin,
 * other SEO plugins taking over, and the auto ads library loaded once.
 * php tests/php-standalone/seo.php
 */

namespace WPNeco\Core\Settings {
	/** Stand-in for the settings store (only the meta key). */
	final class Store {
		public const PAGE_META = '_neco_page';
		public const SCHEMA    = 1;
	}
}

namespace WPNeco\Core\Security {
	/** Stand-in: enum check only. */
	final class Sanitizer {
		public static function enum( $v, array $o ) {
			return in_array( $v, $o, true ) ? $v : null;
		}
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

	/* ---- WordPress stand-ins driven by $GLOBALS['view'] ---- */
	$GLOBALS['options'] = array();
	$GLOBALS['meta']    = array();
	$GLOBALS['view']    = array();
	$GLOBALS['hooks']   = array();
	function view( string $k ): bool {
		return ! empty( $GLOBALS['view'][ $k ] );
	}
	function get_option( $k, $d = false ) {
		return $GLOBALS['options'][ $k ] ?? $d;
	}
	function get_post_meta( $id, $key, $single = false ) {
		return $GLOBALS['meta'][ $id ][ $key ] ?? '';
	}
	function apply_filters( $hook, $value, ...$args ) {
		return $value;
	}
	function add_filter( $hook, $cb, $p = 10, $n = 1 ) {
		$GLOBALS['hooks'][ $hook ][] = $cb;
	}
	function add_action( $hook, $cb, $p = 10, $n = 1 ) {
		$GLOBALS['hooks'][ $hook ][] = $cb;
	}
	function do_action( $hook ) {
		foreach ( $GLOBALS['hooks'][ $hook ] ?? array() as $cb ) {
			$cb();
		}
	}
	foreach ( array( 'is_singular', 'is_front_page', 'is_home', 'is_category', 'is_tag', 'is_tax', 'is_author', 'is_date', 'is_search', 'is_404', 'is_paged', 'is_attachment', 'is_post_type_archive', 'is_feed', 'is_embed', 'is_preview', 'is_admin', 'is_archive', 'is_page', 'is_user_logged_in', 'wp_is_mobile' ) as $fn ) {
		eval( "function $fn() { return view( '$fn' ); }" ); // phpcs:ignore
	}
	function wp_is_serving_rest_request() {
		return false;
	}
	function current_user_can( $cap ) {
		return view( 'can_' . $cap );
	}
	class WP_Post {
		public $ID;
		public $post_type    = 'post';
		public $post_excerpt = '';
		public $post_content = '';
		public $post_author  = 2;
		public $post_title   = '';
		public function __construct( array $a ) {
			foreach ( $a as $k => $v ) {
				$this->$k = $v;
			}
		}
	}
	class WP_Term {
		public $term_id;
		public $name;
		public $taxonomy = 'category';
		public function __construct( array $a ) {
			foreach ( $a as $k => $v ) {
				$this->$k = $v;
			}
		}
	}
	function get_queried_object() {
		return $GLOBALS['view']['object'] ?? null;
	}
	function get_queried_object_id() {
		$o = get_queried_object();
		return $o instanceof WP_Post ? $o->ID : 0;
	}
	function home_url( $p = '/' ) {
		return 'https://example.jp' . $p;
	}
	function get_bloginfo( $k ) {
		return 'name' === $k ? 'ねこサイト' : 'ねこの暮らしを伝えるサイト';
	}
	function get_locale() {
		return 'ja';
	}
	function wp_strip_all_tags( $s ) {
		return trim( strip_tags( (string) $s ) );
	}
	function strip_shortcodes( $s ) {
		return preg_replace( '/\[[^\]]+\]/', '', (string) $s );
	}
	function excerpt_remove_blocks( $s ) {
		return preg_replace( '/<!--.*?-->/s', '', (string) $s );
	}
	function post_password_required( $p ) {
		return false;
	}
	function wp_get_canonical_url( $p ) {
		return 'https://example.jp/' . $p->ID . '/';
	}
	function get_permalink( $p ) {
		$id = is_object( $p ) ? $p->ID : $p;
		return 'https://example.jp/' . $id . '/';
	}
	function get_the_title( $p ) {
		$id = is_object( $p ) ? $p->ID : $p;
		return $GLOBALS['titles'][ $id ] ?? ( is_object( $p ) ? $p->post_title : '' );
	}
	function get_post_time( $f, $gmt, $p ) {
		return '2026-12-01T09:00:00+00:00';
	}
	function get_post_modified_time( $f, $gmt, $p ) {
		return '2026-12-10T09:00:00+00:00';
	}
	function get_post_thumbnail_id( $p ) {
		return $GLOBALS['thumb'][ $p->ID ] ?? 0;
	}
	function get_theme_mod( $k ) {
		return $GLOBALS['options']['theme_mod_' . $k] ?? 0;
	}
	function wp_get_attachment_image_src( $id, $size ) {
		return $id ? array( 'https://example.jp/img-' . $id . '.jpg', 1200, 630 ) : false;
	}
	function term_description() {
		return '<p>ねこの[gallery]カテゴリーです。</p>';
	}
	function get_the_author_meta( $k, $id ) {
		return 'display_name' === $k ? 'しんでん' : '';
	}
	function get_author_posts_url( $id ) {
		return 'https://example.jp/author/' . $id . '/';
	}
	function get_term_link( $t ) {
		return 'https://example.jp/category/' . $t->term_id . '/';
	}
	function get_query_var( $k ) {
		return $GLOBALS['view']['qv'][ $k ] ?? '';
	}
	function get_pagenum_link( $n, $esc = true ) {
		return 'https://example.jp/category/5/page/' . $n . '/';
	}
	function wp_get_document_title() {
		return 'カテゴリー – ねこサイト';
	}
	function is_post_type_hierarchical( $t ) {
		return 'page' === $t;
	}
	function get_post_ancestors( $p ) {
		return $GLOBALS['ancestors'][ $p->ID ] ?? array();
	}
	function get_the_category( $id ) {
		return $GLOBALS['cats'][ $id ] ?? array();
	}
	function get_ancestors( $id, $tax, $type ) {
		return $GLOBALS['term_parents'][ $id ] ?? array();
	}
	function get_term( $id, $tax ) {
		return new WP_Term( array( 'term_id' => $id, 'name' => 'カテゴリー' . $id ) );
	}
	function maybe_unserialize( $v ) {
		return $v;
	}
	function sanitize_key( $s ) {
		return strtolower( preg_replace( '/[^a-z0-9_\-]/i', '', (string) $s ) );
	}
	function esc_url_raw_ok( $s ) {
		return $s;
	}

	require dirname( __DIR__, 2 ) . '/plugin/src/Core/Settings/PageMeta.php';
	foreach ( array( 'Settings', 'Head', 'Schema', 'CodeInsert' ) as $class ) {
		require dirname( __DIR__, 2 ) . '/plugin/src/Modules/Seo/' . $class . '.php';
	}
	require dirname( __DIR__, 2 ) . '/plugin/src/Modules/Ads/Ads.php';
	require dirname( __DIR__, 2 ) . '/plugin/src/Modules/Ads/AutoAds.php';

	use WPNeco\Core\Settings\PageMeta;
	use WPNeco\Modules\Seo\Head;
	use WPNeco\Modules\Seo\Schema;
	use WPNeco\Modules\Seo\CodeInsert;
	use WPNeco\Modules\Seo\Settings;
	use WPNeco\Modules\Ads\AutoAds;

	function tag_map(): array {
		$out = array();
		foreach ( Head::tags() as $t ) {
			$out[ $t[1] ] = $t[2];
		}
		return $out;
	}
	function out( callable $fn ): string {
		ob_start();
		$fn();
		return (string) ob_get_clean();
	}

	/* ---- page settings ---- */
	$clean = PageMeta::sanitize(
		array(
			'seo'    => array(
				'title'       => '  <b>検索用</b>タイトル ',
				'description' => "改行\n\nを含む   説明",
				'noindex'     => 1,
				'ogImage'     => '42',
				'extra'       => 'x',
			),
			'images' => array( 'hover' => 'zoom' ),
		)
	);
	check( 'seo: title cleaned', 'タイトル' !== ( $clean['seo']['title'] ?? '' ) && '検索用タイトル' === ( $clean['seo']['title'] ?? '' ), json_encode( $clean ) );
	check( 'seo: description whitespace folded', '改行 を含む 説明' === ( $clean['seo']['description'] ?? '' ), json_encode( $clean ) );
	check( 'seo: noindex / image kept, unknown dropped', true === $clean['seo']['noindex'] && 42 === $clean['seo']['ogImage'] && ! isset( $clean['seo']['extra'] ) );
	check( 'seo: other keys untouched', 'zoom' === ( $clean['images']['hover'] ?? '' ) );
	$empty = PageMeta::sanitize( array( 'seo' => array( 'title' => ' ', 'noindex' => false ) ) );
	check( 'seo: empty settings store nothing', ! isset( $empty['seo'] ) );

	/* ---- a post ---- */
	$post                      = new WP_Post( array( 'ID' => 10, 'post_title' => 'ねこの写真', 'post_content' => '<!-- wp:paragraph --><p>今日は[caption]ねこ' . str_repeat( 'ねこ', 100 ) . '</p><!-- /wp:paragraph -->' ) );
	$GLOBALS['titles'][10]     = 'ねこの写真';
	$GLOBALS['thumb'][10]      = 7;
	$GLOBALS['cats'][10]       = array( new WP_Term( array( 'term_id' => 5, 'name' => '日記' ) ) );
	$GLOBALS['term_parents'][5] = array( 3 );
	$GLOBALS['view']           = array( 'is_singular' => true, 'object' => $post );
	$tags                      = tag_map();
	check( 'post: description from content, blocks/shortcodes removed, ~120 chars', isset( $tags['description'] ) && str_starts_with( $tags['description'], '今日はねこ' ) && 121 === mb_strlen( $tags['description'] ) && str_ends_with( $tags['description'], '…' ), $tags['description'] ?? '' );
	check( 'post: og:type article + times', 'article' === $tags['og:type'] && isset( $tags['article:published_time'], $tags['article:modified_time'] ) );
	check( 'post: og:url canonical, og:image = featured', 'https://example.jp/10/' === $tags['og:url'] && 'https://example.jp/img-7.jpg' === $tags['og:image'] && '1200' === $tags['og:image:width'] );
	check( 'post: no extra canonical (WordPress writes it)', ! isset( $tags['canonical'] ) );
	check( 'post: twitter card large', 'summary_large_image' === $tags['twitter:card'] );
	check( 'post: robots untouched', array() === Head::robots( array() ) );
	check( 'post: document title untouched', 'X' === Head::title( 'X' ) );

	$GLOBALS['meta'][10]['_neco_page'] = array( 'seo' => array( 'title' => '検索用', 'description' => '手書きの説明', 'noindex' => true, 'ogImage' => 9 ) );
	$tags                              = tag_map();
	check( 'post own: description, og:title and image from the page', '手書きの説明' === $tags['description'] && '検索用' === $tags['og:title'] && 'https://example.jp/img-9.jpg' === $tags['og:image'] );
	check( 'post own: search title used as is', '検索用' === Head::title( 'X' ) );
	$robots = Head::robots( array( 'max-image-preview' => 'large' ) );
	check( 'post own: noindex, follow', ! empty( $robots['noindex'] ) && ! empty( $robots['follow'] ) && 'large' === $robots['max-image-preview'] );

	$graph = Schema::graph();
	$types = array_column( $graph['@graph'], '@type' );
	check( 'schema: WebSite + Organization + BlogPosting', array( 'WebSite', 'Organization', 'BlogPosting' ) === $types, json_encode( $types ) );
	$article = $graph['@graph'][2];
	check( 'schema: article headline / author / publisher', '検索用' === $article['headline'] && 'しんでん' === $article['author']['name'] && 'https://example.jp/#organization' === $article['publisher']['@id'] );
	$crumbs = Schema::breadcrumb_items();
	check( 'breadcrumbs: home > parent cat > cat > post', array( 'ホーム', 'カテゴリー3', '日記', 'ねこの写真' ) === array_column( $crumbs, 0 ), json_encode( $crumbs, JSON_UNESCAPED_UNICODE ) );
	$GLOBALS['options']['neco_seo'] = array();
	$html                           = out( array( Schema::class, 'print_breadcrumbs' ) );
	check( 'breadcrumbs: written when no block', str_contains( $html, '"BreadcrumbList"' ) && str_contains( $html, '"position":4' ) );
	Schema::hooks();
	do_action( 'neco_breadcrumbs_structured_data' );
	check( 'breadcrumbs: skipped when the block wrote them', '' === out( array( Schema::class, 'print_breadcrumbs' ) ) );

	/* ---- a page that is the front page ---- */
	$front                 = new WP_Post( array( 'ID' => 2, 'post_type' => 'page', 'post_title' => 'ホーム' ) );
	$GLOBALS['view']       = array( 'is_singular' => true, 'is_front_page' => true, 'is_page' => true, 'object' => $front );
	$GLOBALS['options']['neco_seo'] = array( 'homeDescription' => 'トップの説明', 'ogImage' => 50, 'twitterSite' => '@neco_site', 'orgType' => 'Person', 'orgName' => 'しんでん' );
	$tags                  = tag_map();
	check( 'front: home description, website type, default image', 'トップの説明' === $tags['description'] && 'website' === $tags['og:type'] && 'https://example.jp/img-50.jpg' === $tags['og:image'] && 'ねこサイト' === $tags['og:title'] );
	check( 'front: twitter:site with @', '@neco_site' === ( $tags['twitter:site'] ?? '' ) );
	$graph = Schema::graph();
	check( 'front: Person + WebPage', 'Person' === $graph['@graph'][1]['@type'] && 'しんでん' === $graph['@graph'][1]['name'] && 'WebPage' === $graph['@graph'][2]['@type'] );
	check( 'front: no breadcrumbs', array() === Schema::breadcrumb_items() );

	/* ---- category list, page 2 ---- */
	$GLOBALS['options']['neco_seo'] = array( 'noindex' => array( 'tag', 'paged', 'bogus' ) );
	check( 'settings: unknown noindex kinds dropped', array( 'tag', 'paged' ) === Settings::get()['noindex'] );
	$cat             = new WP_Term( array( 'term_id' => 5, 'name' => '日記' ) );
	$GLOBALS['view'] = array( 'is_category' => true, 'is_archive' => true, 'object' => $cat, 'qv' => array( 'paged' => 1 ) );
	$tags            = tag_map();
	check( 'category: term description, canonical, website', 'ねこのカテゴリーです。' === $tags['description'] && 'https://example.jp/category/5/' === $tags['canonical'] && 'website' === $tags['og:type'] && 'https://example.jp/category/5/' === $tags['og:url'] );
	$GLOBALS['view'] = array( 'is_category' => true, 'is_archive' => true, 'is_paged' => true, 'object' => $cat, 'qv' => array( 'paged' => 2 ) );
	check( 'category page 2: noindex when chosen', ! empty( Head::robots( array() )['noindex'] ) );
	check( 'category page 2: no canonical while noindex', ! isset( tag_map()['canonical'] ) );
	$GLOBALS['options']['neco_seo'] = array();
	check( 'category page 2: canonical to page 2 otherwise', 'https://example.jp/category/5/page/2/' === ( tag_map()['canonical'] ?? '' ) );
	$GLOBALS['view'] = array( 'is_search' => true );
	check( 'search: no canonical, no description', array() === array_intersect_key( tag_map(), array( 'canonical' => 1, 'description' => 1 ) ) );

	/* ---- switches ---- */
	$GLOBALS['options']['neco_seo'] = array( 'meta' => false, 'ogp' => false );
	$GLOBALS['view']                = array( 'is_singular' => true, 'object' => $post );
	check( 'switches: meta and OGP off', array() === Head::tags() );
	$GLOBALS['options']['neco_seo'] = array();
	$GLOBALS['view']                = array( 'is_404' => true );
	check( '404: nothing printed', '' === out( array( Head::class, 'print' ) ) );

	/* ---- other SEO plugin ---- */
	$GLOBALS['hooks'] = array();
	Head::hooks();
	check( 'own hooks: head tags and title registered', isset( $GLOBALS['hooks']['wp_head'], $GLOBALS['hooks']['pre_get_document_title'] ) );
	define( 'WPSEO_VERSION', '99' );
	check( 'other plugin detected', 'Yoast SEO' === Settings::other_plugin() );
	$GLOBALS['hooks'] = array();
	Head::hooks();
	Schema::hooks();
	check( 'other plugin: no head tags / title / JSON-LD', ! isset( $GLOBALS['hooks']['wp_head'] ) && ! isset( $GLOBALS['hooks']['pre_get_document_title'] ) && ! isset( $GLOBALS['hooks']['wp_footer'] ) );
	check( 'other plugin: noindex still honoured', isset( $GLOBALS['hooks']['wp_robots'] ) );

	/* ---- code insertion ---- */
	$GLOBALS['options']['neco_code_insert'] = array(
		'places' => array(
			'analytics' => array( 'code' => '<script>ga()</script>', 'device' => 'all' ),
			'head'      => array( 'code' => '<meta name="google-site-verification" content="abc">', 'device' => 'all' ),
			'bodyOpen'  => array( 'code' => '<noscript>gtm</noscript>', 'device' => 'mobile' ),
			'footer'    => array( 'code' => '  ', 'device' => 'all' ),
		),
	);
	$GLOBALS['view'] = array( 'is_singular' => true, 'object' => $post );
	check( 'code: analytics printed', str_contains( out( array( CodeInsert::class, 'analytics' ) ), '<script>ga()</script>' ) );
	check( 'code: head printed as entered', str_contains( out( array( CodeInsert::class, 'head' ) ), 'content="abc"' ) );
	check( 'code: mobile-only skipped on PC', '' === out( array( CodeInsert::class, 'body_open' ) ) );
	$GLOBALS['view']['wp_is_mobile'] = true;
	check( 'code: mobile-only printed on mobile', str_contains( out( array( CodeInsert::class, 'body_open' ) ), 'gtm' ) );
	check( 'code: blank place prints nothing', '' === out( array( CodeInsert::class, 'footer' ) ) );
	$GLOBALS['view']['is_user_logged_in']          = true;
	$GLOBALS['view']['can_edit_others_posts']      = true;
	check( 'code: analytics skipped for logged-in editors (default)', '' === out( array( CodeInsert::class, 'analytics' ) ) );
	check( 'code: other places still printed for them', '' !== out( array( CodeInsert::class, 'head' ) ) );
	$GLOBALS['options']['neco_code_insert']['excludeAdmins'] = false;
	check( 'code: analytics for editors when allowed', '' !== out( array( CodeInsert::class, 'analytics' ) ) );
	$GLOBALS['view'] = array( 'is_feed' => true );
	check( 'code: nothing in feeds', '' === out( array( CodeInsert::class, 'head' ) ) );

	/* ---- AdSense auto ads ---- */
	$GLOBALS['view']                        = array( 'is_singular' => true, 'object' => $post );
	$GLOBALS['options']['neco_ads_autoads'] = array( 'enabled' => true, 'client' => 'pub-1234567890123456' );
	check( 'autoads: pub- id completed', 'ca-pub-1234567890123456' === AutoAds::settings()['client'] );
	$html = out( array( AutoAds::class, 'print' ) );
	check( 'autoads: library in head', str_contains( $html, 'adsbygoogle.js?client=ca-pub-1234567890123456' ) && str_contains( $html, 'crossorigin="anonymous"' ), $html );
	$GLOBALS['options']['neco_ads_autoads'] = array( 'enabled' => true, 'client' => 'ca-pub-12<script>' );
	check( 'autoads: bad id prints nothing', '' === out( array( AutoAds::class, 'print' ) ) );
	$GLOBALS['options']['neco_ads_autoads'] = array( 'enabled' => false, 'client' => 'ca-pub-1234567890123456' );
	check( 'autoads: off prints nothing', '' === out( array( AutoAds::class, 'print' ) ) );
	$GLOBALS['options']['neco_ads_autoads'] = array( 'enabled' => true, 'client' => 'ca-pub-1234567890123456', 'excludeIds' => array( 10 ), 'skip' => array( 'search' ) );
	check( 'autoads: excluded post', '' === AutoAds::client() );
	$GLOBALS['view'] = array( 'is_search' => true );
	check( 'autoads: skipped view', '' === AutoAds::client() );
	$GLOBALS['view'] = array( 'is_404' => true );
	check( 'autoads: never on 404', '' === AutoAds::client() );
	$GLOBALS['view'] = array( 'is_category' => true, 'is_archive' => true );
	check( 'autoads: other views load', 'ca-pub-1234567890123456' === AutoAds::client() );
	$GLOBALS['options']['neco_ads_autoads']['excludeAdmins'] = true;
	$GLOBALS['view']['is_user_logged_in']                   = true;
	$GLOBALS['view']['can_edit_others_posts']               = true;
	check( 'autoads: skip logged-in editors when chosen', '' === AutoAds::client() );

	echo $failures ? "\n$failures failure(s)\n" : "\nall passed\n";
	exit( $failures ? 1 : 0 );
}
