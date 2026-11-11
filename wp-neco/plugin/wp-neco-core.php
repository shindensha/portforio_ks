<?php
/**
 * Plugin Name:       WP-NECO
 * Plugin URI:        https://example.com/wp-neco/
 * Description:       WP-NECO テーマ専用プラグイン。編集体験・動き・ブロック・表・翻訳・フォントなどの機能をモジュールとして提供します。
 * Version:           0.1.0
 * Requires at least: 7.1
 * Requires PHP:      8.2
 * Author:            WP-NECO
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       wp-neco
 * Domain Path:       /languages
 * Update URI:        https://updates.example.com/wp-neco-core
 * NECO Requires Theme: 0.1.0
 *
 * @package WPNeco
 */

defined( 'ABSPATH' ) || exit;

define( 'NECO_VERSION', '0.1.0' );
define( 'NECO_FILE', __FILE__ );
define( 'NECO_DIR', plugin_dir_path( __FILE__ ) );
define( 'NECO_URL', plugin_dir_url( __FILE__ ) );
define( 'NECO_REST_NAMESPACE', 'neco/v1' );

require_once NECO_DIR . 'src/Autoloader.php';
\WPNeco\Autoloader::register( NECO_DIR . 'src/' );

register_activation_hook( __FILE__, array( \WPNeco\Plugin::class, 'activate' ) );
register_deactivation_hook( __FILE__, array( \WPNeco\Plugin::class, 'deactivate' ) );

add_action( 'plugins_loaded', array( \WPNeco\Plugin::class, 'boot' ), 5 );

if ( ! function_exists( 'neco_is_module_active' ) ) {
	/**
	 * Whether a WP-NECO module is enabled and loaded.
	 *
	 * @param string $id Module id, e.g. "motion".
	 */
	function neco_is_module_active( string $id ): bool {
		return \WPNeco\Plugin::instance()->modules()->is_active( $id );
	}
}
