<?php
/**
 * Typed validation for setting values and block attributes.
 *
 * Every value that ends up in CSS, HTML attributes or stored settings passes through here,
 * both when it is saved and again right before it is rendered (design §11.1).
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Security;

defined( 'ABSPATH' ) || exit;

/**
 * Typed validation for setting values and block attributes.
 */
final class Sanitizer {

	public const DEVICES = array( 'base', 'tablet', 'mobile' );

	private const LENGTH_UNITS = array( 'px', 'rem', 'em', '%', 'vh', 'vw', 'svh', 'dvh', 'lvh', 'vmin', 'vmax', 'ch', 'fr' );

	/**
	 * Sanitize a value for the given type. Returns null when the value is not acceptable.
	 *
	 * @param string              $type One of the registry types.
	 * @param mixed               $value Raw value.
	 * @param array<string,mixed> $spec Constraints (min, max, units, options, ...).
	 * @return mixed|null
	 */
	public static function sanitize( string $type, $value, array $spec = array() ) {
		switch ( $type ) {
			case 'boolean':
				return self::boolean( $value );
			case 'number':
				return self::number( $value, $spec );
			case 'integer':
				$spec['integer'] = true;
				return self::number( $value, $spec );
			case 'ms':
				$spec += array(
					'min'     => 0,
					'max'     => 60000,
					'integer' => true,
				);
				return self::number( $value, $spec );
			case 'length':
				return self::length( $value, $spec );
			case 'color':
				return self::color( $value );
			case 'gradient':
				return self::gradient( $value );
			case 'background':
				$color = self::color( $value );
				return null !== $color ? $color : self::gradient( $value );
			case 'url':
				return self::url( $value );
			case 'enum':
				return self::enum( $value, isset( $spec['options'] ) && is_array( $spec['options'] ) ? $spec['options'] : array() );
			case 'slug':
				return self::slug( $value );
			case 'id':
				return self::id( $value );
			case 'easing':
				return self::easing( $value );
			case 'font':
				return self::font_family( $value );
			case 'shadow':
				return self::shadow( $value );
			case 'text':
				return self::text( $value, $spec );
			case 'css':
				return self::css_value( $value );
			default:
				return null;
		}
	}

	/**
	 * Sanitize a value that may carry per-device overrides: either a scalar or
	 * array( 'base' => v, 'tablet' => v, 'mobile' => v ).
	 *
	 * @param string              $type Value type.
	 * @param mixed               $value Value to process.
	 * @param array<string,mixed> $spec Validation constraints.
	 * @return mixed|null
	 */
	public static function sanitize_responsive( string $type, $value, array $spec = array() ) {
		if ( ! is_array( $value ) ) {
			return self::sanitize( $type, $value, $spec );
		}
		$out = array();
		foreach ( self::DEVICES as $device ) {
			if ( array_key_exists( $device, $value ) ) {
				$clean = self::sanitize( $type, $value[ $device ], $spec );
				if ( null !== $clean ) {
					$out[ $device ] = $clean;
				}
			}
		}
		return $out ? $out : null;
	}

	/**
	 * Validate and normalize a boolean value.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function boolean( $value ): ?bool {
		if ( is_bool( $value ) ) {
			return $value;
		}
		if ( is_int( $value ) || is_string( $value ) ) {
			$result = filter_var( $value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE );
			return $result;
		}
		return null;
	}

	/**
	 * Validate and clamp a numeric setting value.
	 *
	 * @param mixed               $value Value to process.
	 * @param array<string,mixed> $spec Validation constraints.
	 * @return int|float|null
	 */
	public static function number( $value, array $spec = array() ) {
		if ( is_bool( $value ) || ! is_numeric( $value ) ) {
			return null;
		}
		$number = (float) $value;
		if ( ! is_finite( $number ) ) {
			return null;
		}
		if ( isset( $spec['min'] ) && is_numeric( $spec['min'] ) ) {
			$number = max( (float) $spec['min'], $number );
		}
		if ( isset( $spec['max'] ) && is_numeric( $spec['max'] ) ) {
			$number = min( (float) $spec['max'], $number );
		}
		return ! empty( $spec['integer'] ) ? (int) round( $number ) : $number;
	}

