<?php
/**
 * PSR-4 autoloader for the WPNeco namespace.
 *
 * @package WPNeco
 */

namespace WPNeco;

defined( 'ABSPATH' ) || exit;

/**
 * PSR-4 autoloader for the WPNeco namespace.
 */
final class Autoloader {

	/**
	 * Base dir.
	 *
	 * @var string
	 */
	private static string $base_dir = '';

	/**
	 * Register the PSR-4 autoload callback.
	 *
	 * @param string $base_dir Base dir.
	 */
	public static function register( string $base_dir ): void {
		self::$base_dir = rtrim( $base_dir, '/\\' ) . '/';
		spl_autoload_register( array( self::class, 'load' ) );
	}

	/**
	 * Load a class from the registered namespace.
	 *
	 * @param string $class_name Class name.
	 */
	public static function load( string $class_name ): void {
		$prefix = __NAMESPACE__ . '\\';
		if ( 0 !== strncmp( $class_name, $prefix, strlen( $prefix ) ) ) {
			return;
		}
		$relative = substr( $class_name, strlen( $prefix ) );
		if ( ! preg_match( '/^[A-Za-z0-9_\\\\]+$/', $relative ) ) {
			return;
		}
		$file = self::$base_dir . str_replace( '\\', '/', $relative ) . '.php';
		if ( is_readable( $file ) ) {
			require_once $file;
		}
	}
}
