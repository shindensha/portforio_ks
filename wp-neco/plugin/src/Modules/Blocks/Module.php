<?php
/**
 * Blocks module — WP-NECO blocks (design §7.3).
 *
 * Every block lives in build/blocks/<name>/ (block.json + built scripts). Blocks owned by
 * another module (for example the table) are registered by that module instead, so they
 * follow its on/off switch.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

/**
 * Blocks module — WP-NECO blocks (design §7.3).
 */
final class Module extends BaseModule {

	/** Block folder => module that registers it (when not this one). */
	public const OWNERS = array(
		'table' => 'table',
	);

	/**
	 * Register the module’s features.
	 */
	public function register(): void {
		add_action( 'init', array( $this, 'register_blocks' ) );
		add_filter( 'block_categories_all', array( self::class, 'category' ) );
		add_action( 'enqueue_block_editor_assets', array( self::class, 'editor_previews' ) );
	}

	/**
	 * Inspector pickers show real designs (the heading design list), so the block's front-end
	 * style is also needed outside the editor canvas.
	 */
	public static function editor_previews(): void {
		$handle = generate_block_asset_handle( 'neco/heading', 'style' );
		if ( wp_style_is( $handle, 'registered' ) ) {
			wp_enqueue_style( $handle );
		}
	}

	/**
	 * Attach the module’s runtime hooks.
	 */
	public function boot(): void {
		add_action(
			'rest_api_init',
			function (): void {
				( new EmbedController( $this->plugin->http() ) )->register_routes();
			}
		);
	}

	/**
	 * Register the server-rendered content blocks.
	 */
	public function register_blocks(): void {
		foreach ( self::folders() as $folder ) {
			if ( isset( self::OWNERS[ $folder ] ) ) {
				continue;
			}
			register_block_type( NECO_DIR . 'build/blocks/' . $folder );
		}
	}

	/**
	 * Return the supported content block directories.
	 *
	 * @return string[] Built block folders.
	 */
	public static function folders(): array {
		$dirs = glob( NECO_DIR . 'build/blocks/*/block.json' );
		return array_map( static fn( string $file ): string => basename( dirname( $file ) ), is_array( $dirs ) ? $dirs : array() );
	}

	/**
	 * A "WP-NECO" category at the top of the inserter.
	 *
	 * @param array<int,array<string,mixed>> $categories Categories.
	 * @return array<int,array<string,mixed>>
	 */
	public static function category( array $categories ): array {
		foreach ( $categories as $category ) {
			if ( 'neco' === ( $category['slug'] ?? '' ) ) {
				return $categories;
			}
		}
		array_unshift(
			$categories,
			array(
				'slug'  => 'neco',
				'title' => 'WP-NECO',
				'icon'  => null,
			)
		);
		return $categories;
	}
}
