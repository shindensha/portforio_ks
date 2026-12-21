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
			// 「すぐ使えるブロック」: block-sized patterns with motion and spacing already set.
			'neco-ready-hero'    => __( 'すぐ使えるブロック：導入・ヒーロー', 'wp-neco' ),
			'neco-ready-feature' => __( 'すぐ使えるブロック：特徴・サービス', 'wp-neco' ),
			'neco-ready-media'   => __( 'すぐ使えるブロック：画像と文章', 'wp-neco' ),
			'neco-ready-info'    => __( 'すぐ使えるブロック：数字・流れ・料金', 'wp-neco' ),
			'neco-ready-voice'   => __( 'すぐ使えるブロック：お客様の声・人物', 'wp-neco' ),
			'neco-ready-cta'     => __( 'すぐ使えるブロック：行動の呼びかけ', 'wp-neco' ),
			'neco-ready-text'    => __( 'すぐ使えるブロック：見出し・文章', 'wp-neco' ),
		);
		foreach ( $categories as $slug => $label ) {
			register_block_pattern_category( $slug, array( 'label' => $label ) );
		}
	}
);
