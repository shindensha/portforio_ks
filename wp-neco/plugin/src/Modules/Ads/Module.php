<?php
/**
 * Ads module — 広告 (design §7.9, F05, D-27).
 *
 * - Ads are registered by `neco_manage_ads` (administrators with unfiltered_html; super admins
 *   on multisite) in "WP-NECO → 広告" and kept with revisions and audit log entries.
 * - Editors (`neco_place_ads`) place them with the WP-NECO 広告枠 block by choosing an ad.
 * - Automatic insertion is off by default; rules decide posts and positions.
 * - The editor never runs ad code (placeholder only, no external requests).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Ads;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

/**
 * Ads module.
 */
final class Module extends BaseModule {

	/**
	 * Register.
	 */
	public function register(): void {
		add_action( 'init', array( Ads::class, 'register' ) );
		add_action( 'init', array( self::class, 'register_block' ) );
	}

	/**
	 * Boot.
	 */
	public function boot(): void {
		AutoInsert::hooks();
		AutoAds::hooks();
		InFeed::hooks();
		add_action(
			'rest_api_init',
			static function (): void {
				( new RestController() )->register_routes();
			}
		);
		if ( is_admin() ) {
			( new AdminScreen() )->hooks();
		}
	}

	/**
	 * The ad-slot block belongs to this module (registered only when Ads is on).
	 */
	public static function register_block(): void {
		if ( is_readable( NECO_DIR . 'build/blocks/ad-slot/block.json' ) ) {
			register_block_type( NECO_DIR . 'build/blocks/ad-slot' );
			// Its inserter category ("サイト・ナビ・広告"), also when the Blocks module is off.
			add_filter( 'block_categories_all', array( \WPNeco\Modules\Blocks\Module::class, 'category' ) );
		}
	}
}
