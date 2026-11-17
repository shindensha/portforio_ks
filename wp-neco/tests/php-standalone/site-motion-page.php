<?php
/**
 * Writes a public page with the site motion (cursor, loading screen, page transition) for the
 * browser checks: php tests/php-standalone/site-motion-page.php <settings JSON> <out.html> <cursor.js path>
 */

namespace WPNeco\Core\Admin {
	/** Stand-in. */
	final class AdminPage {
		public const SLUG = 'neco';
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	define( 'NECO_VERSION', '0.1.0' );
	require __DIR__ . '/wp-stubs.php';
	$GLOBALS['neco_settings'] = json_decode( (string) ( $argv[1] ?? '{}' ), true ) ?: array();
	$GLOBALS['neco_footer']   = array();
	function get_option( $name, $default = false ) {
		return 'neco_motion_site' === $name ? $GLOBALS['neco_settings'] : $default;
	}
	function add_action( $hook, $fn, ...$rest ) {
		if ( 'wp_footer' === $hook ) {
			$GLOBALS['neco_footer'][] = $fn;
		}
	}
	function wp_enqueue_script_module( ...$args ) {}
	function wp_print_inline_script_tag( $js ) {
		echo '<script>' . $js . '</script>';
	}
	function get_theme_mod( $k, $d = false ) {
		return $d;
	}
	function get_site_icon_url( $s = 512 ) {
		return '';
	}
	function sanitize_hex_color( $c ) {
		return preg_match( '/^#([0-9a-f]{3}|[0-9a-f]{6})$/i', (string) $c ) ? $c : null;
	}
	require __DIR__ . '/../../plugin/src/Core/Security/Sanitizer.php';
	require __DIR__ . '/../../plugin/src/Modules/Motion/SiteMotion.php';
	$m = new WPNeco\Modules\Motion\SiteMotion( '/' );
	ob_start();
	$m->head();
	$head = ob_get_clean();
	ob_start();
	$m->loader();
	$loader = ob_get_clean();
	$m->cursor();
	ob_start();
	foreach ( $GLOBALS['neco_footer'] as $fn ) {
		$fn();
	}
	$footer = ob_get_clean();
	$body   = '<header class="wp-block-template-part"><a href="#a" id="link">リンク</a> <a href="#b" id="photo-link"><img id="photo" alt="" width="300" height="200" src="data:image/svg+xml;utf8,' . rawurlencode( '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#8ab"/></svg>' ) . '"></a> <button id="btn" type="button">ボタン</button> <input id="field" type="text"></header>';
	file_put_contents(
		(string) $argv[2],
		'<!doctype html><html><head><meta charset="utf-8">' . $head . '<style>body{margin:0;padding:40px;font-family:sans-serif}header{display:flex;gap:40px;align-items:center}</style></head><body>'
			. $loader . '<div class="wp-site-blocks">' . $body . '</div>' . $footer
			// Inline: a module from a file:// page may not load another file.
			. '<script type="module">' . (string) file_get_contents( (string) $argv[3] ) . '</script></body></html>'
	);
}
