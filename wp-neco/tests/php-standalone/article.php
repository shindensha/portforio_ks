<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) of 記事まわり (the image for posts without a
 * featured image, related posts, share buttons), 一覧の中の広告 and the settings backup.
 * php tests/php-standalone/article.php [out-dir]
 * With out-dir, a page with share buttons and an in-feed list is written for the browser checks.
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

namespace WPNeco\Modules\Ads {
	/** Stand-in for registered ads: ad 9 is switched off. */
	final class Ads {
		public static function markup( int $id, bool $auto = false ): string {
			return 9 === $id ? '' : '<div class="neco-ad is-device-all' . ( $auto ? ' is-auto' : '' ) . '" data-ad="' . $id . '"><span class="neco-ad__label">広告</span><div style="height:90px;background:#fde68a">AD ' . $id . '</div></div>';
		}
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	define( 'NECO_URL', 'https://example.jp/wp-content/plugins/wp-neco-core/' );
	define( 'HOUR_IN_SECONDS', 3600 );
	require __DIR__ . '/wp-stubs.php';
	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}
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

	/* ---- WordPress stand-ins ---- */
	$GLOBALS['options'] = array();
	$GLOBALS['meta']    = array();
	$GLOBALS['view']    = array();
	$GLOBALS['posts']   = array();
	$GLOBALS['terms']   = array();
	$GLOBALS['images']  = array( 11, 12, 13, 50 );
	function view( string $k ): bool {
		return ! empty( $GLOBALS['view'][ $k ] );
	}
	foreach ( array( 'is_singular', 'is_front_page', 'is_home', 'is_archive', 'is_search', 'is_404', 'is_feed', 'is_embed', 'is_admin', 'wp_doing_ajax' ) as $fn ) {
		eval( "function $fn( \$a = null ) { return view( '$fn' ); }" ); // phpcs:ignore
	}
	function get_option( $k, $d = false ) {
		return $GLOBALS['options'][ $k ] ?? $d;
	}
	function update_option( $k, $v, $a = null ) {
		$GLOBALS['options'][ $k ] = $v;
		return true;
	}
	function delete_option( $k ) {
		unset( $GLOBALS['options'][ $k ] );
		return true;
	}
	function get_post_meta( $id, $key, $single = false ) {
		return $GLOBALS['meta'][ $id ][ $key ] ?? '';
	}
	function apply_filters( $hook, $value, ...$args ) {
		return $value;
	}
	function add_filter() {}
	function add_action() {}
	function doing_filter( $h = null ) {
		return ! empty( $GLOBALS['view'][ 'filter_' . $h ] );
	}
	function doing_action( $h = null ) {
		return false;
	}
	function current_user_can( $cap ) {
		return ! in_array( $cap, $GLOBALS['view']['denied'] ?? array(), true );
	}
	function sanitize_key( $s ) {
		return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $s ) );
	}
	function sanitize_html_class( $s ) {
		return preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $s );
	}
	function sanitize_title( $s ) {
		return sanitize_key( $s );
	}
	function wp_parse_args( $a, $d = array() ) {
		if ( is_string( $a ) ) {
			parse_str( $a, $a );
		}
		return array_merge( $d, (array) $a );
	}
	function home_url( $p = '/' ) {
		return 'https://example.jp' . $p;
	}
	function wp_strip_all_tags( $s ) {
		return trim( strip_tags( (string) $s ) );
	}
	class WP_Post {
		public $ID;
		public $post_type     = 'post';
		public $post_content  = '';
		public $post_status   = 'publish';
		public $post_password = '';
		public function __construct( array $a ) {
			foreach ( $a as $k => $v ) {
				$this->$k = $v;
			}
		}
	}
	function get_post( $p = null ) {
		if ( $p instanceof WP_Post ) {
			return $p;
		}
		return $GLOBALS['posts'][ (int) $p ] ?? null;
	}
	function get_post_type( $p = null ) {
		$post = get_post( $p );
		return $post ? $post->post_type : false;
	}
	function wp_attachment_is_image( $id ) {
		return in_array( (int) $id, $GLOBALS['images'], true );
	}
	function get_queried_object_id() {
		return (int) ( $GLOBALS['view']['queried'] ?? 0 );
	}
	function get_the_ID() {
		return (int) ( $GLOBALS['view']['the_id'] ?? 0 );
	}
	function post_password_required( $id ) {
		return false;
	}
	function is_object_in_taxonomy( $type, $tax ) {
		return 'post' === $type;
	}
	function wp_get_post_terms( $id, $tax, $args = array() ) {
		return $GLOBALS['terms'][ $id ][ $tax ] ?? array();
	}
	function get_the_terms( $post, $tax ) {
		$ids = $GLOBALS['terms'][ $post->ID ][ $tax ] ?? array();
		return $ids ? array_map( static fn( $id ) => (object) array( 'term_id' => $id ), $ids ) : false;
	}
	function wp_cache_get( $k, $g = '' ) {
		return false;
	}
	function wp_cache_set( $k, $v, $g = '', $t = 0 ) {
		return true;
	}
	/** Posts newest first; tax_query OR of term lists; post__not_in; fields=ids. */
	function get_posts( array $args ) {
		$out = array();
		foreach ( $GLOBALS['posts'] as $post ) {
			if ( isset( $args['meta_key'] ) && ! isset( $GLOBALS['meta'][ $post->ID ][ $args['meta_key'] ] ) ) {
				continue;
			}
			if ( ( 'any' !== $args['post_type'] && $post->post_type !== $args['post_type'] ) || in_array( $post->ID, $args['post__not_in'] ?? array(), true ) ) {
				continue;
			}
			if ( isset( $args['tax_query'] ) ) {
				$hit = false;
				foreach ( $args['tax_query'] as $k => $clause ) {
					if ( 'relation' !== $k && array_intersect( $GLOBALS['terms'][ $post->ID ][ $clause['taxonomy'] ] ?? array(), $clause['terms'] ) ) {
						$hit = true;
					}
				}
				if ( ! $hit ) {
					continue;
				}
			}
			$out[] = $post;
		}
		usort( $out, static fn( $a, $b ) => $b->ID <=> $a->ID );
		$out = -1 === $args['posts_per_page'] ? $out : array_slice( $out, 0, $args['posts_per_page'] );
		return 'ids' === ( $args['fields'] ?? '' ) ? array_map( static fn( $p ) => $p->ID, $out ) : $out;
	}

	function update_post_meta( $id, $key, $value ) {
		$GLOBALS['meta'][ $id ][ $key ] = $value;
		return true;
	}
	function is_preview() {
		return view( 'is_preview' );
	}
	function is_user_logged_in() {
		return view( 'logged_in' );
	}
	function rest_url( $p = '' ) {
		return 'https://example.jp/wp-json/' . $p;
	}
	function wp_print_inline_script_tag( $js, $attrs = array() ) {
		echo '<script id="' . $attrs['id'] . '">' . $js . '</script>';
	}
	if ( ! defined( 'NECO_REST_NAMESPACE' ) ) {
		define( 'NECO_REST_NAMESPACE', 'neco/v1' );
	}

	use WPNeco\Modules\Article\Settings;
	use WPNeco\Modules\Article\Views;
	use WPNeco\Modules\Article\Pr;
	use WPNeco\Modules\Article\Thumbnail;
	use WPNeco\Modules\Article\Share;
	use WPNeco\Modules\Article\Related;
	use WPNeco\Modules\Ads\InFeed;
	use WPNeco\Core\Admin\Backup;

	/* ---------- settings ---------- */
	$d = Settings::get();
	check( 'everything is off by default', 'none' === $d['noImage']['mode'] && ! $d['noImage']['firstImage'] && ! $d['related']['auto'] && ! $d['share']['auto'] );
	check( 'default services and order', Settings::SERVICES === $d['share']['services'] && array( 'post' ) === $d['related']['postTypes'] );
	$c = Settings::clean(
		array(
			'noImage' => array( 'mode' => 'evil', 'image' => '-5' ),
			'related' => array( 'count' => 99, 'columns' => 0, 'by' => 'x', 'title' => '<b>関連</b>' ),
			'share'   => array( 'services' => array( 'line', 'myspace', 'x', 'line' ), 'style' => 'x', 'position' => 'both', 'title' => '' ),
		)
	);
	check( 'settings cleaned', 'none' === $c['noImage']['mode'] && 0 === $c['noImage']['image'] && 12 === $c['related']['count'] && 1 === $c['related']['columns'] && 'both' === $c['related']['by'] && '関連' === $c['related']['title'], json_encode( $c, JSON_UNESCAPED_UNICODE ) );
	check( 'services: known, once, in the chosen order', array( 'line', 'x' ) === $c['share']['services'] && 'color' === $c['share']['style'] && 'both' === $c['share']['position'] && '' === $c['share']['title'] );

	/* ---------- first image / NO IMAGE ---------- */
	check( 'first image: image block id', 12 === Thumbnail::first_image( "<!-- wp:paragraph --><p>a</p><!-- /wp:paragraph -->\n<!-- wp:image {\"id\":12,\"sizeSlug\":\"large\"} -->\n<figure class=\"wp-block-image\"><img src=\"/a.jpg\" class=\"wp-image-12\"/></figure>" ) );
	check( 'first image: classic img class', 11 === Thumbnail::first_image( '<p>x</p><img class="alignnone size-full wp-image-11" src="/b.jpg"><img class="wp-image-13">' ) );
	check( 'first image: earliest of block and img', 13 === Thumbnail::first_image( '<img class="wp-image-13" src="/c.jpg"><!-- wp:image {"id":12} -->' ) );
	check( 'first image: not an image / external → none', 0 === Thumbnail::first_image( '<img src="https://other.example/x.jpg"><!-- wp:image {"id":77} -->' ) );

	$GLOBALS['posts'][5] = new WP_Post( array( 'ID' => 5, 'post_content' => '<p>本文</p><img class="wp-image-11" src="/x.jpg">' ) );
	$GLOBALS['posts'][6] = new WP_Post( array( 'ID' => 6, 'post_content' => '<p>画像なし</p>' ) );
	check( 'off: nothing changes', false === Thumbnail::thumbnail_id( false, 5 ) && '' === Thumbnail::html( '', 6 ) );
	$GLOBALS['options']['neco_article'] = array( 'noImage' => array( 'firstImage' => true, 'mode' => 'custom', 'image' => 50 ) );
	check( 'first image used as the featured image', 11 === Thumbnail::thumbnail_id( false, 5 ) );
	check( 'no image in the content → chosen image', 50 === Thumbnail::thumbnail_id( false, 6 ) );
	check( 'own featured image kept', 99 === Thumbnail::thumbnail_id( 99, 5 ) );
	$GLOBALS['view']['is_admin'] = true;
	check( 'admin screens keep the real (empty) image', false === Thumbnail::thumbnail_id( false, 6 ) );
	$GLOBALS['view']['is_admin'] = false;
	$GLOBALS['options']['neco_article'] = array( 'noImage' => array( 'mode' => 'builtin' ) );
	$img = Thumbnail::html( '', 6, 0, 'medium_large', array( 'class' => 'extra', 'style' => 'aspect-ratio:16/9;width:100%;', 'alt' => '' ) );
	check( 'builtin picture with size class and block style', str_contains( $img, 'src="https://example.jp/wp-content/plugins/wp-neco-core/data/noimage.svg"' ) && str_contains( $img, 'class="attachment-medium_large size-medium_large wp-post-image neco-noimage extra"' ) && str_contains( $img, 'style="aspect-ratio:16/9;width:100%;"' ) && str_contains( $img, 'loading="lazy"' ), $img );
	$GLOBALS['view']['is_singular'] = true;
	$GLOBALS['view']['queried']     = 6;
	check( 'not at the top of the post\'s own page', '' === Thumbnail::html( '', 6 ) && '' === Thumbnail::html( '<img src="/first.jpg">', 6 ) );
	check( 'other posts on that page get it', str_contains( Thumbnail::html( '', 5 ), 'neco-noimage' ) );
	$GLOBALS['meta'][7]['_thumbnail_id'] = 3;
	check( 'real featured images untouched', '<img src="/real.jpg">' === Thumbnail::html( '<img src="/real.jpg">', 7 ) );
	$GLOBALS['view'] = array();
	check( 'bundled picture file exists', is_readable( __DIR__ . '/../../plugin/data/noimage.svg' ) && str_contains( (string) file_get_contents( __DIR__ . '/../../plugin/data/noimage.svg' ), 'NO IMAGE' ) );

	/* ---------- share ---------- */
	$url   = 'https://example.jp/2026/12/猫と暮らす/';
	$title = '猫と暮らす & "楽しい" 毎日';
	check( 'X link', 'https://x.com/intent/post?text=' . rawurlencode( $title ) . '&url=' . rawurlencode( $url ) === Share::link( 'x', $url, $title ) );
	check( 'Facebook / はてな / LINE links', str_starts_with( Share::link( 'facebook', $url, $title ), 'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2F' ) && str_starts_with( Share::link( 'hatena', $url, $title ), 'https://b.hatena.ne.jp/add?mode=confirm&url=' ) && str_starts_with( Share::link( 'line', $url, $title ), 'https://social-plugins.line.me/lineit/share?url=' ) );
	$html = Share::markup(
		array(
			'services'  => array( 'line', 'x', 'copy', 'myspace' ),
			'style'     => 'icon',
			'title'     => '<シェア>',
			'url'       => $url,
			'pageTitle' => $title,
		)
	);
	check( 'buttons in the chosen order, unknown left out', strpos( $html, 'is-line' ) < strpos( $html, 'is-x' ) && strpos( $html, 'is-x' ) < strpos( $html, 'is-copy' ) && ! str_contains( $html, 'myspace' ), $html );
	check( 'links open safely in a new tab', 2 === substr_count( $html, 'target="_blank" rel="noopener noreferrer nofollow"' ) );
	check( 'title escaped, style kept', str_contains( $html, '<p class="neco-share__title">&lt;シェア&gt;</p>' ) && str_contains( $html, 'data-share-style="icon"' ) );
	check( 'copy button and live status', str_contains( $html, '<button type="button" class="neco-share__button is-copy" data-neco-share-copy="' ) && str_contains( $html, 'role="status" aria-live="polite"' ) );
	check( 'no address → nothing', '' === Share::markup( array( 'url' => '' ) ) && '' === Share::markup( array( 'url' => $url, 'services' => array() ) ) );

	/* ---------- related ---------- */
	$GLOBALS['posts'] = array();
	$GLOBALS['terms'] = array();
	foreach ( range( 1, 9 ) as $id ) {
		$GLOBALS['posts'][ $id ] = new WP_Post( array( 'ID' => $id ) );
	}
	$GLOBALS['options']['default_category'] = 1;
	$GLOBALS['terms'][5] = array( 'category' => array( 1, 3 ), 'post_tag' => array( 20, 21 ) );
	$GLOBALS['terms'][2] = array( 'category' => array( 3 ), 'post_tag' => array( 20, 21 ) );
	$GLOBALS['terms'][8] = array( 'category' => array( 3 ) );
	$GLOBALS['terms'][9] = array( 'category' => array( 1 ) );
	$GLOBALS['terms'][4] = array( 'post_tag' => array( 21 ) );
	check( 'related: most shared first, then newest; 未分類 ignored', array( 2, 8, 4 ) === Related::ids( 5, 3 ), json_encode( Related::ids( 5, 3 ) ) );
	check( 'related: filled with the latest posts', array( 2, 8, 4, 9, 7 ) === Related::ids( 5, 5 ), json_encode( Related::ids( 5, 5 ) ) );
	check( 'related: without filling', array( 2, 8, 4 ) === Related::ids( 5, 5, 'both', false ) );
	check( 'related: categories only', array( 8, 2 ) === Related::ids( 5, 5, 'category', false ), json_encode( Related::ids( 5, 5, 'category', false ) ) );
	check( 'related: tags only', array( 2, 4 ) === Related::ids( 5, 5, 'tag', false ), json_encode( Related::ids( 5, 5, 'tag', false ) ) );
	check( 'related: unknown post → none', array() === Related::ids( 404, 3 ) );

	/* ---------- automatic output only on the main content ---------- */
	$GLOBALS['view'] = array( 'is_singular' => true, 'queried' => 5, 'the_id' => 5 );
	check( 'main content of a single post', Settings::main_content( array( 'post' ) ) );
	$GLOBALS['view']['the_id'] = 6;
	check( 'other content on the page is skipped', ! Settings::main_content( array( 'post' ) ) );
	$GLOBALS['view'] = array( 'is_singular' => true, 'queried' => 5, 'the_id' => 5, 'filter_get_the_excerpt' => true );
	check( 'excerpts are skipped', ! Settings::main_content( array( 'post' ) ) );
	$GLOBALS['view'] = array( 'is_singular' => true, 'queried' => 5, 'the_id' => 5 );
	$GLOBALS['meta'][5]['_neco_page'] = array( 'article' => array( 'noShare' => true ) );
	check( 'page switch read', Settings::page_off( 5, 'noShare' ) && ! Settings::page_off( 5, 'noRelated' ) );
	$GLOBALS['view'] = array();

	/* ---------- views ---------- */
	check( 'views and PR are off by default', ! $d['views']['enabled'] && 'off' === $d['pr']['mode'] && $d['views']['column'] && 'PR' === $d['pr']['label'] && str_contains( $d['pr']['text'], '広告' ) );
	$GLOBALS['options']['neco_article'] = array( 'views' => array( 'enabled' => true, 'postTypes' => array( 'post' ) ) );
	$GLOBALS['posts'][8] = new WP_Post( array( 'ID' => 8, 'post_status' => 'draft' ) );
	$GLOBALS['posts'][9] = new WP_Post( array( 'ID' => 9, 'post_password' => 'x' ) );
	$GLOBALS['posts'][10] = new WP_Post( array( 'ID' => 10, 'post_type' => 'page' ) );
	check( 'countable: published posts of the chosen types only', Views::countable( 5 ) && ! Views::countable( 8 ) && ! Views::countable( 9 ) && ! Views::countable( 10 ) && ! Views::countable( 404 ) && ! Views::countable( 0 ) );
	check( 'count adds one', 1 === Views::count( 5 ) && 2 === Views::count( 5 ) && 2 === Views::get( 5 ) && 0 === Views::get( 6 ) );
	check( 'crawlers and tools are not counted', Views::is_bot( 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' ) && Views::is_bot( '' ) && Views::is_bot( 'curl/8.0' ) && Views::is_bot( 'Mozilla/5.0 HeadlessChrome/120' ) && ! Views::is_bot( 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1' ) );
	check( 'the same crawler pattern in the browser', '/bot|crawl|spider|slurp|fetch|curl|wget|python|java\\/|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|monitor/i' === Views::js_bots(), Views::js_bots() );
	$GLOBALS['view'] = array( 'is_singular' => true, 'queried' => 5 );
	ob_start();
	Views::script();
	$js = (string) ob_get_clean();
	check( 'script on the post page: id, address, logged-in and reload checks', str_contains( $js, '"id":5' ) && ( str_contains( $js, 'wp-json\\/neco\\/v1\\/views' ) || str_contains( $js, 'wp-json/neco/v1/views' ) ) && str_contains( $js, 'logged-in' ) && str_contains( $js, 'sessionStorage' ) && str_contains( $js, 'sendBeacon' ) && str_contains( $js, 'prerendering' ), $js );
	foreach ( array( array( 'logged_in' => true ), array( 'is_preview' => true ), array( 'queried' => 10 ) ) as $extra ) {
		$GLOBALS['view'] = array_merge( array( 'is_singular' => true, 'queried' => 5 ), $extra );
		ob_start();
		Views::script();
		check( 'no script: ' . json_encode( $extra ), '' === ob_get_clean() );
	}
	$GLOBALS['view'] = array();
	$pa = Views::popular_args();
	check( '人気順 keeps posts never viewed, newest first among equals', array( 'neco_views' => 'DESC', 'date' => 'DESC' ) === $pa['orderby'] && 'OR' === $pa['meta_query']['relation'] && 'EXISTS' === $pa['meta_query']['neco_views']['compare'] && 'NOT EXISTS' === $pa['meta_query'][0]['compare'] );
	$GLOBALS['meta'][5][ Views::SWELL_META ] = '120';
	$GLOBALS['meta'][6][ Views::SWELL_META ] = '1';
	$GLOBALS['meta'][6][ Views::META ]       = 7;
	check( 'SWELL counts found', 2 === Views::swell_posts() );
	check( 'SWELL counts taken over, the larger one kept', 1 === Views::import_swell() && 120 === Views::get( 5 ) && 7 === Views::get( 6 ) );
	check( 'taking over twice counts nothing twice', 0 === Views::import_swell() && 120 === Views::get( 5 ) );

	/* ---------- PR notice ---------- */
	$c = Settings::clean( array( 'pr' => array( 'mode' => 'evil', 'style' => 'x', 'label' => '<b>広告</b>', 'text' => '' ) ) );
	check( 'PR settings cleaned', 'off' === $c['pr']['mode'] && 'box' === $c['pr']['style'] && '広告' === $c['pr']['label'] && str_contains( $c['pr']['text'], '広告が含まれています' ) );
	$GLOBALS['options']['neco_article'] = array( 'pr' => array( 'mode' => 'all', 'label' => 'PR', 'text' => '"広告"を含みます', 'style' => 'line' ) );
	$GLOBALS['meta'][6]['_neco_page'] = array( 'article' => array( 'noPr' => true ) );
	check( 'all: shown, except where switched off and other types', Pr::shows( 5 ) && ! Pr::shows( 6 ) && ! Pr::shows( 10 ) );
	$GLOBALS['view'] = array( 'is_singular' => true, 'queried' => 5, 'the_id' => 5 );
	$out = Pr::insert( '<p>本文</p>' );
	check( 'notice above the content, escaped', '<p class="neco-pr is-style-line"><span class="neco-pr__label">PR</span><span class="neco-pr__text">&quot;広告&quot;を含みます</span></p><p>本文</p>' === $out, $out );
	check( 'not twice', $out === Pr::insert( $out ) );
	$GLOBALS['view']['the_id'] = 6;
	check( 'not in other posts\' content', '<p>x</p>' === Pr::insert( '<p>x</p>' ) );
	$GLOBALS['options']['neco_article']['pr']['mode'] = 'chosen';
	$GLOBALS['meta'][7]['_neco_page'] = array( 'article' => array( 'pr' => true ) );
	$GLOBALS['posts'][7] = new WP_Post( array( 'ID' => 7 ) );
	check( 'chosen: only posts switched on', Pr::shows( 7 ) && ! Pr::shows( 5 ) );
	$GLOBALS['options']['neco_article']['pr']['label'] = '';
	check( 'empty label → text only', ! str_contains( Pr::markup(), 'neco-pr__label' ) );
	unset( $GLOBALS['options']['neco_article'], $GLOBALS['meta'][6]['_neco_page'], $GLOBALS['meta'][7]['_neco_page'] );
	$GLOBALS['view'] = array();

	/* ---------- in-feed ads ---------- */
	$list = '<ul class="wp-block-post-template is-layout-grid">';
	foreach ( range( 1, 7 ) as $n ) {
		$list .= '<li class="wp-block-post post-' . $n . ' post type-post"><h2>記事' . $n . '</h2><ul><li>入れ子</li></ul></li>';
	}
	$list .= '</ul>';
	$s   = InFeed::clean( array( 'enabled' => true, 'adPc' => 3, 'adMobile' => 4, 'every' => 3, 'max' => 5 ) );
	$out = InFeed::insert( $list, $s );
	check( 'in-feed: after every 3 posts, not after the last', 2 === substr_count( $out, '<li class="neco-infeed' ) && strpos( $out, 'post-3 ' ) < strpos( $out, 'neco-infeed' ) && strpos( $out, 'neco-infeed' ) < strpos( $out, 'post-4 ' ), $out );
	check( 'in-feed: PC and phone ads, full row', str_contains( $out, '<li class="neco-infeed has-pc has-mobile is-full-row"><div class="neco-infeed__pc"><div class="neco-ad' ) && str_contains( $out, '<div class="neco-infeed__mobile"><div class="neco-ad is-device-all is-auto" data-ad="4">' ) );
	$s2 = InFeed::clean( array( 'adPc' => 3, 'adMobile' => 3, 'every' => 2, 'max' => 1, 'fullRow' => false ) );
	$o2 = InFeed::insert( $list, $s2 );
	check( 'in-feed: same ad for both, max 1, one card wide', 1 === substr_count( $o2, '<li class="neco-infeed' ) && str_contains( $o2, '<li class="neco-infeed has-pc has-mobile"><div class="neco-ad' ), $o2 );
	check( 'in-feed: switched-off ads add nothing', $list === InFeed::insert( $list, InFeed::clean( array( 'adPc' => 9 ) ) ) );
	check( 'in-feed: phone only', str_contains( InFeed::insert( $list, InFeed::clean( array( 'adMobile' => 4 ) ) ), '<li class="neco-infeed has-mobile is-full-row"><div class="neco-infeed__mobile">' ) );
	check( 'in-feed: short lists untouched', '<ul><li class="wp-block-post post-1">a</li></ul>' === InFeed::insert( '<ul><li class="wp-block-post post-1">a</li></ul>', $s ) );
	$GLOBALS['view'] = array( 'is_archive' => true );
	check( 'in-feed: views', InFeed::view_applies( array( 'archive' ) ) && ! InFeed::view_applies( array( 'home', 'search' ) ) );
	$GLOBALS['view'] = array( 'is_singular' => true );
	check( 'in-feed: never on single pages', ! InFeed::view_applies( InFeed::VIEWS ) );
	$GLOBALS['view'] = array();
	check( 'in-feed: defaults', InFeed::clean( array() ) === array( 'enabled' => false, 'adPc' => 0, 'adMobile' => 0, 'every' => 4, 'max' => 2, 'views' => InFeed::VIEWS, 'fullRow' => true ) );

	/* ---------- backup ---------- */
	$GLOBALS['options'] = array(
		'neco_toc'     => array( 'auto' => true, 'min' => 4, 'title' => '目次だよ' ),
		'neco_article' => array( 'related' => array( 'auto' => true ) ),
		'neco_code_insert' => array( 'places' => array( 'head' => array( 'code' => '<meta name="x">' ) ) ),
	);
	$doc = Backup::document( array( 'toc', 'article', 'code', 'seo' ) );
	$groups = json_decode( json_encode( $doc ), true )['groups'];
	check( 'backup: only saved settings, cleaned', isset( $groups['toc']['neco_toc'], $groups['article']['neco_article'], $groups['code']['neco_code_insert'] ) && ! isset( $groups['seo'] ) && 4 === $groups['toc']['neco_toc']['min'] && 'wp-neco' === $doc['plugin'], json_encode( $groups, JSON_UNESCAPED_UNICODE ) );
	check( 'backup: code kept as entered', '<meta name="x">' === $groups['code']['neco_code_insert']['places']['head']['code'] );
	check( 'backup: not a backup file', is_string( Backup::parse( '{"plugin":"other"}' ) ) && is_string( Backup::parse( 'nope' ) ) && is_string( Backup::parse( '{"plugin":"wp-neco","format":99,"groups":{}}' ) ) );
	$file = json_encode(
		array(
			'plugin' => 'wp-neco',
			'format' => 1,
			'groups' => array(
				'toc'     => array( 'neco_toc' => array( 'auto' => false, 'min' => 999, 'title' => '<script>x</script>もくじ' ), 'wp_evil' => array( 1 ) ),
				'article' => array( 'neco_article' => array( 'share' => array( 'auto' => true, 'services' => array( 'x', 'evil' ) ) ) ),
				'code'    => array( 'neco_code_insert' => array( 'places' => array( 'head' => array( 'code' => '<script>evil()</script>' ) ) ) ),
				'evil'    => array( 'siteurl' => 'https://evil.example' ),
			),
		)
	);
	$parsed = Backup::parse( $file );
	$GLOBALS['view']['denied'] = array( 'neco_insert_code' );
	$result = Backup::restore( $parsed, array( 'toc', 'article', 'code', 'evil', 'seo' ) );
	check( 'restore: chosen groups restored, cleaned', array( 'toc', 'article' ) === $result['restored'] && false === $GLOBALS['options']['neco_toc']['auto'] && 20 === $GLOBALS['options']['neco_toc']['min'] && 'xもくじ' === $GLOBALS['options']['neco_toc']['title'] && array( 'x' ) === $GLOBALS['options']['neco_article']['share']['services'], json_encode( $GLOBALS['options'], JSON_UNESCAPED_UNICODE ) );
	check( 'restore: no permission / not in the file → left as is', array( 'code', 'seo' ) === $result['skipped'] && '<meta name="x">' === $GLOBALS['options']['neco_code_insert']['places']['head']['code'] );
	check( 'restore: unknown groups and options ignored', ! isset( $GLOBALS['options']['siteurl'] ) && ! isset( $GLOBALS['options']['wp_evil'] ) );
	$GLOBALS['view']['denied'] = array();

	$out_dir = $argv[1] ?? '';
	if ( '' !== $out_dir ) {
		@mkdir( $out_dir, 0777, true ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
		$css   = static fn( string $rel ): string => '<link rel="stylesheet" href="file://' . realpath( __DIR__ . '/../../' . $rel ) . '">';
		$share = '';
		foreach ( array( 'color', 'outline', 'icon' ) as $style ) {
			$share .= Share::markup(
				array(
					'services'  => Settings::SERVICES,
					'style'     => $style,
					'title'     => 'この記事をシェアする',
					'url'       => 'https://example.jp/neko/',
					'pageTitle' => '猫と暮らす',
				)
			);
		}
		$cards = '<ul class="wp-block-post-template is-layout-grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;list-style:none;padding:0">';
		foreach ( range( 1, 7 ) as $n ) {
			$cards .= '<li class="wp-block-post post-' . $n . '"><div style="height:120px;background:#dbeafe">記事' . $n . '</div></li>';
		}
		$cards .= '</ul>';
		$page = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>article</title>'
			. $css( 'packages/blocks/share-buttons/style.css' ) . $css( 'packages/blocks/ad-slot/style.css' ) . $css( 'packages/blocks/post-cards/style.css' )
			. '<style>body{font-family:sans-serif;margin:24px;max-width:900px}</style></head><body><main>'
			. $share . '<h2>一覧</h2>' . InFeed::insert( $cards, InFeed::clean( array( 'adPc' => 3, 'adMobile' => 4, 'every' => 3 ) ) )
			. '<p>NO IMAGE:</p>' . Thumbnail::builtin_html( 'medium', array( 'style' => 'width:300px;height:auto' ) )
			. '</main></body></html>';
		$page = str_replace( 'src="https://example.jp/wp-content/plugins/wp-neco-core/data/noimage.svg"', 'src="file://' . realpath( __DIR__ . '/../../plugin/data/noimage.svg' ) . '"', $page );
		file_put_contents( $out_dir . '/article.html', $page ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		echo "page written to $out_dir\n";
	}

	echo $failures ? "\n$failures FAILED\n" : "\nall article checks passed\n";
	exit( $failures ? 1 : 0 );
}
