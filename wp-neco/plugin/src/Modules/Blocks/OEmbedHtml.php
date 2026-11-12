<?php
/**
 * Stored oEmbed markup for WP-NECO 埋め込み (F02, design §7.3.4).
 *
 * The editor fetches oEmbed data once, from the provider's official endpoint that WordPress
 * knows (no discovery), and stores only allowed display markup in the block. Public pages
 * render that stored markup; they never contact the provider from the server.
 *
 * The stored markup is untrusted (any author can edit block attributes), so it is cleaned
 * again on every render with the same rules:
 * - no scripts, styles, event handlers or forms;
 * - iframes only over HTTPS, and only from the site of the pasted URL or of its provider's
 *   oEmbed endpoint;
 * - images only over HTTPS.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Stored oEmbed markup for WP-NECO 埋め込み (F02, design §7.3.4).
 */
final class OEmbedHtml {

	public const MAX_LENGTH = 20000;

	/**
	 * OEmbed endpoint of the provider WordPress knows for a URL. Pattern match only, no request.
	 *
	 * @param string $url URL to process.
	 */
	public static function endpoint( string $url ): string {
		if ( ! function_exists( '_wp_oembed_get_object' ) ) {
			return '';
		}
		$provider = _wp_oembed_get_object()->get_provider( $url, array( 'discover' => false ) );
		return is_string( $provider ) ? $provider : '';
	}

	/**
	 * Hosts allowed as iframe sources for a URL: its own site and its provider's endpoint site.
	 *
	 * @param string $url URL to process.
	 * @return string[] Registrable domains ("example.com").
	 */
	public static function allowed_sites( string $url ): array {
		$sites = array();
		foreach ( array( $url, self::endpoint( $url ) ) as $candidate ) {
			$host = strtolower( (string) wp_parse_url( $candidate, PHP_URL_HOST ) );
			if ( '' !== $host ) {
				$sites[] = self::site( $host );
			}
		}
		return array_values( array_unique( $sites ) );
	}

	/**
	 * Registrable part of a host name (last two labels; three for common second-level
	 * country domains such as co.jp).
	 *
	 * @param string $host Destination host.
	 */
	public static function site( string $host ): string {
		$labels = explode( '.', strtolower( trim( $host, '.' ) ) );
		$count  = count( $labels );
		if ( $count <= 2 ) {
			return implode( '.', $labels );
		}
		$take = in_array( $labels[ $count - 2 ], array( 'co', 'com', 'ne', 'or', 'ac', 'go', 'gr', 'ed', 'org', 'net' ), true ) && 2 === strlen( $labels[ $count - 1 ] ) ? 3 : 2;
		return implode( '.', array_slice( $labels, -$take ) );
	}

