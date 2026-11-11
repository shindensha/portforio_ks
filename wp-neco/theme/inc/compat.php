<?php
/**
 * The theme requires the WP-NECO plugin (D-33). Without it the site still renders —
 * no fatal errors — and administrators are asked to activate the plugin.
 *
 * @package WPNecoTheme
 */

defined( 'ABSPATH' ) || exit;

/**
 * Whether the WP-NECO plugin is active.
 */
function neco_theme_has_core(): bool {
	return defined( 'NECO_VERSION' ) && class_exists( 'WPNeco\\Plugin' );
}

add_action(
	'admin_notices',
	static function (): void {
		if ( neco_theme_has_core() || ! current_user_can( 'activate_plugins' ) ) {
			return;
		}
		$installed = file_exists( WP_PLUGIN_DIR . '/wp-neco-core/wp-neco-core.php' );
		$url       = $installed ? admin_url( 'plugins.php' ) : admin_url( 'plugin-install.php?tab=upload' );
		$action    = $installed
			? __( 'プラグイン一覧で「WP-NECO」を有効にする', 'wp-neco' )
			: __( '購入時のダウンロードに含まれるプラグインのZIPをアップロードする', 'wp-neco' );

		printf(
			'<div class="notice notice-warning"><p><strong>%1$s</strong> %2$s <a href="%3$s">%4$s</a></p></div>',
			esc_html__( 'WP-NECO テーマには専用プラグイン「WP-NECO」が必要です。', 'wp-neco' ),
			esc_html__( 'プラグインが無効の間は、WP-NECO のブロックや編集機能が使えません。', 'wp-neco' ),
			esc_url( $url ),
			esc_html( $action )
		);
	}
);
