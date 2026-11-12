<?php
/**
 * Editor script that is always present on block editor screens (stable block ids, registry client).
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Assets;

defined( 'ABSPATH' ) || exit;

/**
 * Editor script that is always present on block editor screens (stable block ids, registry client).
 */
final class EditorAssets {

	public const HANDLE = 'neco-editor-core';

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue' ) );
	}

	/**
	 * Enqueue the required assets.
	 */
	public function enqueue(): void {
		$asset_file = NECO_DIR . 'build/editor-core.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return; // Not built yet (development checkout).
		}
		$asset = require $asset_file;
		wp_enqueue_script(
			self::HANDLE,
			NECO_URL . 'build/editor-core.js',
			isset( $asset['dependencies'] ) && is_array( $asset['dependencies'] ) ? $asset['dependencies'] : array(),
			isset( $asset['version'] ) ? (string) $asset['version'] : NECO_VERSION,
			true
		);
		wp_set_script_translations( self::HANDLE, 'wp-neco', NECO_DIR . 'languages' );
	}
}
