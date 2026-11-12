<?php
/**
 * Structural comparisons for content-only editing and translation.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Security;

defined( 'ABSPATH' ) || exit;

/**
 * Preserves layout while allowing explicitly declared content paths to change.
 */
final class ContentStructure {

	/**
	 * Remove editable leaves without dropping their surrounding arrays or settings.
	 *
	 * @param array    $attributes Block attributes.
	 * @param string[] $paths Editable paths, including array wildcards.
	 * @return array
	 */
	public static function attributes( array $attributes, array $paths ): array {
		foreach ( $paths as $path ) {
			$steps = explode( '.', str_replace( '[*]', '.*', $path ) );
			self::remove_path( $attributes, $steps );
		}
		return $attributes;
	}

	/**
	 * Remove one content path in place.
	 *
	 * @param array    $value Current array.
	 * @param string[] $steps Remaining path.
	 */
	private static function remove_path( array &$value, array $steps ): void {
		$step = array_shift( $steps );
		$keys = '*' === $step ? array_keys( $value ) : array( $step );
		foreach ( $keys as $key ) {
			if ( ! $steps ) {
				unset( $value[ $key ] );
			} elseif ( isset( $value[ $key ] ) && is_array( $value[ $key ] ) ) {
				self::remove_path( $value[ $key ], $steps );
			}
		}
	}

	/**
	 * HTML structure and non-content attributes, independent of attribute order.
	 *
	 * @param string $html Saved markup.
	 * @param bool   $client Whether links, media and plain inline formatting may change.
	 */
	public static function html( string $html, bool $client = false ): string {
		$processor = new \WP_HTML_Tag_Processor( $html );
		$parts     = array();
		$inline    = array( 'strong', 'em', 'b', 'i', 'a', 'br', 'mark', 's', 'sub', 'sup', 'code', 'span' );
		$content   = $client ? array( 'src', 'srcset', 'href', 'alt', 'title', 'download' ) : array( 'alt', 'title' );
		while ( $processor->next_tag( array( 'tag_closers' => 'visit' ) ) ) {
			$tag  = strtolower( (string) $processor->get_tag() );
			$keep = array();
			foreach ( $processor->get_attribute_names_with_prefix( '' ) ?? array() as $attribute ) {
				if ( in_array( $attribute, $content, true ) ) {
					continue;
				}
				$value = $processor->get_attribute( $attribute );
				if ( $client && 'img' === $tag && 'class' === $attribute && is_string( $value ) ) {
					$value = preg_replace( '/\bwp-image-\d+\b/', 'wp-image-#', $value );
				}
				$keep[ $attribute ] = $value;
			}
			ksort( $keep );
			if ( $client && in_array( $tag, $inline, true ) && ! $keep ) {
				continue;
			}
			// A protected opening inline tag is sufficient to retain its attributes.
			if ( $client && in_array( $tag, $inline, true ) && $processor->is_tag_closer() ) {
				continue;
			}
			$parts[] = ( $processor->is_tag_closer() ? '/' : '' ) . $tag . wp_json_encode( $keep );
		}
		return implode( '|', $parts );
	}
}
