<?php
/**
 * ConditionEngine (design §7.8.5 "条件付きヘッダー", §7.9): evaluates display conditions for
 * the current request. Used to choose the header / footer template part.
 *
 * Conditions (all given conditions must match; an empty condition matches everything):
 * - pages: front / blog / singular / page / post / archive / search / 404
 * - postTypes: post type slugs (singular views and post type archives)
 * - categories: category ids (posts in them, or their archives)
 * - templates: block template slugs (e.g. "page-canvas")
 * - login: in / out
 * - languages: Polylang language slugs
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

defined( 'ABSPATH' ) || exit;

/**
 * Condition evaluation.
 */
final class ConditionEngine {

	public const PAGES = array( 'front', 'blog', 'singular', 'page', 'post', 'archive', 'search', '404' );

	/**
	 * Clean conditions from input.
	 *
	 * @param array<string,mixed> $raw Raw conditions.
	 * @return array{pages:string[],postTypes:string[],categories:int[],templates:string[],login:string,languages:string[]}
	 */
	public static function sanitize( array $raw ): array {
		$keys = static fn( $v ): array => array_values( array_filter( array_map( 'sanitize_key', (array) $v ) ) );
		return array(
			'pages'      => array_values( array_intersect( self::PAGES, $keys( $raw['pages'] ?? array() ) ) ),
			'postTypes'  => $keys( $raw['postTypes'] ?? array() ),
			'categories' => array_values( array_filter( array_map( 'absint', (array) ( $raw['categories'] ?? array() ) ) ) ),
			'templates'  => array_values( array_filter( array_map( 'sanitize_title', (array) ( $raw['templates'] ?? array() ) ) ) ),
			'login'      => in_array( $raw['login'] ?? '', array( 'in', 'out' ), true ) ? (string) $raw['login'] : '',
			'languages'  => $keys( $raw['languages'] ?? array() ),
		);
	}

	/**
	 * Whether the current request matches the conditions.
	 *
	 * @param array<string,mixed> $c Conditions (sanitized).
	 */
	public static function matches( array $c ): bool {
		if ( ! empty( $c['pages'] ) ) {
			$hit = false;
			foreach ( $c['pages'] as $page ) {
				$hit = $hit || match ( $page ) {
					'front'    => is_front_page(),
					'blog'     => is_home(),
					'singular' => is_singular(),
					'page'     => is_page(),
					'post'     => is_single(),
					'archive'  => is_archive(),
					'search'   => is_search(),
					'404'      => is_404(),
					default    => false,
				};
			}
			if ( ! $hit ) {
				return false;
			}
		}
		if ( ! empty( $c['postTypes'] ) ) {
			$type = is_singular() ? (string) get_post_type() : ( is_post_type_archive() ? (string) get_query_var( 'post_type' ) : '' );
			if ( ! in_array( $type, $c['postTypes'], true ) ) {
				return false;
			}
		}
		if ( ! empty( $c['categories'] ) ) {
			$hit = is_singular() ? (bool) array_intersect( $c['categories'], wp_get_post_categories( (int) get_queried_object_id() ) ) : ( is_category() && in_array( (int) get_queried_object_id(), $c['categories'], true ) );
			if ( ! $hit ) {
				return false;
			}
		}
		if ( ! empty( $c['templates'] ) && ! in_array( Display::current_template(), $c['templates'], true ) ) {
			return false;
		}
		if ( 'in' === ( $c['login'] ?? '' ) && ! is_user_logged_in() ) {
			return false;
		}
		if ( 'out' === ( $c['login'] ?? '' ) && is_user_logged_in() ) {
			return false;
		}
		if ( ! empty( $c['languages'] ) ) {
			$current = function_exists( 'pll_current_language' ) ? (string) pll_current_language( 'slug' ) : '';
			if ( ! in_array( $current, $c['languages'], true ) ) {
				return false;
			}
		}
		return true;
	}
}