	/**
	 * A CSS length: number + unit, 0, a design-token reference, or a restricted calc()/clamp()/min()/max().
	 *
	 * @param mixed               $value Value to process.
	 * @param array<string,mixed> $spec units: string[], min/max: applied to plain numbers only.
	 */
	public static function length( $value, array $spec = array() ): ?string {
		if ( is_int( $value ) || is_float( $value ) ) {
			$value = $value . 'px';
		}
		if ( ! is_string( $value ) ) {
			return null;
		}
		$value = trim( $value );
		if ( '' === $value || strlen( $value ) > 200 ) {
			return null;
		}
		if ( '0' === $value ) {
			return '0';
		}
		$token = self::token_reference( $value );
		if ( null !== $token ) {
			return $token;
		}
		$units = isset( $spec['units'] ) && is_array( $spec['units'] ) ? array_intersect( self::LENGTH_UNITS, $spec['units'] ) : self::LENGTH_UNITS;
		if ( preg_match( '/^(-?\d+(?:\.\d+)?)([a-z%]*)$/i', $value, $m ) ) {
			$unit = '' === $m[2] ? 'px' : strtolower( $m[2] );
			if ( ! in_array( $unit, $units, true ) ) {
				return null;
			}
			$number = self::number( $m[1], self::unit_limits( $unit, $units, $spec ) );
			return null === $number ? null : rtrim( rtrim( number_format( (float) $number, 4, '.', '' ), '0' ), '.' ) . $unit;
		}
		// Math functions built from numbers, units, operators and var() references only.
		if ( preg_match( '/^(calc|clamp|min|max)\(/i', $value ) && self::is_safe_css_function( $value ) ) {
			return $value;
		}
		return null;
	}

	/**
	 * The min/max that apply to a length in the given unit.
	 *
	 * A field's min/max are written for its first unit (usually px). Another unit
	 * uses its own range from "unitRanges" when given; otherwise viewport and
	 * percent units are kept within 0-100 and rem/em are converted from px, so
	 * "85vw" is not clamped by a px minimum such as 200.
	 *
	 * @param string              $unit  Unit of the value.
	 * @param string[]            $units Allowed units.
	 * @param array<string,mixed> $spec  Field constraints.
	 * @return array<string,mixed>
	 */
	private static function unit_limits( string $unit, array $units, array $spec ): array {
		$ranges = isset( $spec['unitRanges'] ) && is_array( $spec['unitRanges'] ) ? $spec['unitRanges'] : array();
		if ( isset( $ranges[ $unit ] ) && is_array( $ranges[ $unit ] ) && 2 === count( $ranges[ $unit ] ) ) {
			$range = array_values( $ranges[ $unit ] );
			return array_merge(
				$spec,
				array(
					'min' => $range[0],
					'max' => $range[1],
				)
			);
		}
		$base = isset( $spec['units'] ) && is_array( $spec['units'] ) && $spec['units'] ? (string) reset( $spec['units'] ) : 'px';
		if ( $unit === $base ) {
			return $spec;
		}
		unset( $spec['min'], $spec['max'] );
		if ( in_array( $unit, array( 'vw', 'vh', 'svh', 'dvh', 'lvh', 'vmin', 'vmax', '%' ), true ) ) {
			return array_merge(
				$spec,
				array(
					'min' => 0,
					'max' => 100,
				)
			);
		}
		return $spec;
	}

