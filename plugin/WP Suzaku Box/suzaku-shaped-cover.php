<?php
/**
 * Plugin Name:       Suzaku Shaped Cover
 * Description:       ピン止め・背景パララックス・波型境界線・背景動画・タイピングなどのスクロール演出に対応したブロック集です。
 * Version:           1.16.1
 * Requires at least: 6.2
 * Requires PHP:      7.4
 * Author:            Suzaku
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       suzaku-shaped-cover
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Register the block and its scripts.
 */
function suzaku_shaped_cover_register_block() {
	$version = '1.16.1';

	wp_register_script(
		'suzaku-design',
		plugins_url( 'design.js', __FILE__ ),
		array(),
		$version,
		true
	);
	wp_register_script(
		'suzaku-design-editor',
		plugins_url( 'editor-design.js', __FILE__ ),
		array( 'suzaku-design', 'wp-block-editor', 'wp-components', 'wp-element', 'wp-i18n' ),
		$version,
		true
	);
	wp_register_style( 'suzaku-design-style', plugins_url( 'design.css', __FILE__ ), array(), $version );
	wp_register_style( 'suzaku-design-editor-style', plugins_url( 'editor-design.css', __FILE__ ), array(), $version );

	wp_register_script(
		'suzaku-shaped-cover-editor',
		plugins_url( 'index.js', __FILE__ ),
		array(
			'suzaku-design-editor',
			'wp-blocks',
			'wp-block-editor',
			'wp-components',
			'wp-element',
			'wp-i18n',
		),
		$version,
		true
	);

	wp_register_script(
		'suzaku-shaped-cover-view',
		plugins_url( 'view.js', __FILE__ ),
		array( 'suzaku-design' ),
		$version,
		true
	);

	wp_register_script(
		'suzaku-split-cover-editor',
		plugins_url( 'split/index.js', __FILE__ ),
		array(
			'suzaku-design-editor',
			'wp-blocks',
			'wp-block-editor',
			'wp-components',
			'wp-element',
			'wp-i18n',
		),
		$version,
		true
	);

	wp_register_script(
		'suzaku-image-text-box-editor',
		plugins_url( 'image-text-box/index.js', __FILE__ ),
		array(
			'suzaku-design-editor',
			'wp-blocks',
			'wp-block-editor',
			'wp-components',
			'wp-element',
			'wp-i18n',
		),
		$version,
		true
	);

	wp_register_script(
		'suzaku-pinned-box-editor',
		plugins_url( 'pinned/index.js', __FILE__ ),
		array( 'suzaku-design-editor', 'wp-blocks', 'wp-block-editor', 'wp-components', 'wp-element', 'wp-i18n' ),
		$version,
		true
	);

	register_block_type( __DIR__ . '/block.json' );
	register_block_type( __DIR__ . '/split/block.json' );
	register_block_type( __DIR__ . '/image-text-box/block.json' );
	register_block_type( __DIR__ . '/pinned/block.json' );
}
add_action( 'init', 'suzaku_shaped_cover_register_block' );
