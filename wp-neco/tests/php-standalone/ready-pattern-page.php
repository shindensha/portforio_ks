<?php
/**
 * Writes a public-like page of each 「すぐ使えるブロック」 pattern for the browser check: the
 * pattern markup with the motion classes added to each block's first tag by the real motion
 * output builder (as render_block does on a site), the theme / block / motion CSS and runtime.
 * Run: php tests/php-standalone/ready-pattern-page.php <out-dir>
 */

namespace WPNeco\Core\Assets {
	class AssetManager {
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	function trailingslashit( $s ) {
		return rtrim( (string) $s, '/\\' ) . '/';
	}
	function apply_filters( $hook, $value ) {
		return $value;
	}
	function wp_json_encode( $v, $f = 0 ) {
		return json_encode( $v, $f );
	}
	function _wp_to_kebab_case( $s ) {
		return strtolower( (string) preg_replace( '/(?<=[a-z0-9])(?=[A-Z0-9])|[^A-Za-z0-9]+/', '-', (string) $s ) );
	}
	$root = realpath( __DIR__ . '/../..' );
	require $root . '/plugin/src/Core/Security/Sanitizer.php';
	require $root . '/plugin/src/Modules/Motion/EffectRegistry.php';
	require $root . '/plugin/src/Modules/Motion/Fx.php';
	require $root . '/plugin/src/Modules/Motion/Renderer.php';
	$fx  = new WPNeco\Modules\Motion\Fx( new WPNeco\Modules\Motion\EffectRegistry( $root . '/plugin/data/effects' ) );
	$out = $argv[1];
	@mkdir( $out, 0777, true ); // phpcs:ignore
	$css = '';
	foreach ( array( 'node_modules/@wordpress/block-library/build-style/style.css', 'theme/assets/css/base.css', 'plugin/modules/motion/assets/core.css', 'plugin/modules/motion/assets/reveal.css', 'plugin/modules/motion/assets/interact.css' ) as $f ) {
		$css .= file_get_contents( $root . '/' . $f ) . "\n"; // phpcs:ignore
	}
	// Theme tokens used by the patterns (WordPress prints them from theme.json).
	$theme = json_decode( (string) file_get_contents( $root . '/theme/theme.json' ), true ); // phpcs:ignore
	$vars  = '';
	foreach ( $theme['settings']['spacing']['spacingSizes'] as $s ) {
		$vars .= '--wp--preset--spacing--' . _wp_to_kebab_case( $s['slug'] ) . ':' . $s['size'] . ';';
	}
	foreach ( $theme['settings']['typography']['fontSizes'] as $s ) {
		$size  = is_array( $s['fluid'] ?? null ) ? 'clamp(' . $s['fluid']['min'] . ',' . $s['size'] . ',' . $s['fluid']['max'] . ')' : $s['size'];
		$vars .= '--wp--preset--font-size--' . _wp_to_kebab_case( $s['slug'] ) . ':' . $size . ';';
	}
	foreach ( $theme['settings']['color']['palette'] as $c ) {
		$vars .= '--wp--preset--color--' . $c['slug'] . ':' . $c['color'] . ';';
	}
	$classes = '';
	foreach ( $theme['settings']['color']['palette'] as $c ) {
		$classes .= '.has-' . $c['slug'] . '-color{color:var(--wp--preset--color--' . $c['slug'] . ') !important}.has-' . $c['slug'] . '-background-color{background-color:var(--wp--preset--color--' . $c['slug'] . ')}';
	}
	foreach ( $theme['settings']['typography']['fontSizes'] as $s ) {
		$slug     = _wp_to_kebab_case( $s['slug'] );
		$classes .= '.has-' . $slug . '-font-size{font-size:var(--wp--preset--font-size--' . $slug . ')}';
	}
	$runtime = file_get_contents( $root . '/plugin/build/motion-runtime.js' ); // phpcs:ignore
	foreach ( glob( $root . '/theme/patterns/ready-*.php' ) as $file ) {
		$markup = (string) file_get_contents( $file ); // phpcs:ignore
		$markup = substr( $markup, strpos( $markup, '?>' ) + 2 );
		$markup = str_replace( '<?php echo esc_url( get_theme_file_uri() ); ?>', 'file://' . $root . '/theme', $markup );
		// Motion classes on the first tag after each block comment that has necoFx.
		$markup = preg_replace_callback(
			'#<!-- wp:([a-z0-9/-]+) (\{.*?\}) -->\s*<([a-z0-9]+)([^>]*)>#s',
			static function ( $m ) use ( $fx ) {
				$attrs = json_decode( $m[2], true );
				if ( empty( $attrs['necoFx'] ) ) {
					return $m[0];
				}
				$name = false === strpos( $m[1], '/' ) ? 'core/' . $m[1] : $m[1];
				$o    = WPNeco\Modules\Motion\Renderer::output( $fx->normalize( $attrs['necoFx'], $name ) );
				$tag  = $m[4];
				$tag  = preg_match( '/class="/', $tag ) ? preg_replace( '/class="/', 'class="' . implode( ' ', $o['classes'] ) . ' ', $tag, 1 ) : ' class="' . implode( ' ', $o['classes'] ) . '"' . $tag;
				foreach ( $o['data'] as $k => $v ) {
					$tag .= ' ' . $k . '="' . htmlspecialchars( $v, ENT_QUOTES ) . '"';
				}
				if ( $o['style'] ) {
					$tag = preg_match( '/style="/', $tag ) ? preg_replace( '/style="/', 'style="' . implode( ';', $o['style'] ) . ';', $tag, 1 ) : $tag . ' style="' . implode( ';', $o['style'] ) . '"';
				}
				return substr( $m[0], 0, strrpos( $m[0], '<' ) ) . '<' . $m[3] . $tag . '>';
			},
			$markup
		);
		$html = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{' . $vars . '}' . $classes . 'body{margin:0;font-family:sans-serif;line-height:1.7}.wp-site-blocks>*{max-width:none}.is-layout-constrained>:where(:not(.alignfull)){max-width:1100px;margin-inline:auto}.is-style-neco-card{background:#fff;border:1px solid #ddd;border-radius:12px;padding:24px}' . $css . '</style></head><body><div style="height:1100px;background:#eef">最初の画面</div><main class="wp-site-blocks">'
			. $markup . '</main><div style="height:900px"></div><script type="module">' . $runtime . '</script></body></html>';
		file_put_contents( $out . '/' . basename( $file, '.php' ) . '.html', $html ); // phpcs:ignore
	}
	echo "written\n";
}
