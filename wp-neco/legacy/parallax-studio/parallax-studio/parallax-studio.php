<?php
/**
 * Plugin Name:       Parallax Studio
 * Description:       専用エディタでドラッグ＆ドロップしながらパララックス（スクロール演出）ページを作成できるプラグイン。作成したシーンはショートコード／ブロックで固定ページ・投稿のどちらにも設置できます。
 * Version:           1.0.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Author:            Parallax Studio
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       parallax-studio
 */

defined( 'ABSPATH' ) || exit;

define( 'PXS_VERSION', '1.0.0' );
define( 'PXS_FILE', __FILE__ );
define( 'PXS_DIR', plugin_dir_path( __FILE__ ) );
define( 'PXS_URL', plugin_dir_url( __FILE__ ) );
define( 'PXS_POST_TYPE', 'pxs_scene' );
define( 'PXS_META_KEY', '_pxs_scene' );

require_once PXS_DIR . 'includes/class-pxs-data.php';
require_once PXS_DIR . 'includes/class-pxs-render.php';
require_once PXS_DIR . 'includes/class-pxs-admin.php';
require_once PXS_DIR . 'includes/class-pxs-block.php';

add_action( 'init', array( 'PXS_Admin', 'register_post_type' ) );
add_action( 'init', array( 'PXS_Render', 'init' ) );
add_action( 'init', array( 'PXS_Block', 'init' ) );

if ( is_admin() ) {
	PXS_Admin::init();
}

register_activation_hook(
	__FILE__,
	function () {
		PXS_Admin::register_post_type();
		flush_rewrite_rules();
	}
);
