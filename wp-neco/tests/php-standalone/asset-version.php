<?php
/**
 * Stand-alone checks (plain PHP, no WordPress): versions of WP-NECO's own files follow their
 * contents, so an update reaches browsers and server caches.
 * Run: php tests/php-standalone/asset-version.php
 */

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	define( 'NECO_VERSION', '0.1.0' );
	$dir = sys_get_temp_dir() . '/neco-asset-' . getmypid() . '/';
	@mkdir( $dir . 'modules/motion/assets', 0777, true );
	define( 'NECO_DIR', $dir );
	define( 'NECO_URL', 'https://example.test/wp-content/plugins/wp-neco-core/' );
	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}
	function add_filter( ...$args ) {}
	require __DIR__ . '/../../plugin/src/Core/Assets/AssetVersion.php';
	$v    = WPNeco\Core\Assets\AssetVersion::class;
	$file = $dir . 'modules/motion/assets/special.css';
	file_put_contents( $file, '.a{}' );
	touch( $file, time() - 100 );
	$src = NECO_URL . 'modules/motion/assets/special.css?ver=0.1.0';
	$a   = $v::src( $src );
	check( 'a file with the plugin version gets a stamp', (bool) preg_match( '#special\.css\?ver=0\.1\.0-[0-9a-f]{8}$#', $a ), $a );
	// A changed file (an update) gets another version.
	$reflect = new ReflectionProperty( $v, 'stamps' );
	$reflect->setValue( null, array() );
	file_put_contents( $file, '.a{} .b{}' );
	touch( $file, time() );
	$b = $v::src( $src );
	check( 'after the file changes, the version changes', $a !== $b && str_contains( $b, 'ver=0.1.0-' ), $a . ' / ' . $b );
	check( 'http and https of the same site are both handled', str_contains( $v::src( 'http://example.test/wp-content/plugins/wp-neco-core/modules/motion/assets/special.css?ver=0.1.0' ), 'ver=0.1.0-' ) );
	check( 'a content version from the build is left alone', NECO_URL . 'build/motion-runtime.js?ver=abc123' === $v::src( NECO_URL . 'build/motion-runtime.js?ver=abc123' ) );
	check( 'files of other plugins are left alone', 'https://example.test/wp-content/plugins/other/a.css?ver=0.1.0' === $v::src( 'https://example.test/wp-content/plugins/other/a.css?ver=0.1.0' ) );
	check( 'a missing file is left alone', NECO_URL . 'nope.css?ver=0.1.0' === $v::src( NECO_URL . 'nope.css?ver=0.1.0' ) );
	check( 'no version: a stamp is added', (bool) preg_match( '#special\.css\?ver=0\.1\.0-[0-9a-f]{8}$#', $v::src( NECO_URL . 'modules/motion/assets/special.css' ) ) );
	check( 'other query values are kept', str_contains( $v::src( $src . '&x=1' ), 'x=1' ) );
	check( 'paths leaving the plugin are not read', NECO_URL . '../../wp-config.php?ver=0.1.0' === $v::src( NECO_URL . '../../wp-config.php?ver=0.1.0' ) );
	@unlink( $file );
	echo $failures ? "\n$failures FAILED\n" : "\nall asset version checks passed\n";
	exit( $failures ? 1 : 0 );
}
