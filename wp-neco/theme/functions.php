<?php
/**
 * WP-NECO theme bootstrap. Logic lives in inc/.
 *
 * @package WPNecoTheme
 */

defined( 'ABSPATH' ) || exit;

define( 'NECO_THEME_VERSION', '0.1.0' );
define( 'NECO_THEME_DIR', get_template_directory() );
define( 'NECO_THEME_URI', get_template_directory_uri() );

require NECO_THEME_DIR . '/inc/setup.php';
require NECO_THEME_DIR . '/inc/assets.php';
require NECO_THEME_DIR . '/inc/block-styles.php';
require NECO_THEME_DIR . '/inc/patterns.php';
require NECO_THEME_DIR . '/inc/compat.php';
