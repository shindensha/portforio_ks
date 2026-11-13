<?php
/** Install/remove the test-only cache on a disposable site. @package WPNeco */
$site = getenv( 'NECO_WP_PATH' ) ?: getenv( 'NECO_LOCAL_SITE_PATH' );
if ( ! $site || ! is_file( $site . '/wp-load.php' ) ) {
	throw new RuntimeException( 'Set NECO_WP_PATH to a disposable WordPress installation.' );
}
$dropin = $site . '/wp-content/object-cache.php';
if ( ( $argv[1] ?? '' ) === 'remove' ) {
	if ( is_file( $dropin ) && str_contains( (string) file_get_contents( $dropin ), 'Neco_Test_Persistent_Cache' ) ) {
		unlink( $dropin );
	}
	exit;
}
if ( file_exists( $dropin ) ) {
	throw new RuntimeException( 'An object-cache drop-in already exists; leave it unchanged.' );
}
$dir = sys_get_temp_dir() . '/neco-test-cache-' . bin2hex( random_bytes( 8 ) );
mkdir( $dir, 0700 );
$core  = (string) file_get_contents( $site . '/wp-includes/cache.php' );
$core  = str_replace( 'new WP_Object_Cache()', 'new Neco_Test_Persistent_Cache()', $core );
$core  = str_replace( '// Default cache doesn\'t persist so nothing to do here.', 'global $wp_object_cache; $wp_object_cache->add_non_persistent_groups( $groups );', $core );
$class = (string) file_get_contents( __DIR__ . '/persistent-cache.php' );
file_put_contents( $dropin, $core . "\ndefine('NECO_TEST_CACHE_DIR'," . var_export( $dir, true ) . ");\n" . substr( $class, 5 ) );
echo "Disposable persistent cache installed.\n";