	/**
	 * Clean oEmbed markup for storage and output. Returns "" when nothing displayable is left.
	 *
	 * @param string $html Rendered HTML.
	 * @param string $url URL to process.
	 */
	public static function sanitize( string $html, string $url ): string {
		if ( '' === trim( $html ) || strlen( $html ) > self::MAX_LENGTH ) {
			return '';
		}
		// Scripts and styles are dropped with their content (kses would keep the text).
		$html = (string) preg_replace( '~<(script|style|noscript|template)\b[^>]*>.*?</\1\s*>~is', '', $html );

		$allowed = array(
			'iframe'     => array(
				'src'             => true,
				'title'           => true,
				'width'           => true,
				'height'          => true,
				'allow'           => true,
				'allowfullscreen' => true,
				'frameborder'     => true,
				'loading'         => true,
				'referrerpolicy'  => true,
				'scrolling'       => true,
			),
			'blockquote' => array(
				'class' => true,
				'cite'  => true,
				'lang'  => true,
				'dir'   => true,
			),
			'a'          => array(
				'href'  => true,
				'class' => true,
				'title' => true,
			),
			'img'        => array(
				'src'    => true,
				'alt'    => true,
				'width'  => true,
				'height' => true,
			),
			'p'          => array(
				'class' => true,
				'lang'  => true,
				'dir'   => true,
			),
			'div'        => array( 'class' => true ),
			'span'       => array( 'class' => true ),
			'br'         => array(),
			'strong'     => array(),
			'em'         => array(),
			'b'          => array(),
			'i'          => array(),
			'figure'     => array( 'class' => true ),
			'figcaption' => array(),
			'cite'       => array(),
		);
		$html    = wp_kses( $html, $allowed, array( 'http', 'https' ) );

		$sites     = self::allowed_sites( $url );
		$processor = new \WP_HTML_Tag_Processor( $html );
		while ( $processor->next_tag() ) {
			$tag = $processor->get_tag();
			if ( 'IFRAME' === $tag ) {
				$src  = (string) $processor->get_attribute( 'src' );
				$host = strtolower( (string) wp_parse_url( $src, PHP_URL_HOST ) );
				if ( 0 !== strpos( $src, 'https://' ) || '' === $host || ! in_array( self::site( $host ), $sites, true ) ) {
					$processor->set_attribute( 'data-neco-drop', '1' );
				} else {
					$processor->set_attribute( 'loading', 'lazy' );
					$processor->set_attribute( 'referrerpolicy', 'strict-origin-when-cross-origin' );
				}
			} elseif ( 'IMG' === $tag ) {
				$src = (string) $processor->get_attribute( 'src' );
				if ( 0 !== strpos( $src, 'https://' ) ) {
					$processor->set_attribute( 'data-neco-drop', '1' );
				} else {
					$processor->set_attribute( 'loading', 'lazy' );
					$processor->set_attribute( 'referrerpolicy', 'no-referrer' );
				}
			} elseif ( 'A' === $tag ) {
				$processor->set_attribute( 'target', '_blank' );
				$processor->set_attribute( 'rel', 'noopener nofollow' );
			}
		}
		$html = $processor->get_updated_html();
		// Remove disallowed iframes (with their fallback content) and images.
		$html = (string) preg_replace( '~<iframe\b[^>]*data-neco-drop="1"[^>]*>.*?</iframe\s*>~is', '', $html );
		$html = (string) preg_replace( '~<(?:iframe|img)\b[^>]*data-neco-drop="1"[^>]*/?>~is', '', $html );
		$html = trim( $html );

		return '' === trim( wp_strip_all_tags( $html ) ) && false === stripos( $html, '<iframe' ) && false === stripos( $html, '<img' ) ? '' : $html;
	}

	/**
	 * Markup from an oEmbed response object (WP_oEmbed::get_data()).
	 *
	 * @param object $data Data to process.
	 * @param string $url URL to process.
	 */
	public static function from_data( $data, string $url ): string {
		if ( ! is_object( $data ) || empty( $data->type ) ) {
			return '';
		}
		if ( 'photo' === $data->type && ! empty( $data->url ) && is_string( $data->url ) ) {
			$html = sprintf(
				'<a href="%1$s"><img src="%2$s" alt="%3$s"%4$s></a>',
				esc_url( $url ),
				esc_url( $data->url ),
				esc_attr( isset( $data->title ) ? (string) $data->title : '' ),
				( ! empty( $data->width ) && ! empty( $data->height ) ) ? sprintf( ' width="%d" height="%d"', (int) $data->width, (int) $data->height ) : ''
			);
			return self::sanitize( $html, $url );
		}
		if ( in_array( $data->type, array( 'video', 'rich' ), true ) && ! empty( $data->html ) && is_string( $data->html ) ) {
			return self::sanitize( $data->html, $url );
		}
		return '';
	}

	/**
	 * Closest supported aspect ratio for a video's width and height.
	 *
	 * @param int $width Width.
	 * @param int $height Height.
	 */
	public static function ratio( int $width, int $height ): string {
		if ( $width <= 0 || $height <= 0 ) {
			return '16/9';
		}
		$value   = $width / $height;
		$best    = '16/9';
		$closest = PHP_FLOAT_MAX;
		foreach ( array(
			'16/9' => 16 / 9,
			'4/3'  => 4 / 3,
			'1/1'  => 1.0,
			'9/16' => 9 / 16,
			'21/9' => 21 / 9,
		) as $label => $ratio ) {
			if ( abs( $ratio - $value ) < $closest ) {
				$closest = abs( $ratio - $value );
				$best    = $label;
			}
		}
		return $best;
	}
}
