<?php
/**
 * SEO・計測 module: search / SNS tags, structured data and code insertion.
 *
 * - Off by default. While Yoast SEO, Rank Math, All in One SEO, SEOPress or another known SEO
 *   plugin is active, the tags and structured data are left to it (code insertion still works).
 * - Each page can set its own search title, description, SNS image and noindex in the editor
 *   (「SEO」 panel), stored in `_neco_page` → `seo`.
 * - Inserted code needs `neco_insert_code` (administrators with unfiltered_html).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Seo;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

/**
 * SEO module.
 */
final class Module extends BaseModule {

	public const EDITOR_HANDLE = 'neco-seo-editor';

	/**
	 * Boot.
	 */
	public function boot(): void {
		Head::hooks();
		Schema::hooks();
		CodeInsert::hooks();
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		if ( is_admin() ) {
			( new SettingsScreen() )->hooks();
		}
	}

	/**
	 * The 「SEO」 panel in the document sidebar.
	 */
	public function enqueue_editor(): void {
		$asset_file = NECO_DIR . 'build/seo-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( self::EDITOR_HANDLE, NECO_URL . 'build/seo-editor.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		wp_set_script_translations( self::EDITOR_HANDLE, 'wp-neco', NECO_DIR . 'languages' );
		$settings = Settings::get();
		wp_add_inline_script(
			self::EDITOR_HANDLE,
			'window.necoSeo=' . wp_json_encode(
				array(
					'otherPlugin' => Settings::other_plugin(),
					'length'      => (int) apply_filters( 'neco_seo_description_length', 120 ),
					'siteName'    => wp_strip_all_tags( get_bloginfo( 'name' ) ),
					'defaultImage' => $settings['ogImage'] ? (string) wp_get_attachment_image_url( $settings['ogImage'], 'medium' ) : '',
				)
			) . ';',
			'before'
		);
	}
}
