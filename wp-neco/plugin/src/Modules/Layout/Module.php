<?php
/**
 * Layout module — page display switches (F11), header behaviour, post lists (F07: page or
 * post archive templates).
 * Containers, hero and breadcrumbs blocks are registered by the Blocks module.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

/**
 * Provides page display switches, header behaviour and post list management.
 */
final class Module extends BaseModule {

	public const EDITOR_HANDLE = 'neco-layout-editor';

	/**
	 * Display.
	 *
	 * @var Display|null
	 */
	private ?Display $display = null;

	/**
	 * Return the display condition evaluator.
	 */
	public function display(): Display {
		if ( null === $this->display ) {
			$this->display = new Display( $this->plugin->resolver(), $this->plugin->assets() );
		}
		return $this->display;
	}

	/**
	 * Register the module’s features.
	 */
	public function register(): void {
		$this->plugin->assets()->register_feature(
			'layout:post-grid',
			array(
				'style'   => $this->url() . 'assets/post-list.css',
				'version' => NECO_VERSION,
			)
		);
		$this->plugin->assets()->register_feature(
			'layout:builder',
			array(
				'style'   => $this->url() . 'assets/builder.css',
				'version' => NECO_VERSION,
			)
		);
		$this->plugin->assets()->register_feature(
			'layout:header',
			array(
				'style'   => $this->url() . 'assets/header.css',
				'module'  => NECO_URL . 'build/layout-header.js',
				'version' => NECO_VERSION,
			)
		);
	}

	/**
	 * Attach the module’s runtime hooks.
	 */
	public function boot(): void {
		$this->display()->hooks();
		PartRules::hooks();
		HeaderStudio::hooks();
		LanguageNav::hooks();
		add_filter( 'render_block', array( $this, 'builder_assets' ), 10, 2 );
		add_action( 'pre_get_posts', array( PostListArchive::class, 'pre_get_posts' ) );
		add_filter( 'render_block_core/post-template', array( $this, 'post_grid' ), 10, 2 );
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		add_action( 'enqueue_block_assets', array( $this, 'enqueue_canvas_styles' ) );
		if ( is_admin() ) {
			( new PostListScreen() )->hooks();
			( new PartsScreen() )->hooks();
		}
	}

	/**
	 * Fixed tablet / mobile column counts of a post list (F07): load their small stylesheet
	 * only on pages that use them.
	 *
	 * @param string              $html Rendered HTML.
	 * @param array<string,mixed> $block Block being processed.
	 */
	public function post_grid( $html, array $block ): string {
		$class = (string) ( $block['attrs']['className'] ?? '' );
		if ( false !== strpos( $class, 'neco-post-grid' ) ) {
			$this->plugin->assets()->use( 'layout:post-grid' );
		}
		return (string) $html;
	}

	/**
	 * Header / footer builder rows and per-device visibility: load their stylesheet only when
	 * a block uses them (design §7.8.5).
	 *
	 * @param string              $html  Rendered HTML.
	 * @param array<string,mixed> $block Block.
	 */
	public function builder_assets( $html, array $block ): string {
		$class = (string) ( $block['attrs']['className'] ?? '' );
		if ( '' !== $class && preg_match( '/\bneco-(hrow|fcols|hide-(mobile|desktop))\b/', $class ) ) {
			$this->plugin->assets()->use( 'layout:builder' );
		}
		return (string) $html;
	}

	/**
	 * Enqueue the block editor assets.
	 */
	public function enqueue_editor(): void {
		$asset_file = NECO_DIR . 'build/layout-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( self::EDITOR_HANDLE, NECO_URL . 'build/layout-editor.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		wp_set_script_translations( self::EDITOR_HANDLE, 'wp-neco', NECO_DIR . 'languages' );
		if ( is_readable( NECO_DIR . 'build/layout-editor.css' ) ) {
			wp_enqueue_style( self::EDITOR_HANDLE, NECO_URL . 'build/layout-editor.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
		}
		wp_add_inline_script(
			self::EDITOR_HANDLE,
			'window.necoLayout = ' . wp_json_encode(
				array(
					'canEditPage'   => true,
					'canEditHeader' => current_user_can( 'neco_edit_site_design' ),
					'languages'     => self::languages(),
				)
			) . ';',
			'before'
		);
	}

	/**
	 * Header and post grid styles inside the editor canvas.
	 */
	public function enqueue_canvas_styles(): void {
		if ( is_admin() ) {
			wp_enqueue_style( 'neco-layout-header', $this->url() . 'assets/header.css', array(), NECO_VERSION );
			wp_enqueue_style( 'neco-layout-post-grid', $this->url() . 'assets/post-list.css', array(), NECO_VERSION );
			wp_enqueue_style( 'neco-layout-builder', $this->url() . 'assets/builder.css', array(), NECO_VERSION );
		}
	}

	/**
	 * Polylang languages for the editor (slug, name).
	 *
	 * @return array<int,array{slug:string,name:string}>
	 */
	private static function languages(): array {
		$out = array();
		if ( function_exists( 'pll_languages_list' ) ) {
			foreach ( (array) pll_languages_list( array( 'fields' => '' ) ) as $language ) {
				if ( is_object( $language ) ) {
					$out[] = array(
						'slug' => (string) $language->slug,
						'name' => (string) $language->name,
					);
				}
			}
		}
		return $out;
	}
}
