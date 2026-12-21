<?php
/**
 * 記事まわり module: the image for posts without a featured image (first image of the content
 * or 「NO IMAGE」), related posts and SNS share buttons. Every feature is off until it is switched
 * on in 「WP-NECO → 記事まわり」, so turning the module on changes nothing by itself.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

/**
 * Article module.
 */
final class Module extends BaseModule {

	public const EDITOR_HANDLE = 'neco-article-editor';

	/**
	 * Register.
	 */
	public function register(): void {
		add_action( 'init', array( self::class, 'register_block' ) );
	}

	/**
	 * Boot.
	 */
	public function boot(): void {
		Thumbnail::hooks();
		Related::hooks();
		Share::hooks();
		Views::hooks();
		Pr::hooks();
		Author::hooks();
		Speakers::hooks();
		add_action( 'enqueue_block_editor_assets', array( self::class, 'enqueue_editor' ) );
		add_action( 'wp_enqueue_scripts', array( self::class, 'related_style' ) );
		if ( is_admin() ) {
			( new SettingsScreen() )->hooks();
		}
	}

	/**
	 * The share buttons and ふきだし blocks belong to this module.
	 */
	public static function register_block(): void {
		foreach ( array( 'share-buttons' => Share::BLOCK, 'balloon' => 'neco/balloon', 'author-box' => Author::BLOCK ) as $folder => $name ) {
			$dir = NECO_DIR . 'build/blocks/' . $folder;
			if ( is_readable( $dir . '/block.json' ) && ! \WP_Block_Type_Registry::get_instance()->is_registered( $name ) ) {
				register_block_type( $dir );
			}
		}
		add_filter( 'block_categories_all', array( \WPNeco\Modules\Blocks\Module::class, 'category' ) );
	}

	/**
	 * The related posts use the 投稿カード stylesheet; load it in the head on single posts so the
	 * cards do not change after the page appears.
	 */
	public static function related_style(): void {
		$s = Settings::get()['related'];
		if ( ! $s['auto'] || ! is_singular( $s['postTypes'] ) ) {
			return;
		}
		$handle = function_exists( 'generate_block_asset_handle' ) ? generate_block_asset_handle( 'neco/post-cards', 'style' ) : '';
		if ( '' !== $handle && wp_style_is( $handle, 'registered' ) ) {
			wp_enqueue_style( $handle );
		}
	}

	/**
	 * The 「記事まわり」 panel in the document sidebar.
	 */
	public static function enqueue_editor(): void {
		$asset_file = NECO_DIR . 'build/article-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( self::EDITOR_HANDLE, NECO_URL . 'build/article-editor.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		wp_set_script_translations( self::EDITOR_HANDLE, 'wp-neco', NECO_DIR . 'languages' );
		$s = Settings::get();
		wp_add_inline_script(
			self::EDITOR_HANDLE,
			'window.necoArticle=' . wp_json_encode(
				array(
					'related' => array(
						'auto'      => $s['related']['auto'],
						'postTypes' => $s['related']['postTypes'],
					),
					'share'   => array(
						'auto'      => $s['share']['auto'],
						'postTypes' => $s['share']['postTypes'],
					),
					'pr'      => array(
						'mode'      => $s['pr']['mode'],
						'postTypes' => $s['pr']['postTypes'],
					),
					'author'  => array(
						'auto'      => $s['author']['auto'],
						'postTypes' => $s['author']['postTypes'],
					),
				)
			) . ';',
			'before'
		);
	}
}
