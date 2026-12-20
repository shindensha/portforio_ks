<?php
/**
 * Code insertion (計測・確認用コード): analytics at the top of <head>, other head code (Search
 * Console / AdSense / ad-network verification and the like), right after <body>, and before
 * </body>. Each place can be limited to PC or mobile (WordPress's wp_is_mobile(); with a page
 * cache that does not separate devices, choose "すべて"). Analytics can skip logged-in
 * administrators and editors so their visits are not counted.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Seo;

defined( 'ABSPATH' ) || exit;

/**
 * Code insertion.
 */
final class CodeInsert {

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_action( 'wp_head', array( self::class, 'analytics' ), 1 );
		add_action( 'wp_head', array( self::class, 'head' ), 99 );
		add_action( 'wp_body_open', array( self::class, 'body_open' ), 1 );
		add_action( 'wp_footer', array( self::class, 'footer' ), 99 );
	}

	/**
	 * Analytics (top of head).
	 */
	public static function analytics(): void {
		self::print( 'analytics' );
	}

	/**
	 * Other head code.
	 */
	public static function head(): void {
		self::print( 'head' );
	}

	/**
	 * Right after <body>.
	 */
	public static function body_open(): void {
		self::print( 'bodyOpen' );
	}

	/**
	 * Before </body>.
	 */
	public static function footer(): void {
		self::print( 'footer' );
	}

	/**
	 * The code for a place on this request, or ''.
	 *
	 * @param string $place Place.
	 */
	public static function code_for( string $place ): string {
		if ( is_admin() || is_feed() || is_embed() || ( function_exists( 'wp_is_serving_rest_request' ) && wp_is_serving_rest_request() ) ) {
			return '';
		}
		$settings = Settings::code();
		$item     = $settings['places'][ $place ] ?? null;
		if ( ! $item || '' === trim( $item['code'] ) ) {
			return '';
		}
		if ( 'all' !== $item['device'] && ( 'mobile' === $item['device'] ) !== wp_is_mobile() ) {
			return '';
		}
		if ( 'analytics' === $place && ( is_preview() || ( $settings['excludeAdmins'] && is_user_logged_in() && current_user_can( 'edit_others_posts' ) ) ) ) {
			return '';
		}
		return (string) apply_filters( 'neco_inserted_code', $item['code'], $place );
	}

	/**
	 * Print a place.
	 *
	 * @param string $place Place.
	 */
	private static function print( string $place ): void {
		$code = self::code_for( $place );
		if ( '' !== $code ) {
			echo "\n" . $code . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- code entered by users with unfiltered_html (neco_insert_code), output as entered.
		}
	}
}
