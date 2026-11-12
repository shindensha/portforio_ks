<?php
/**
 * Checks for user-written CSS (page CSS and element CSS, design §7.1.8).
 *
 * The CSS is written by users with `neco_edit_custom_css` (administrators by default), but it
 * is still checked so that a mistake or pasted code cannot break out of the style element or
 * load resources from other sites:
 * - no `@import`, no `url()` to other hosts (the site's own host and hosts added in the
 *   settings are allowed), no `expression()`, `javascript:`, `behavior`, `-moz-binding`;
 * - no `</style` or `<!--`; braces, brackets and quotes must be balanced;
 * - at most 50 KB.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Code;

defined( 'ABSPATH' ) || exit;

/**
 * CSS validation and element-CSS scoping.
 */
final class CustomCss {

	public const MAX_BYTES = 51200;

	/**
	 * Problems found in a CSS text (empty when it can be saved).
	 *
	 * @param string   $css           CSS text.
	 * @param string[] $allowed_hosts Extra hosts allowed in url().
	 * @return string[] Messages.
	 */
	public static function problems( string $css, array $allowed_hosts = array() ): array {
		$problems = array();
		if ( strlen( $css ) > self::MAX_BYTES ) {
			$problems[] = __( 'CSS が長すぎます（50KB まで）。', 'wp-neco' );
		}
		if ( preg_match( '~</\s*style|<!--|-->~i', $css ) ) {
			$problems[] = __( '「</style」や HTML のコメントは使えません。', 'wp-neco' );
		}
		$plain = self::strip_comments_and_strings( $css );
		if ( preg_match( '/@import\b/i', $plain ) ) {
			$problems[] = __( '@import は使えません。', 'wp-neco' );
		}
		if ( preg_match( '/expression\s*\(|javascript\s*:|vbscript\s*:|\bbehavior\s*:|-moz-binding/i', $css ) ) {
			$problems[] = __( 'スクリプトを実行する書き方（expression、javascript: など）は使えません。', 'wp-neco' );
		}
		foreach ( self::urls( $css ) as $url ) {
			if ( ! self::url_allowed( $url, $allowed_hosts ) ) {
				/* translators: %s: URL found in the CSS */
				$problems[] = sprintf( __( '外部のファイルは読み込めません：%s（許可するドメインは設定で追加できます）', 'wp-neco' ), $url );
			}
		}
		$balance = self::balance_error( $css );
		if ( '' !== $balance ) {
			$problems[] = $balance;
		}
		return array_values( array_unique( $problems ) );
	}

	/**
	 * URLs used in url() and image-set().
	 *
	 * @param string $css CSS text.
	 * @return string[]
	 */
	public static function urls( string $css ): array {
		preg_match_all( '/url\(\s*([\'"]?)(.*?)\1\s*\)/i', $css, $matches );
		$urls = $matches[2] ?? array();
		preg_match_all( '/image-set\(\s*([\'"])(.*?)\1/i', $css, $sets );
		return array_values( array_filter( array_merge( $urls, $sets[2] ?? array() ), 'strlen' ) );
	}

	/**
	 * Whether a url() target is allowed: relative, data: images, the site's host or an
	 * allowed host, over http(s).
	 *
	 * @param string   $url           URL.
	 * @param string[] $allowed_hosts Extra hosts.
	 */
	public static function url_allowed( string $url, array $allowed_hosts = array() ): bool {
		$url = trim( $url );
		if ( preg_match( '#^data:image/(png|gif|jpeg|webp|svg\+xml);#i', $url ) ) {
			return true;
		}
		if ( preg_match( '#^[a-z][a-z0-9+.-]*:#i', $url ) && ! preg_match( '#^https?://#i', $url ) ) {
			return false; // Other schemes (javascript:, file:, …).
		}
		if ( 0 === strpos( $url, '//' ) ) {
			$url = 'https:' . $url;
		}
		if ( ! preg_match( '#^https?://#i', $url ) ) {
			return true; // Relative to the page.
		}
		$host  = strtolower( (string) wp_parse_url( $url, PHP_URL_HOST ) );
		$hosts = array_merge( array( strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) ), strtolower( (string) wp_parse_url( site_url(), PHP_URL_HOST ) ) ), array_map( 'strtolower', $allowed_hosts ) );
		return '' !== $host && in_array( $host, $hosts, true );
	}

	/**
	 * CSS without comments and with string contents blanked (for keyword checks).
	 *
	 * @param string $css CSS text.
	 */
	private static function strip_comments_and_strings( string $css ): string {
		$css = (string) preg_replace( '~/\*.*?\*/~s', '', $css );
		return (string) preg_replace( '/"(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\'/s', '""', $css );
	}

	/**
	 * Message when braces, parentheses, brackets or quotes are not balanced; "" otherwise.
	 *
	 * @param string $css CSS text.
	 */
	public static function balance_error( string $css ): string {
		$css   = (string) preg_replace( '~/\*.*?\*/~s', '', $css );
		$stack = array();
		$pairs = array(
			'}' => '{',
			')' => '(',
			']' => '[',
		);
		$len   = strlen( $css );
		$quote = '';
		for ( $i = 0; $i < $len; $i++ ) {
			$ch = $css[ $i ];
			if ( '' !== $quote ) {
				if ( '\\' === $ch ) {
					++$i;
				} elseif ( $ch === $quote ) {
					$quote = '';
				}
				continue;
			}
			if ( '"' === $ch || "'" === $ch ) {
				$quote = $ch;
			} elseif ( in_array( $ch, array( '{', '(', '[' ), true ) ) {
				$stack[] = $ch;
			} elseif ( isset( $pairs[ $ch ] ) ) {
				if ( array_pop( $stack ) !== $pairs[ $ch ] ) {
					return __( 'かっこ（{ } ( ) [ ]）の対応が正しくありません。', 'wp-neco' );
				}
			}
		}
		if ( '' !== $quote ) {
			return __( '引用符（" または \'）が閉じていません。', 'wp-neco' );
		}
		return $stack ? __( 'かっこ（{ } ( ) [ ]）が閉じていません。', 'wp-neco' ) : '';
	}

	/**
	 * Element CSS for one block: "&" means the block itself. Plain declarations (no braces)
	 * apply to the block.
	 *
	 * @param string $css      Element CSS.
	 * @param string $selector The block's selector (".neco-b-xxxx").
	 */
	public static function scope( string $css, string $selector ): string {
		$css = trim( $css );
		if ( '' === $css ) {
			return '';
		}
		if ( false === strpos( $css, '{' ) ) {
			$css = '& { ' . $css . ' }';
		}
		// Rules that do not mention "&" are scoped to the block's descendants.
		$out = preg_replace_callback(
			'/(^|[{}])(\s*)([^{}@]+?)(\s*\{)/',
			static function ( array $m ) use ( $selector ): string {
				$selectors = array_map(
					static function ( string $part ) use ( $selector ): string {
						$part = trim( $part );
						if ( '' === $part || preg_match( '/^(from|to|\d+(\.\d+)?%)$/i', $part ) ) {
							return $part; // Keyframe selectors.
						}
						return false !== strpos( $part, '&' ) ? str_replace( '&', $selector, $part ) : $selector . ' ' . $part;
					},
					explode( ',', $m[3] )
				);
				return $m[1] . $m[2] . implode( ', ', $selectors ) . $m[4];
			},
			$css
		);
		return is_string( $out ) ? $out : '';
	}
}
