<?php
/**
 * Pattern categories. Pattern files in /patterns are registered by WordPress automatically.
 *
 * @package WPNecoTheme
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'init',
	static function (): void {
		$categories = array(
			'neco-hero'      => __( 'WP-NECO：ヒーロー', 'wp-neco' ),
			'neco-article'   => __( 'WP-NECO：記事装飾', 'wp-neco' ),
			'neco-corporate' => __( 'WP-NECO：企業サイト', 'wp-neco' ),
			'neco-blog'      => __( 'WP-NECO：ブログ', 'wp-neco' ),
			'neco-posts'     => __( 'WP-NECO：記事一覧', 'wp-neco' ),
		);
		foreach ( $categories as $slug => $label ) {
			register_block_pattern_category( $slug, array( 'label' => $label ) );
		}
	}
);
