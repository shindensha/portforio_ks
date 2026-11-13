<?php
/**
 * Runs each WP-CLI check script (tests/php/*.php) against the test site and fails when the
 * script reports a failure. Keeps one source of truth for the server-side checks.
 *
 * @package WPNeco
 */

use PHPUnit\Framework\TestCase;

final class ChecksTest extends TestCase {

	/** @return array<string,array{0:string}> */
	public static function scripts(): array {
		$out = array();
		foreach ( array( 'run', 'motion', 'layout', 'blocks', 'fonts', 'm2', 'assist', 'm2-remaining', 'm3', 's2', 's3-s4' ) as $name ) {
			$out[ $name ] = array( 'tests/php/' . $name . '.php' );
		}
		return $out;
	}

	/**
	 * @dataProvider scripts
	 */
	public function test_check_script_passes( string $script ): void {
		$root    = dirname( __DIR__, 2 );
		$command = sprintf(
			'%s %s --path=%s eval-file %s 2>&1',
			escapeshellarg( (string) ( getenv( 'NECO_PHP' ) ?: PHP_BINARY ) ),
			escapeshellarg( (string) ( getenv( 'NECO_WPCLI' ) ?: 'wp-cli.phar' ) ),
			escapeshellarg( (string) getenv( 'NECO_WP_PATH' ) ),
			escapeshellarg( $root . '/' . $script )
		);
		exec( $command, $output, $status ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.system_calls_exec -- test runner.
		$text = implode( "\n", $output );
		$this->assertSame( 0, $status, $text );
		$this->assertMatchesRegularExpression( '/: \d+ passed, 0 failed/', $text );
	}
}
