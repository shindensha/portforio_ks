<?php
/**
 * Layout module — page display switches (F11), header behaviour, post-list page (F07).
 * Containers, hero and breadcrumbs blocks are registered by the Blocks module.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

final class Module extends BaseModule {

	public const EDITOR_HANDLE = 'neco-layout-editor';

	private ?Display $display = null;

	public function display(): Display {
		if ( null === $this->display ) {
			$this->display = new Display( $this->plugin->resolver(), $this->plugin->assets() );
		}
		return $this->display;
	}

	public function register(): void {
		$this->plugin->assets()->register_feature(
			'layout:header',
			array(
				'style'   => $this->url() . 'assets/header.css',
				'module'  => NECO_URL . 'build/layout-header.js',
				'version' => NECO_VERSION,
			)
		);
	}

	public function boot(): void {
		$this->display()->hooks();
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		add_action( 'enqueue_block_assets', array( $this, 'enqueue_canvas_styles' ) );
		if ( is_admin() ) {
			( new PostListScreen() )->hooks();
		}
	}

	public function enqueue_editor(): void {
		$asset_file = NECO_DIR . 'build/layout-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( self::EDITOR_HANDLE, NECO_URL . 'build/layout-editor.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		wp_set_script_translations( self::EDITOR_HANDLE, 'wp-neco', NECO_DIR . 'languages' );
		wp_add_inline_script(
			self::EDITOR_HANDLE,
			'window.necoLayout = ' . wp_json_encode(
				array(
					'canEditPage'   => true,
					'canEditHeader' => current_user_can( 'neco_edit_site_design' ),
				)
			) . ';',
			'before'
		);
	}

	/** Header styles inside the site editor canvas. */
	public function enqueue_canvas_styles(): void {
		if ( is_admin() ) {
			wp_enqueue_style( 'neco-layout-header', $this->url() . 'assets/header.css', array(), NECO_VERSION );
		}
	}
}
