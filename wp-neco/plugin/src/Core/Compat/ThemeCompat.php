<?php
/**
 * Checks that the WP-NECO theme and plugin versions fit together (design §4.8, §13.5).
 *
 * The plugin also works with other block themes; theme-specific features are then reported
 * as unavailable instead of failing.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Compat;

defined( 'ABSPATH' ) || exit;

/**
 * Checks that the WP-NECO theme and plugin versions fit together (design §4.8, §13.5).
 */
final class ThemeCompat {

	public const THEME_SLUG = 'wp-neco';

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_filter( 'extra_theme_headers', array( $this, 'theme_headers' ) );
		add_filter( 'extra_plugin_headers', array( $this, 'plugin_headers' ) );
		add_action( 'admin_notices', array( $this, 'notices' ) );
	}

	/**
	 * Register the theme header declaring its core requirement.
	 *
	 * @param string[] $headers Registered metadata header names.
	 * @return string[]
	 */
	public function theme_headers( array $headers ): array {
		$headers[] = 'NECO Requires Core';
		return $headers;
	}

	/**
	 * Register the plugin header declaring its theme requirement.
	 *
	 * @param string[] $headers Registered metadata header names.
	 * @return string[]
	 */
	public function plugin_headers( array $headers ): array {
		$headers[] = 'NECO Requires Theme';
		return $headers;
	}

	/**
	 * Whether the active theme (or its parent) is WP-NECO.
	 */
	public static function is_neco_theme(): bool {
		return self::THEME_SLUG === get_template();
	}

	/**
	 * Report active theme compatibility and version requirements.
	 *
	 * @return array{theme_active:bool,theme_version:string,theme_requires_core:string,core_requires_theme:string,problems:string[]}
	 */
	public static function status(): array {
		$theme               = wp_get_theme( get_template() );
		$theme_active        = self::is_neco_theme();
		$theme_version       = $theme_active ? (string) $theme->get( 'Version' ) : '';
		$theme_requires_core = $theme_active ? (string) $theme->get( 'NECO Requires Core' ) : '';

		if ( ! function_exists( 'get_plugin_data' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		$plugin              = get_plugin_data( NECO_FILE, false, false );
		$core_requires_theme = isset( $plugin['NECO Requires Theme'] ) ? (string) $plugin['NECO Requires Theme'] : '';

		$problems = array();
		if ( $theme_active ) {
			if ( '' !== $theme_requires_core && version_compare( NECO_VERSION, $theme_requires_core, '<' ) ) {
				$problems[] = sprintf(
					/* translators: 1: required plugin version, 2: installed plugin version */
					__( 'WP-NECO テーマにはプラグイン %1$s 以上が必要です（現在 %2$s）。プラグインを更新してください。', 'wp-neco' ),
					$theme_requires_core,
					NECO_VERSION
				);
			}
			if ( '' !== $core_requires_theme && '' !== $theme_version && version_compare( $theme_version, $core_requires_theme, '<' ) ) {
				$problems[] = sprintf(
					/* translators: 1: required theme version, 2: installed theme version */
					__( 'WP-NECO プラグインにはテーマ %1$s 以上が必要です（現在 %2$s）。テーマを更新してください。', 'wp-neco' ),
					$core_requires_theme,
					$theme_version
				);
			}
		}

		return array(
			'theme_active'        => $theme_active,
			'theme_version'       => $theme_version,
			'theme_requires_core' => $theme_requires_core,
			'core_requires_theme' => $core_requires_theme,
			'problems'            => $problems,
		);
	}

	/**
	 * Render active theme compatibility notices.
	 */
	public function notices(): void {
		if ( ! current_user_can( 'update_plugins' ) && ! current_user_can( 'update_themes' ) ) {
			return;
		}
		foreach ( self::status()['problems'] as $problem ) {
			printf( '<div class="notice notice-warning"><p>%s</p></div>', esc_html( $problem ) );
		}
	}
}
