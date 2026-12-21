<?php
/**
 * Versions of WP-NECO's own CSS / JS files follow their contents. Files enqueued with the plugin
 * version (core.css, special.css, box-media.css, the header runtime …) kept "?ver=0.1.0" across
 * updates, so browsers and server caches went on using the old files after an update. The
 * version becomes "<plugin version>-<file stamp>" (modified time and size), which changes with
 * every changed file.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Assets;

defined( 'ABSPATH' ) || exit;

/**
 * Rewrites the "ver" of WP-NECO's files.
 */
final class AssetVersion {

	/**
	 * Stamps per file in this request.
	 *
	 * @var array<string,string>
	 */
	private static array $stamps = array();

	/** Hook in. */
	public static function hooks(): void {
		add_filter( 'style_loader_src', array( self::class, 'src' ), 20 );
		add_filter( 'script_loader_src', array( self::class, 'src' ), 20 );
		add_filter( 'script_module_loader_src', array( self::class, 'src' ), 20 );
	}

	/**
	 * Source URL with a version that follows the file.
	 *
	 * @param mixed $src Source URL.
	 * @return mixed
	 */
	public static function src( $src ) {
		if ( ! is_string( $src ) || '' === $src || ! defined( 'NECO_URL' ) || ! defined( 'NECO_DIR' ) ) {
			return $src;
		}
		$strip = static fn( string $url ): string => (string) preg_replace( '#^(https?:)?//#', '//', $url );
		$base  = $strip( (string) NECO_URL );
		$url   = $strip( $src );
		if ( ! str_starts_with( $url, $base ) ) {
			return $src;
		}
		$parts = explode( '?', $src, 2 );
		$query = array();
		if ( isset( $parts[1] ) ) {
			parse_str( $parts[1], $query );
		}
		$version = defined( 'NECO_VERSION' ) ? (string) NECO_VERSION : '';
		// Files that already carry a content version (build/*.asset.php hashes) are left alone.
		if ( isset( $query['ver'] ) && $version !== (string) $query['ver'] ) {
			return $src;
		}
		$relative = substr( explode( '?', $url, 2 )[0], strlen( $base ) );
		$stamp    = self::stamp( (string) NECO_DIR . ltrim( rawurldecode( $relative ), '/' ) );
		if ( '' === $stamp ) {
			return $src;
		}
		$query['ver'] = ( '' !== $version ? $version . '-' : '' ) . $stamp;
		return $parts[0] . '?' . http_build_query( $query, '', '&' );
	}

	/**
	 * Short stamp of a file (empty when it is not a readable file inside the plugin).
	 *
	 * @param string $file Path.
	 */
	public static function stamp( string $file ): string {
		if ( isset( self::$stamps[ $file ] ) ) {
			return self::$stamps[ $file ];
		}
		$stamp = '';
		clearstatcache( true, $file );
		if ( ! str_contains( $file, '..' ) && is_file( $file ) && is_readable( $file ) ) {
			$stamp = substr( md5( filemtime( $file ) . ':' . filesize( $file ) ), 0, 8 );
		}
		self::$stamps[ $file ] = $stamp;
		return $stamp;
	}
}
