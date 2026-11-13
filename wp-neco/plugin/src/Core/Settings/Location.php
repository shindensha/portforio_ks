<?php
/**
 * Parses storage locations used in setting definitions.
 *
 * Supported location examples:
 *
 *   option:neco_site.header.height
 *   globalStyles:settings.custom.header.height
 *   postMeta:_neco_page.display.header
 *   blockAttr:core/group#necoHeader.height
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Parses storage locations used in setting definitions.
 */
final class Location {

	/**
	 * Kind.
	 *
	 * @var string
	 */
	public string $kind;

	/**
	 * Option name, meta key or block name. Empty for globalStyles.
	 *
	 * @var string
	 */
	public string $target;

	/**
	 * Path.
	 *
	 * @var string[] Path inside the stored array.
	 */
	public array $path;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param string   $kind Kind.
	 * @param string   $target Target element or scope.
	 * @param string[] $path Path to the requested value.
	 */
	private function __construct( string $kind, string $target, array $path ) {
		$this->kind   = $kind;
		$this->target = $target;
		$this->path   = $path;
	}

	/**
	 * Parse a setting location identifier.
	 *
	 * @param string $location Location.
	 */
	public static function parse( string $location ): ?Location {
		if ( ! preg_match( '/^(option|globalStyles|postMeta|blockAttr):(.+)$/', $location, $m ) ) {
			return null;
		}
		$kind = $m[1];
		$rest = $m[2];

		if ( 'blockAttr' === $kind ) {
			if ( ! preg_match( '/^([a-z0-9-]+\/[a-z0-9-]+|\*)#([A-Za-z0-9_.-]+)$/', $rest, $b ) ) {
				return null;
			}
			return new self( $kind, $b[1], explode( '.', $b[2] ) );
		}
		// Theme JSON element hover/focus styles are explicit paths, not arbitrary selectors.
		if ( 'globalStyles' === $kind && preg_match( '/^styles\.elements\.[A-Za-z0-9_-]+\.:(?:hover|focus)(?:\.[A-Za-z0-9_-]+)+$/', $rest ) ) {
			return new self( $kind, '', explode( '.', $rest ) );
		}
		if ( ! preg_match( '/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/', $rest ) ) {
			return null;
		}
		$segments = explode( '.', $rest );
		if ( 'globalStyles' === $kind ) {
			return in_array( $segments[0], array( 'settings', 'styles' ), true ) ? new self( $kind, '', $segments ) : null;
		}
		$target = array_shift( $segments );
		if ( 'option' === $kind && 0 !== strpos( $target, 'neco_' ) ) {
			return null; // WP-NECO only writes its own options.
		}
		if ( 'postMeta' === $kind && 0 !== strpos( $target, '_neco_' ) ) {
			return null;
		}
		return new self( $kind, $target, $segments );
	}

	/**
	 * Read a value at a nested array path.
	 *
	 * @param mixed    $data Data to process.
	 * @param string[] $path Path to the requested value.
	 * @return mixed|null
	 */
	public static function dig( $data, array $path ) {
		foreach ( $path as $segment ) {
			if ( ! is_array( $data ) || ! array_key_exists( $segment, $data ) ) {
				return null;
			}
			$data = $data[ $segment ];
		}
		return $data;
	}

	/**
	 * Set or remove a value at a nested array path.
	 *
	 * @param array<string,mixed> $data Data to process.
	 * @param string[]            $path Path to the requested value.
	 * @param mixed               $value Null removes the key.
	 * @return array<string,mixed>
	 */
	public static function put( array $data, array $path, $value ): array {
		if ( ! $path ) {
			return $data;
		}
		$key = array_shift( $path );
		if ( ! $path ) {
			if ( null === $value ) {
				unset( $data[ $key ] );
			} else {
				$data[ $key ] = $value;
			}
			return $data;
		}
		$child = isset( $data[ $key ] ) && is_array( $data[ $key ] ) ? $data[ $key ] : array();
		$child = self::put( $child, $path, $value );
		if ( array() === $child && null === $value ) {
			unset( $data[ $key ] );
		} else {
			$data[ $key ] = $child;
		}
		return $data;
	}
}
