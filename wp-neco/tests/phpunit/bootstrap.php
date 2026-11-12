<?php
/**
 * PHPUnit bootstrap: the WordPress install to test against (NECO_WP_PATH) and WP-CLI.
 *
 * @package WPNeco
 */

require_once dirname( __DIR__, 2 ) . '/vendor/autoload.php';

if ( ! getenv( 'NECO_WP_PATH' ) ) {
	fwrite( STDERR, "Set NECO_WP_PATH to the WordPress install used for the checks.\n" );
	exit( 1 );
}