	/**
	 * Validate a CSS color or permitted design token.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function color( $value ): ?string {
		if ( ! is_string( $value ) ) {
			return null;
		}
		$value = trim( $value );
		if ( '' === $value || strlen( $value ) > 120 ) {
			return null;
		}
		$token = self::token_reference( $value );
		if ( null !== $token ) {
			return $token;
		}
		if ( preg_match( '/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i', $value ) ) {
			return strtolower( $value );
		}
		if ( preg_match( '/^(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\(\s*[0-9a-z.%,\s\/+-]+\)$/i', $value ) && ! preg_match( '/url|expression|var|calc/i', $value ) ) {
			return $value;
		}
		if ( in_array( strtolower( $value ), array( 'transparent', 'currentcolor', 'inherit' ), true ) ) {
			return 'currentcolor' === strtolower( $value ) ? 'currentColor' : strtolower( $value );
		}
		return null;
	}

	/**
	 * Validate a CSS gradient or permitted design token.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function gradient( $value ): ?string {
		if ( ! is_string( $value ) ) {
			return null;
		}
		$value = trim( $value );
		if ( '' === $value || strlen( $value ) > 800 ) {
			return null;
		}
		$token = self::token_reference( $value );
		if ( null !== $token ) {
			return $token;
		}
		if ( preg_match( '/url|expression|image-set|attr|@|\\\\|;|\{|\}|</i', $value ) ) {
			return null;
		}
		if ( preg_match( '/^(?:repeating-)?(?:linear|radial|conic)-gradient\([a-z0-9#%.,\s()\/+-]+\)$/i', $value ) && self::balanced( $value ) ) {
			return $value;
		}
		return null;
	}

	/**
	 * Validate an HTTP or HTTPS URL.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function url( $value ): ?string {
		if ( ! is_string( $value ) ) {
			return null;
		}
		$value = trim( $value );
		if ( '' === $value ) {
			return '';
		}
		$clean = esc_url_raw( $value, array( 'http', 'https' ) );
		return '' === $clean ? null : $clean;
	}

	/**
	 * Return an allowed enumeration value.
	 *
	 * @param mixed   $value Value to process.
	 * @param mixed[] $options Allowed values. A list, or a map whose keys are the allowed values.
	 */
	public static function enum( $value, array $options ): ?string {
		if ( ! is_string( $value ) && ! is_int( $value ) ) {
			return null;
		}
		$allowed = array_is_list( $options ) ? $options : array_keys( $options );
		$allowed = array_map( 'strval', $allowed );
		$value   = (string) $value;
		return in_array( $value, $allowed, true ) ? $value : null;
	}

	/**
	 * Validate a lowercase setting or module slug.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function slug( $value ): ?string {
		return ( is_string( $value ) && preg_match( '/^[a-z0-9][a-z0-9._-]{0,63}$/', $value ) ) ? $value : null;
	}

	/**
	 * Identifier such as a necoId.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function id( $value ): ?string {
		return ( is_string( $value ) && preg_match( '/^[A-Za-z0-9_-]{1,40}$/', $value ) ) ? $value : null;
	}

	/**
	 * Validate a motion easing value.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function easing( $value ): ?string {
		if ( ! is_string( $value ) ) {
			return null;
		}
		$value = trim( $value );
		$token = self::token_reference( $value );
		if ( null !== $token ) {
			return $token;
		}
		if ( in_array( $value, array( 'linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end' ), true ) ) {
			return $value;
		}
		if ( preg_match( '/^cubic-bezier\(\s*-?\d*\.?\d+\s*(?:,\s*-?\d*\.?\d+\s*){3}\)$/', $value ) ) {
			return $value;
		}
		if ( preg_match( '/^steps\(\s*\d{1,3}\s*(?:,\s*(?:start|end|jump-start|jump-end|jump-none|jump-both))?\s*\)$/', $value ) ) {
			return $value;
		}
		return null;
	}

	/**
	 * Font-family list made of quoted or bare names.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function font_family( $value ): ?string {
		if ( ! is_string( $value ) ) {
			return null;
		}
		$value = trim( $value );
		if ( '' === $value || strlen( $value ) > 400 ) {
			return null;
		}
		$token = self::token_reference( $value );
		if ( null !== $token ) {
			return $token;
		}
		if ( preg_match( '/^[\p{L}\p{N} ,\'"_.-]+$/u', $value ) && 0 === substr_count( $value, '"' ) % 2 && 0 === substr_count( $value, "'" ) % 2 ) {
			return $value;
		}
		return null;
	}

	/**
	 * Box-shadow / text-shadow.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function shadow( $value ): ?string {
		if ( ! is_string( $value ) ) {
			return null;
		}
		$value = trim( $value );
		if ( '' === $value || strlen( $value ) > 400 ) {
			return null;
		}
		$token = self::token_reference( $value );
		if ( null !== $token ) {
			return $token;
		}
		if ( 'none' === $value ) {
			return $value;
		}
		if ( preg_match( '/url|expression|var\(|@|\\\\|;|\{|\}|</i', $value ) ) {
			return null;
		}
		return ( preg_match( '/^[a-z0-9#%.,\s()\/+-]+$/i', $value ) && self::balanced( $value ) ) ? $value : null;
	}

	/**
	 * Sanitize plain text and enforce its length limit.
	 *
	 * @param mixed               $value Value to process.
	 * @param array<string,mixed> $spec maxLength.
	 */
	public static function text( $value, array $spec = array() ): ?string {
		if ( ! is_scalar( $value ) ) {
			return null;
		}
		$text = sanitize_text_field( (string) $value );
		$max  = isset( $spec['maxLength'] ) ? (int) $spec['maxLength'] : 500;
		return mb_substr( $text, 0, max( 1, $max ) );
	}

