<?php
/**
 * Block styles (design §4.6). All of them read design tokens, so they follow style variations.
 *
 * @package WPNecoTheme
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'init',
	static function (): void {
		$styles = array(
			'core/group'   => array(
				'neco-point'   => __( 'ポイント', 'wp-neco' ),
				'neco-note'    => __( '注意', 'wp-neco' ),
				'neco-warning' => __( '警告', 'wp-neco' ),
				'neco-success' => __( '成功', 'wp-neco' ),
				'neco-quote'   => __( '引用風', 'wp-neco' ),
				'neco-card'    => __( 'カード', 'wp-neco' ),
				'neco-outline' => __( '枠線のみ', 'wp-neco' ),
				'neco-sticky'  => __( 'スクロールに追従（サイドバー用）', 'wp-neco' ),
			),
			'core/heading' => array(
				'neco-underline' => __( '下線', 'wp-neco' ),
			),
			'core/button'  => array(
				'neco-text'  => __( 'テキスト', 'wp-neco' ),
				'neco-arrow' => __( '矢印付き', 'wp-neco' ),
				'neco-pill'  => __( '丸', 'wp-neco' ),
			),
			'core/list'    => array(
				'neco-check'  => __( 'チェック', 'wp-neco' ),
				'neco-number' => __( '番号丸', 'wp-neco' ),
				'neco-arrow'  => __( '矢印', 'wp-neco' ),
			),
			'core/image'   => array(
				'neco-shadow'   => __( '影', 'wp-neco' ),
				'neco-frame'    => __( '枠', 'wp-neco' ),
				'neco-polaroid' => __( 'ポラロイド', 'wp-neco' ),
			),
			'core/columns' => array(
				'neco-sidebar-left' => __( 'サイドバーを左に', 'wp-neco' ),
			),
			'core/table'   => array(
				'neco-borderless' => __( '罫線なし', 'wp-neco' ),
				'neco-compact'    => __( 'コンパクト', 'wp-neco' ),
			),
		);
		foreach ( $styles as $block => $block_styles ) {
			foreach ( $block_styles as $name => $label ) {
				register_block_style(
					$block,
					array(
						'name'  => $name,
						'label' => $label,
					)
				);
			}
		}
	}
);
