<?php
/**
 * Studio module — 編集体験 (design §7.1).
 *
 * M1: settings search (sidebar + command palette), settings related to the selected block,
 * a simple CSS inspector, and the three-row quick inserter.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Studio;

use WPNeco\Core\Module as BaseModule;
use WPNeco\Core\Settings\Context;

defined( 'ABSPATH' ) || exit;

final class Module extends BaseModule {

	public const EDITOR_HANDLE = 'neco-studio-editor';

	/** Default fixed blocks of the quick inserter's top row. */
	public const DEFAULT_FIXED = array( 'core/paragraph', 'core/heading', 'core/image', 'core/list' );

	public function boot(): void {
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		if ( is_admin() ) {
			( new SettingsScreen() )->hooks();
		}
	}

	/** @return string[] */
	public static function fixed_blocks(): array {
		$site  = get_option( 'neco_site', array() );
		$saved = is_array( $site ) ? ( $site['studio']['quickInserter']['fixed'] ?? null ) : null;
		if ( ! is_array( $saved ) ) {
			return self::DEFAULT_FIXED;
		}
		return array_values(
			array_slice(
				array_filter( $saved, static fn( $name ) => is_string( $name ) && preg_match( '#^[a-z0-9-]+/[a-z0-9-]+(?:/[a-z0-9-]+)?$#', $name ) ),
				0,
				4
			)
		);
	}

	public function enqueue_editor(): void {
		$asset_file = NECO_DIR . 'build/studio-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( self::EDITOR_HANDLE, NECO_URL . 'build/studio-editor.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		if ( is_readable( NECO_DIR . 'build/studio-editor.css' ) ) {
			wp_enqueue_style( self::EDITOR_HANDLE, NECO_URL . 'build/studio-editor.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
		}
		wp_set_script_translations( self::EDITOR_HANDLE, 'wp-neco', NECO_DIR . 'languages' );

		$registry = $this->plugin->registry();
		$resolver = $this->plugin->resolver();
		$site     = array();
		foreach ( $registry->all() as $id => $definition ) {
			if ( in_array( 'site', $definition['scopes'], true ) ) {
				$resolved     = $resolver->resolve( $id, new Context() );
				$site[ $id ]  = $resolved ? array(
					'value' => $resolved['value'],
					'layer' => $resolved['layer'],
				) : null;
			}
		}

		$data = array(
			'settings'      => array_values( $registry->all() ),
			'site'          => $site,
			'canManageSite' => current_user_can( 'neco_manage_settings' ),
			'canEditDesign' => current_user_can( 'neco_edit_site_design' ),
			'theme'         => get_stylesheet(),
			'siteEditorUrl' => admin_url( 'site-editor.php' ),
			'quickInserter' => array(
				'enabled' => (bool) ( $site['studio.quickInserter.enabled']['value'] ?? true ),
				'fixed'   => self::fixed_blocks(),
			),
		);
		wp_add_inline_script( self::EDITOR_HANDLE, 'window.necoStudio = ' . wp_json_encode( $data, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE ) . ';', 'before' );
	}
}
