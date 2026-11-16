<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) of: page transitions, the AI setup guide of the
 * AIアシスト screen, theme block patterns and the theme's color variations.
 * Run: php tests/php-standalone/site-extras.php
 */

namespace WPNeco {
	/** Stand-in for the plugin: no keys stored. */
	final class Plugin {
		public static function instance(): self {
			return new self();
		}
		public function secrets(): object {
			return new class() {
				public function has( string $key ): bool {
					return 'assist.gemini' === $key && ! empty( $GLOBALS['neco_test_gemini'] );
				}
				public function uses_dedicated_key(): bool {
					return false;
				}
			};
		}
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}
	require __DIR__ . '/wp-stubs.php';
	function home_url( $p = '' ) {
		return 'https://example.test' . $p;
	}
	function wp_parse_url( $url, $component = -1 ) {
		return parse_url( (string) $url, $component );
	}
	function esc_html_e( $s ) {
		echo htmlspecialchars( (string) $s, ENT_QUOTES );
	}
	require __DIR__ . '/../../plugin/src/Modules/Motion/SiteMotion.php';
	require __DIR__ . '/../../plugin/src/Modules/Assist/Providers.php';
	require __DIR__ . '/../../plugin/src/Modules/Assist/SettingsScreen.php';
	require __DIR__ . '/../../plugin/src/Modules/Fonts/SiteFonts.php';
	if ( ! function_exists( 'sanitize_key' ) ) {
		function sanitize_key( $s ) {
			return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $s ) );
		}
	}

	// ---------- Page transitions ----------
	$list = WPNeco\Modules\Motion\SiteMotion::TRANSITIONS;
	check( 'about ten page transitions', count( $list ) >= 10, (string) count( $list ) );
	check( 'the first ones keep their names', isset( $list['fade'], $list['slide'], $list['zoom'] ) );
	foreach ( $list as $name => $t ) {
		$css = WPNeco\Modules\Motion\SiteMotion::transition_css( $name );
		check( "transition $name", str_starts_with( $css, '@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}' ) && str_contains( $css, '@keyframes neco-vt-out{' ) && str_contains( $css, '@keyframes neco-vt-in{' ) && substr_count( $css, '{' ) === substr_count( $css, '}' ) && '' !== $t[0] );
	}
	check( 'wipe keeps the old page under the new one', str_contains( WPNeco\Modules\Motion\SiteMotion::transition_css( 'wipe' ), 'z-index:1' ) );

	// ---------- AI setup guide ----------
	$settings = array(
		'provider' => '',
		'models'   => array(
			'openai'    => '',
			'anthropic' => '',
			'gemini'    => '',
			'ollama'    => '',
		),
	);
	ob_start();
	WPNeco\Modules\Assist\SettingsScreen::guide( $settings, false );
	$html = (string) ob_get_clean();
	check( 'guide: nothing connected yet, steps open', str_contains( $html, '接続先（API キーまたはローカルLLM）を登録 <strong>（まだ）' ) && str_contains( $html, '<details open>' ) );
	foreach ( array( '使う AI を決める', 'API キーを取る', 'キーをこの画面に登録する', 'モデルを選ぶ', '使いすぎを防ぐ上限を決める', 'エディターで使う', 'うまくいかないとき' ) as $step ) {
		check( "guide step: $step", str_contains( $html, "<li><strong>$step</strong>" ) );
	}
	foreach ( array( 'https://platform.openai.com/api-keys', 'https://console.anthropic.com/settings/keys', 'https://aistudio.google.com/apikey', 'https://ollama.com/download' ) as $url ) {
		check( "guide link $url", str_contains( $html, 'href="' . $url . '" target="_blank" rel="noopener noreferrer"' ) );
	}
	check( 'guide: wp-config constant names', str_contains( $html, 'NECO_ASSIST_OPENAI_KEY' ) && str_contains( $html, 'NECO_SECRET_KEY' ) );
	check( 'guide: the site address for OLLAMA_ORIGINS', str_contains( $html, '<code>https://example.test</code>' ) );
	$GLOBALS['neco_test_gemini'] = true;
	$settings['provider']         = 'gemini';
	$settings['models']['gemini'] = 'gemini-model';
	ob_start();
	WPNeco\Modules\Assist\SettingsScreen::guide( $settings, false );
	$ready = (string) ob_get_clean();
	check( 'guide: ready state folds the steps', str_contains( $ready, '接続先を登録（いま：Google Gemini） <strong>（完了）' ) && str_contains( $ready, '<details>' ) && ! str_contains( $ready, '<details open>' ) );
	check( 'guide: encryption key is a recommendation', str_contains( $ready, '暗号化専用の鍵（NECO_SECRET_KEY）を設定 <strong>（推奨・任意）' ) );

	// ---------- Theme patterns ----------
	$files = glob( __DIR__ . '/../../theme/patterns/*.php' );
	check( 'theme patterns exist', count( $files ) >= 15 );
	foreach ( $files as $file ) {
		$out = shell_exec( 'php -l ' . escapeshellarg( $file ) . ' 2>&1' );
		check( 'php syntax ' . basename( $file ), str_contains( (string) $out, 'No syntax errors' ) );
	}

	// ---------- Site fonts ----------
	$F = WPNeco\Modules\Fonts\SiteFonts::class;
	check( 'font slug from both forms', 'noto-sans-jp' === $F::slug( 'var:preset|font-family|noto-sans-jp' ) && 'kaisei' === $F::slug( 'var(--wp--preset--font-family--kaisei)' ) && '' === $F::slug( 'Arial, sans-serif' ) );
	$entry = $F::entry(
		array( 'slug' => 'zen-maru', 'name' => 'Zen Maru Gothic', 'fontFamily' => '"Zen Maru Gothic", sans-serif' ),
		array( array( 'fontFamily' => 'Zen Maru Gothic', 'fontWeight' => '400', 'fontStyle' => 'normal', 'src' => 'https://example.test/zen.woff2' ), array( 'fontWeight' => '700' ) )
	);
	check( 'font library family becomes a theme.json entry (faces without files dropped)', 'zen-maru' === $entry['slug'] && 1 === count( $entry['fontFace'] ) && 'https://example.test/zen.woff2' === $entry['fontFace'][0]['src'] );
	$json = $F::apply(
		array(
			'version'  => 3,
			'settings' => array( 'typography' => array( 'fontFamilies' => array( 'custom' => array( array( 'slug' => 'kaisei', 'name' => 'Kaisei' ) ) ) ) ),
			'styles'   => array( 'color' => array( 'text' => '#111' ) ),
		),
		'zen-maru',
		'kaisei',
		array( $entry )
	);
	check( 'body and heading typefaces set', 'var:preset|font-family|zen-maru' === $json['styles']['typography']['fontFamily'] && 'var:preset|font-family|kaisei' === $json['styles']['elements']['heading']['typography']['fontFamily'] );
	check( 'chosen library family activated once, others kept', 2 === count( $json['settings']['typography']['fontFamilies']['custom'] ) && '#111' === $json['styles']['color']['text'] && true === $json['isGlobalStylesUserThemeJSON'] );
	$again = $F::apply( $json, '', 'kaisei', array( $entry ) );
	check( 'theme default removes the body choice; no double activation', ! isset( $again['styles']['typography']['fontFamily'] ) && 2 === count( $again['settings']['typography']['fontFamilies']['custom'] ) );

	// ---------- Design studio transitions = motion settings ----------
	$registry = json_decode( (string) file_get_contents( __DIR__ . '/../../plugin/data/registry/studio.json' ), true );
	$field    = array_values( array_filter( $registry['settings'], static fn( $f ) => 'studio.site.transition' === $f['id'] ) )[0];
	check( 'design studio offers the same page transitions', array_slice( $field['options'], 1 ) === array_keys( $list ) && count( $field['studio']['labels'] ) === count( $field['options'] ) );

	// ---------- Color variations ----------
	$lum = static function ( string $hex ): float {
		$c = array_map( static fn( $h ) => hexdec( $h ) / 255, str_split( ltrim( $hex, '#' ), 2 ) );
		$c = array_map( static fn( $v ) => $v <= 0.03928 ? $v / 12.92 : ( ( $v + 0.055 ) / 1.055 ) ** 2.4, $c );
		return 0.2126 * $c[0] + 0.7152 * $c[1] + 0.0722 * $c[2];
	};
	$ratio  = static fn( string $a, string $b ): float => ( max( $lum( $a ), $lum( $b ) ) + 0.05 ) / ( min( $lum( $a ), $lum( $b ) ) + 0.05 );
	$styles = glob( __DIR__ . '/../../theme/styles/*.json' );
	check( 'eleven color variations', count( $styles ) >= 11, (string) count( $styles ) );
	foreach ( array( 'forest', 'ocean', 'sakura', 'citrus', 'midnight', 'lavender' ) as $slug ) {
		$data = json_decode( (string) file_get_contents( __DIR__ . "/../../theme/styles/$slug.json" ), true );
		$p    = array_column( $data['settings']['color']['palette'], 'color', 'slug' );
		check( "$slug: all 14 colors", 14 === count( $p ) && ! empty( $data['title'] ) );
		check( "$slug: text and accents readable (4.5:1)", $ratio( $p['contrast'], $p['base'] ) >= 4.5 && $ratio( $p['contrast-2'], $p['base'] ) >= 4.5 && $ratio( $p['accent-1'], $p['base'] ) >= 4.5 && $ratio( $p['accent-2'], $p['base'] ) >= 4.5 );
	}

	echo $failures ? "\n$failures FAILED\n" : "\nall site extra checks passed\n";
	exit( $failures ? 1 : 0 );
}