	/**
	 * A single CSS declaration value written by NECO features (not user-authored CSS).
	 *
	 * @param mixed $value Value to process.
	 */
	public static function css_value( $value ): ?string {
		if ( ! is_string( $value ) && ! is_int( $value ) && ! is_float( $value ) ) {
			return null;
		}
		$value = trim( (string) $value );
		if ( '' === $value || strlen( $value ) > 600 ) {
			return null;
		}
		if ( preg_match( '/[;{}<>\\\\@]|\/\*|\*\/|!\s*important|expression\s*\(|javascript:|url\s*\(|image-set\s*\(|attr\s*\(/i', $value ) ) {
			return null;
		}
		return self::balanced( $value ) ? $value : null;
	}

	/**
	 * A CSS property name.
	 *
	 * @param mixed $value Value to process.
	 */
	public static function css_property( $value ): ?string {
		return ( is_string( $value ) && preg_match( '/^(?:--[a-z0-9-]{1,60}|[a-z][a-z-]{1,40})$/', $value ) ) ? $value : null;
	}

	/**
	 * Accepts WordPress preset references ("var:preset|color|accent-1"), CSS variables of WordPress
	 * and WP-NECO ("var(--wp--preset--color--accent-1)", "var(--neco-x)") and returns the CSS form.
	 *
	 * @param string $value Value to process.
	 */
	public static function token_reference( string $value ): ?string {
		if ( preg_match( '/^var:(preset|custom)\|([a-z0-9-]+(?:\|[a-z0-9-]+){0,5})$/', $value, $m ) ) {
			$parts = array_map( '_wp_to_kebab_case', explode( '|', $m[2] ) );
			return 'var(--wp--' . $m[1] . '--' . implode( '--', $parts ) . ')';
		}
		// Older versions stored preset references without normalizing their slug.
		if ( preg_match( '/^var\(\s*--wp--preset--([a-z0-9-]+?)--([a-z0-9-]+)\s*\)$/', $value, $m ) ) {
			return 'var(--wp--preset--' . $m[1] . '--' . _wp_to_kebab_case( $m[2] ) . ')';
		}
		if ( preg_match( '/^var\(\s*(--(?:wp--(?:preset|custom|style)--|neco-)[a-z0-9-]{1,100})\s*\)$/', $value, $m ) ) {
			return 'var(' . $m[1] . ')';
		}
		return null;
	}

	/**
	 * Check whether a CSS function uses permitted syntax.
	 *
	 * @param string $value Value to process.
	 */
	private static function is_safe_css_function( string $value ): bool {
		if ( ! self::balanced( $value ) ) {
			return false;
		}
		$stripped = preg_replace( '/var\(\s*--(?:wp--(?:preset|custom|style)--|neco-)[a-z0-9-]{1,100}\s*\)/', '1px', $value );
		return is_string( $stripped ) && (bool) preg_match( '/^(?:(?:calc|clamp|min|max)\(|[0-9.]+(?:px|rem|em|%|vh|vw|svh|dvh|lvh|vmin|vmax|ch)?|[-+*\/(),\s])+$/i', $stripped );
	}

	/**
	 * Check whether CSS parentheses and quotes are balanced.
	 *
	 * @param string $value Value to process.
	 */
	private static function balanced( string $value ): bool {
		$depth = 0;
		$len   = strlen( $value );
		for ( $i = 0; $i < $len; $i++ ) {
			if ( '(' === $value[ $i ] ) {
				++$depth;
			} elseif ( ')' === $value[ $i ] ) {
				--$depth;
				if ( $depth < 0 ) {
					return false;
				}
			}
		}
		return 0 === $depth;
	}
}
