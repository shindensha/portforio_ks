<?php
/**
 * AdSense 自動広告: with only the publisher id (ca-pub-…) the AdSense library is loaded in <head>
 * on every public page, and Google places the ads (配置は AdSense の管理画面で調整). Ad units
 * registered in WP-NECO reuse the same library instead of loading it again.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Ads;

defined( 'ABSPATH' ) || exit;

/**
 * Auto ads.
 */
final class AutoAds {

	public const OPTION = 'neco_ads_autoads';

	/** Views auto ads can be turned off for. */
	public const SKIP = array( 'front', 'archive', 'search', 'page' );

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_action( 'wp_head', array( self::class, 'print' ), 5 );
	}

	/**
	 * Settings with defaults.
	 *
	 * @return array{enabled:bool,client:string,excludeAdmins:bool,skip:string[],excludeIds:int[]}
	 */
	public static function settings(): array {
		$raw = get_option( self::OPTION, array() );
		return self::clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Clean settings (also used when settings are restored from a backup).
	 *
	 * @param array<string,mixed> $raw Raw settings.
	 * @return array{enabled:bool,client:string,excludeAdmins:bool,skip:string[],excludeIds:int[]}
	 */
	public static function clean( array $raw ): array {
		$client = trim( (string) ( $raw['client'] ?? '' ) );
		if ( preg_match( '/^pub-\d{6,20}$/', $client ) ) {
			$client = 'ca-' . $client;
		}
		return array(
			'enabled'       => ! empty( $raw['enabled'] ),
			'client'        => preg_match( '/^ca-pub-\d{6,20}$/', $client ) ? $client : '',
			'excludeAdmins' => ! empty( $raw['excludeAdmins'] ),
			'skip'          => array_values( array_intersect( self::SKIP, array_map( 'strval', (array) ( $raw['skip'] ?? array() ) ) ) ),
			'excludeIds'    => array_values( array_filter( array_map( 'absint', (array) ( $raw['excludeIds'] ?? array() ) ) ) ),
		);
	}

	/**
	 * The publisher id when auto ads apply to this request, else ''.
	 */
	public static function client(): string {
		$s = self::settings();
		if ( ! $s['enabled'] || '' === $s['client'] ) {
			return '';
		}
		if ( is_admin() || is_feed() || is_embed() || is_preview() || is_404() || ( function_exists( 'wp_is_serving_rest_request' ) && wp_is_serving_rest_request() ) ) {
			return '';
		}
		if ( $s['excludeAdmins'] && is_user_logged_in() && current_user_can( 'edit_others_posts' ) ) {
			return '';
		}
		$skip = $s['skip'];
		if ( ( in_array( 'front', $skip, true ) && is_front_page() )
			|| ( in_array( 'search', $skip, true ) && is_search() )
			|| ( in_array( 'archive', $skip, true ) && ( is_archive() || ( is_home() && ! is_front_page() ) ) )
			|| ( in_array( 'page', $skip, true ) && is_page() && ! is_front_page() )
			|| ( is_singular() && in_array( (int) get_queried_object_id(), $s['excludeIds'], true ) ) ) {
			return '';
		}
		return (string) apply_filters( 'neco_ads_auto_client', $s['client'] );
	}

	/**
	 * Load the AdSense library.
	 */
	public static function print(): void {
		$client = self::client();
		if ( '' === $client ) {
			return;
		}
		Ads::library_loaded( $client );
		echo '<script async src="' . esc_url( 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' . $client ) . '" crossorigin="anonymous"></script>' . "\n"; // phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedScript -- AdSense requires this exact tag.
	}
}
