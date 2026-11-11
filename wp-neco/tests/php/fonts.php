<?php
/** Fonts integration checks: native library, fallbacks and family-level face selection. */

use WPNeco\Modules\Fonts\Module;
use WPNeco\Modules\Fonts\UsageCollector;
use WPNeco\Plugin;

if ( ! defined( 'ABSPATH' ) || ! class_exists( Plugin::class ) || ! neco_is_module_active( 'fonts' ) ) {
	echo "Fonts module is not active.\n";
	exit( 1 );
}

$passed = 0;
$failed = array();
$check = static function ( string $label, $actual, $expected ) use ( &$passed, &$failed ): void {
	if ( $actual === $expected ) {
		++$passed;
	} else {
		$failed[] = $label . ': expected ' . wp_json_encode( $expected ) . ', got ' . wp_json_encode( $actual );
	}
};
$user = get_current_user_id();
$font_id = 0;
$option_before = get_option( Module::OPTION, null );
$inject = static function ( $data ) {
	$families = array();
	foreach ( array( 'used', 'unused' ) as $name ) {
		$families[] = array(
			'name' => 'Audit ' . $name,
			'slug' => 'neco-audit-' . $name,
			'fontFamily' => '"Audit ' . $name . '"',
			'fontFace' => array( array( 'fontFamily' => 'Audit ' . $name, 'fontWeight' => '400', 'fontStyle' => 'normal', 'src' => home_url( '/audit-' . $name . '.woff2' ) ) ),
		);
	}
	return $data->update_with( array( 'version' => 3, 'settings' => array( 'typography' => array( 'fontFamilies' => $families ) ) ) );
};

try {
	foreach ( array( 'Gothic' => 'gothic', '明朝' => 'mincho', 'Rounded' => 'maru', 'Code' => 'mono' ) as $name => $group ) {
		$check( 'fallback group ' . $name, Module::group_of( $name ), $group );
		$check( 'Japanese fallback ' . $name, Module::with_fallback( $name ), $name . ', ' . Module::FALLBACKS[ $group ] );
	}
	$check( 'generic fallback is preserved', Module::with_fallback( 'Example, sans-serif' ), 'Example, sans-serif' );
	$check( 'font variable is preserved', Module::with_fallback( 'var(--wp--preset--font-family--gothic)' ), 'var(--wp--preset--font-family--gothic)' );
	$check( 'both token syntaxes recognized', UsageCollector::slugs_in( 'var:preset|font-family|one var(--wp--preset--font-family--two)' ), array( 'one', 'two' ) );
	update_option( Module::OPTION, array( 'google' => false ), false );
	if ( isset( WP_Font_Library::get_instance()->get_font_collections()['google-fonts'] ) ) {
		Module::collections();
	}
	$check( 'Google collection hidden by default', isset( WP_Font_Library::get_instance()->get_font_collections()['google-fonts'] ), false );
	$check( 'native font family type registered', post_type_exists( 'wp_font_family' ), true );
	$check( 'native font face type registered', post_type_exists( 'wp_font_face' ), true );

	$settings = array( 'name' => 'Audit Native', 'slug' => 'neco-audit-native-' . strtolower( wp_generate_password( 8, false ) ), 'fontFamily' => '"Audit Native"' );
	$request = new WP_REST_Request( 'POST', '/wp/v2/font-families' );
	$request->set_body_params( array( 'font_family_settings' => wp_json_encode( $settings ) ) );
	wp_set_current_user( 0 );
	$check( 'native library anonymous creation refused', rest_get_server()->dispatch( $request )->get_status(), 401 );
	wp_set_current_user( (int) get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) )[0] );
	$request = new WP_REST_Request( 'POST', '/wp/v2/font-families' );
	$request->set_body_params( array( 'font_family_settings' => wp_json_encode( $settings ) ) );
	$response = rest_get_server()->dispatch( $request );
	$check( 'native library family creation', $response->get_status(), 201 );
	$font_id = (int) ( $response->get_data()['id'] ?? 0 );
	$check( 'family stored as native post', get_post_type( $font_id ), 'wp_font_family' );
	$check( 'no duplicate NECO font list', array_keys( Module::settings() ), array( 'google' ) );

	// Use local definitions without downloading font files or contacting a provider.
	add_filter( 'wp_theme_json_data_theme', $inject, 1 );
	WP_Theme_JSON_Resolver::clean_cached_data();
	$families = UsageCollector::families();
	$check( 'family found in Global Styles', isset( $families['neco-audit-used'] ), true );
	$check( 'theme family gets Japanese fallback', str_contains( $families['neco-audit-used']['fontFamily'] ?? '', 'Hiragino Sans' ), true );
	$check( 'local face registered', $families['neco-audit-used']['faces'] ?? 0, 1 );
	render_block( array( 'blockName' => 'core/paragraph', 'attrs' => array( 'fontFamily' => 'neco-audit-used' ), 'innerBlocks' => array(), 'innerHTML' => '<p>Font probe</p>', 'innerContent' => array( '<p>Font probe</p>' ) ) );
	ob_start();
	Plugin::instance()->modules()->get( 'fonts' )->print_font_faces();
	$css = ob_get_clean();
	$check( 'used family face printed', str_contains( $css, '/audit-used.woff2' ), true );
	$check( 'unused family face omitted', str_contains( $css, '/audit-unused.woff2' ), false );
} finally {
	remove_filter( 'wp_theme_json_data_theme', $inject, 1 );
	WP_Theme_JSON_Resolver::clean_cached_data();
	if ( $font_id ) {
		wp_delete_post( $font_id, true );
	}
	if ( null === $option_before ) {
		delete_option( Module::OPTION );
	} else {
		update_option( Module::OPTION, $option_before );
	}
	wp_set_current_user( $user );
}
foreach ( $failed as $failure ) {
	echo "  FAIL  {$failure}\n";
}
printf( "WP-NECO Fonts checks: %d passed, %d failed\n", $passed, count( $failed ) );
if ( $failed ) {
	exit( 1 );
}
