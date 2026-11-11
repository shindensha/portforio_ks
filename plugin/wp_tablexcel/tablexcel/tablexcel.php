<?php
/**
 * Plugin Name: Tablexcel — Excelライクなテーブル
 * Description: セル結合、一括配色、ドラッグによる行列サイズ変更に対応したテーブルブロック。
 * Version: 1.2.1
 * Requires at least: 6.3
 * Requires PHP: 7.4
 * Author: Tablexcel
 * License: GPL-2.0-or-later
 * Text Domain: tablexcel
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action( 'init', 'tablexcel_register_block' );

/** Register local assets with explicit dependencies; no build or CDN required. */
function tablexcel_register_block() {
	$version = '1.2.1';
	wp_register_script(
		'tablexcel-model',
		plugins_url( 'assets/model.js', __FILE__ ),
		array(),
		$version,
		true
	);
	wp_register_script(
		'tablexcel-editor',
		plugins_url( 'assets/editor.js', __FILE__ ),
		array( 'tablexcel-model', 'wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-i18n' ),
		$version,
		true
	);
	wp_set_script_translations( 'tablexcel-editor', 'tablexcel', __DIR__ . '/languages' );
	register_block_type( __DIR__ );
}
