<?php
/**
 * Front-end styles: a small base file, Japanese typography and per-block styles
 * that load only when the block is on the page.
 *
 * @package WPNecoTheme
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'wp_enqueue_scripts',
	static function (): void {
		wp_enqueue_style( 'neco-theme-base', NECO_THEME_URI . '/assets/css/base.css', array(), NECO_THEME_VERSION );
		wp_enqueue_style( 'neco-theme-prose', NECO_THEME_URI . '/assets/css/prose-ja.css', array( 'neco-theme-base' ), NECO_THEME_VERSION );
	}
);

// The shared content width (PC / phone). Also loaded inside the editor canvas.
add_action(
	'enqueue_block_assets',
	static function (): void {
		wp_enqueue_style( 'neco-theme-layout-width', NECO_THEME_URI . '/assets/css/layout-width.css', array(), NECO_THEME_VERSION );
	}
);

add_action(
	'init',
	static function (): void {
		$dir   = NECO_THEME_DIR . '/assets/css/blocks/';
		$files = glob( $dir . '*.css' );
		foreach ( is_array( $files ) ? $files : array() as $file ) {
			// File name "core-button.css" styles the block "core/button".
			$name  = basename( $file, '.css' );
			$parts = explode( '-', $name, 2 );
			if ( 2 !== count( $parts ) ) {
				continue;
			}
			wp_enqueue_block_style(
				$parts[0] . '/' . $parts[1],
				array(
					'handle' => 'neco-theme-block-' . $name,
					'src'    => NECO_THEME_URI . '/assets/css/blocks/' . $name . '.css',
					'path'   => $file,
					'ver'    => NECO_THEME_VERSION,
				)
			);
		}
	}
);
