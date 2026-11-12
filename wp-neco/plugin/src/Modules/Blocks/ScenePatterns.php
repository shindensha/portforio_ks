<?php
/**
 * Representative scroll scenes as block patterns (design §8.5 M-3): the former Parallax
 * Studio's initial scene and other typical scenes, rebuilt with neco/scroll-scene, normal
 * child blocks and necoFx. They are used to compare with the former editor and as starting
 * points. Defined in plugin/data/patterns/scenes.json.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the scene patterns.
 */
final class ScenePatterns {

	/**
	 * Register the pattern category and patterns.
	 */
	public static function register(): void {
		$file = NECO_DIR . 'data/patterns/scenes.json';
		if ( ! function_exists( 'register_block_pattern' ) || ! is_readable( $file ) ) {
			return;
		}
		$index = json_decode( (string) file_get_contents( $file ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
		if ( ! is_array( $index ) || empty( $index['patterns'] ) ) {
			return;
		}
		$category = (string) ( $index['category'] ?? 'neco-scenes' );
		register_block_pattern_category( $category, array( 'label' => __( 'WP-NECO：スクロールシーン', 'wp-neco' ) ) );
		foreach ( (array) $index['patterns'] as $pattern ) {
			$path = NECO_DIR . 'data/patterns/' . basename( (string) ( $pattern['file'] ?? '' ) );
			if ( ! is_readable( $path ) || ! preg_match( '/^[a-z0-9-]+$/', (string) ( $pattern['slug'] ?? '' ) ) ) {
				continue;
			}
			register_block_pattern(
				'wp-neco/' . $pattern['slug'],
				array(
					'title'       => (string) ( $pattern['title'] ?? $pattern['slug'] ),
					'description' => (string) ( $pattern['description'] ?? '' ),
					'categories'  => array( $category ),
					'keywords'    => array_map( 'strval', (array) ( $pattern['keywords'] ?? array() ) ),
					'blockTypes'  => array( 'neco/scroll-scene' ),
					'content'     => (string) file_get_contents( $path ), // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
				)
			);
		}
	}
}
