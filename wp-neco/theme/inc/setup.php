<?php
/**
 * Theme supports and editor styles.
 *
 * @package WPNecoTheme
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'after_setup_theme',
	static function (): void {
		load_theme_textdomain( 'wp-neco', NECO_THEME_DIR . '/languages' );

		add_theme_support( 'wp-block-styles' );
		add_theme_support( 'responsive-embeds' );
		add_theme_support( 'editor-styles' );
		add_theme_support( 'html5', array( 'comment-form', 'comment-list', 'search-form', 'gallery', 'caption', 'style', 'script' ) );

		// The editor loads the same base styles as the front end, so both render alike.
		add_editor_style(
			array(
				'assets/css/base.css',
				'assets/css/prose-ja.css',
				'assets/css/editor.css',
			)
		);
	}
);

add_filter(
	'extra_theme_headers',
	static function ( array $headers ): array {
		if ( ! in_array( 'NECO Requires Core', $headers, true ) ) {
			$headers[] = 'NECO Requires Core';
		}
		return $headers;
	}
);

// The bundled front-page template displays the contents of a static page.
// Use the posts index when WordPress is set to display the latest posts.
add_filter(
	'frontpage_template_hierarchy',
	static function ( array $templates ): array {
		if ( ! is_home() || is_child_theme() ) {
			return $templates;
		}
		$front_page = get_block_template( get_stylesheet() . '//front-page' );
		if ( $front_page && 'theme' === $front_page->source ) {
			array_unshift( $templates, 'home.php' );
		}
		return $templates;
	}
);
