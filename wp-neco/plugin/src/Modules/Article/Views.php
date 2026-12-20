<?php
/**
 * 閲覧数: counts how often each post is read, for 投稿カード's 「人気順」 and the 閲覧数 column of
 * the posts list.
 *
 * The count is sent from the browser after the page has loaded (navigator.sendBeacon to
 * POST neco/v1/views), so it keeps working when the page itself is served from a page cache.
 * Logged-in users (the body has the `logged-in` class), crawlers, prerendered pages that are
 * never shown and reloads in the same browser tab session are not counted.
 *
 * Counts are kept in the post meta `_neco_views`. Counts a site recorded with SWELL
 * (`ct_post_views_byloos`) can be taken over from 「WP-NECO → 記事まわり」.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

use WP_REST_Request;

defined( 'ABSPATH' ) || exit;

/**
 * Views.
 */
final class Views {

	public const META = '_neco_views';

	/** Where SWELL keeps its counts. */
	public const SWELL_META = 'ct_post_views_byloos';

	/** User agents that are not counted. */
	public const BOTS = '~bot|crawl|spider|slurp|fetch|curl|wget|python|java/|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|monitor~i';

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		$s = Settings::get()['views'];
		if ( ! $s['enabled'] ) {
			return;
		}
		add_action( 'rest_api_init', array( self::class, 'route' ) );
		add_action( 'wp_footer', array( self::class, 'script' ), 30 );
		if ( is_admin() && $s['column'] ) {
			add_action( 'admin_init', array( self::class, 'columns' ) );
			add_action( 'pre_get_posts', array( self::class, 'sort' ) );
		}
	}

	/**
	 * POST neco/v1/views { id }. Anyone may call it (visitors are not logged in); the
	 * permission check only lets published posts of the counted types through.
	 */
	public static function route(): void {
		register_rest_route(
			NECO_REST_NAMESPACE,
			'/views',
			array(
				'methods'             => 'POST',
				'permission_callback' => static fn( WP_REST_Request $request ): bool => self::countable( (int) $request['id'] ),
				'args'                => array(
					'id' => array(
						'type'     => 'integer',
						'required' => true,
						'minimum'  => 1,
					),
				),
				'callback'            => static function ( WP_REST_Request $request ) {
					$agent = isset( $_SERVER['HTTP_USER_AGENT'] ) ? sanitize_text_field( wp_unslash( $_SERVER['HTTP_USER_AGENT'] ) ) : '';
					if ( self::is_bot( $agent ) ) {
						return new \WP_REST_Response( null, 204 );
					}
					self::count( (int) $request['id'] );
					return new \WP_REST_Response( null, 204 );
				},
			)
		);
	}

	/**
	 * Whether a post's views are counted: published, of a counted type, no password.
	 *
	 * @param int $id Post.
	 */
	public static function countable( int $id ): bool {
		$post = $id > 0 ? get_post( $id ) : null;
		if ( ! $post || 'publish' !== $post->post_status || '' !== (string) $post->post_password ) {
			return false;
		}
		return in_array( $post->post_type, Settings::get()['views']['postTypes'], true );
	}

	/**
	 * Whether a user agent is a crawler or a tool (an empty one counts as a tool).
	 *
	 * @param string $agent User agent.
	 */
	public static function is_bot( string $agent ): bool {
		return '' === trim( $agent ) || 1 === preg_match( self::BOTS, $agent );
	}

	/**
	 * Add one view.
	 *
	 * @param int $id Post.
	 * @return int The new count.
	 */
	public static function count( int $id ): int {
		$views = self::get( $id ) + 1;
		update_post_meta( $id, self::META, $views );
		return $views;
	}

	/**
	 * A post's views.
	 *
	 * @param int $id Post.
	 */
	public static function get( int $id ): int {
		return max( 0, (int) get_post_meta( $id, self::META, true ) );
	}

	/**
	 * The script that sends the view, on single pages of the counted types only.
	 */
	public static function script(): void {
		$types = Settings::get()['views']['postTypes'];
		if ( ! $types || ! is_singular( $types ) || is_preview() || is_user_logged_in() ) {
			return;
		}
		$id = (int) get_queried_object_id();
		if ( ! self::countable( $id ) ) {
			return;
		}
		$data = wp_json_encode(
			array(
				'id'  => $id,
				'url' => rest_url( NECO_REST_NAMESPACE . '/views' ),
			)
		);
		$js   = '(function(c){try{var d=document,k="neco-viewed-"+c.id;'
			. 'if(d.body.classList.contains("logged-in")||' . self::js_bots() . '.test(navigator.userAgent))return;'
			. 'var go=function(){try{if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,"1")}catch(e){}'
			. 'var b=new URLSearchParams({id:String(c.id)});'
			. 'if(!(navigator.sendBeacon&&navigator.sendBeacon(c.url,b)))fetch(c.url,{method:"POST",body:b,keepalive:true,credentials:"omit"}).catch(function(){})};'
			. 'if(d.prerendering){d.addEventListener("prerenderingchange",go,{once:true})}else{go()}}catch(e){}})(' . $data . ');';
		wp_print_inline_script_tag( $js, array( 'id' => 'neco-views' ) );
	}

	/**
	 * The crawler pattern as a JavaScript regular expression.
	 */
	public static function js_bots(): string {
		return '/' . str_replace( '/', '\\/', substr( self::BOTS, 1, -2 ) ) . '/i';
	}

	/**
	 * The 閲覧数 column in the posts list of each counted type.
	 */
	public static function columns(): void {
		foreach ( Settings::get()['views']['postTypes'] as $type ) {
			add_filter(
				"manage_{$type}_posts_columns",
				static function ( array $columns ): array {
					$columns['neco_views'] = __( '閲覧数', 'wp-neco' );
					return $columns;
				}
			);
			add_action(
				"manage_{$type}_posts_custom_column",
				static function ( string $column, int $post_id ): void {
					if ( 'neco_views' === $column ) {
						echo esc_html( number_format_i18n( self::get( $post_id ) ) );
					}
				},
				10,
				2
			);
			add_filter(
				"manage_edit-{$type}_sortable_columns",
				static function ( array $columns ): array {
					$columns['neco_views'] = array( 'neco_views', true );
					return $columns;
				}
			);
		}
	}

	/**
	 * Sorting the posts list by the 閲覧数 column (posts without a count come last).
	 *
	 * @param \WP_Query $query Query.
	 */
	public static function sort( $query ): void {
		if ( ! is_admin() || ! $query->is_main_query() || 'neco_views' !== $query->get( 'orderby' ) ) {
			return;
		}
		$query->set( 'meta_query', self::meta_query() );
		$query->set( 'orderby', array( 'neco_views' => 'asc' === strtolower( (string) $query->get( 'order' ) ) ? 'ASC' : 'DESC' ) );
	}

	/**
	 * Query arguments for 「人気順」: most viewed first, posts never viewed after them (newest
	 * first among equals).
	 *
	 * @return array<string,mixed>
	 */
	public static function popular_args(): array {
		return array(
			'meta_query' => self::meta_query(), // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
			'orderby'    => array(
				'neco_views' => 'DESC',
				'date'       => 'DESC',
			),
		);
	}

	/**
	 * A meta query that keeps posts without a count.
	 *
	 * @return array<int|string,mixed>
	 */
	private static function meta_query(): array {
		return array(
			'relation'   => 'OR',
			'neco_views' => array(
				'key'     => self::META,
				'compare' => 'EXISTS',
				'type'    => 'NUMERIC',
			),
			array(
				'key'     => self::META,
				'compare' => 'NOT EXISTS',
			),
		);
	}

	/**
	 * Take over the counts recorded with SWELL. Each post keeps the larger of the two
	 * numbers, so running it again does not count anything twice.
	 *
	 * @return int Posts updated.
	 */
	public static function import_swell(): int {
		$ids     = get_posts(
			array(
				'post_type'      => 'any',
				'post_status'    => 'any',
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'meta_key'       => self::SWELL_META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
				'no_found_rows'  => true,
			)
		);
		$updated = 0;
		foreach ( $ids as $id ) {
			$old = max( 0, (int) get_post_meta( (int) $id, self::SWELL_META, true ) );
			if ( $old > self::get( (int) $id ) ) {
				update_post_meta( (int) $id, self::META, $old );
				++$updated;
			}
		}
		return $updated;
	}

	/**
	 * How many posts have SWELL counts (shown next to the button).
	 */
	public static function swell_posts(): int {
		return count(
			get_posts(
				array(
					'post_type'      => 'any',
					'post_status'    => 'any',
					'posts_per_page' => -1,
					'fields'         => 'ids',
					'meta_key'       => self::SWELL_META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
					'no_found_rows'  => true,
				)
			)
		);
	}
}
