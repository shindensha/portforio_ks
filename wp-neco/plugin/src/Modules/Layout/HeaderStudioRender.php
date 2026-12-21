<?php
/**
 * ヘッダー・フッタースタジオ — markup of the header and footer, and the CSS made from the
 * settings (sizes, colors and the phone breakpoint). The page facts (title, logo, menus'
 * current page, breadcrumbs, languages) come in a context array, so this class needs no
 * WordPress state of its own.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

defined( 'ABSPATH' ) || exit;

/**
 * Header / footer markup and CSS.
 */
final class HeaderStudioRender {

	/**
	 * SVG of an edge shape used as a CSS mask: filled = the part that stays. Shapes are drawn for
	 * a bottom edge (data/shapes.json); a top edge is the same drawing turned upside down.
	 *
	 * @param string $shape  Shape name.
	 * @param bool   $flip_x Mirror sideways.
	 * @param bool   $flip_y Upside down (top edge).
	 */
	public static function shape_svg( string $shape, bool $flip_x = false, bool $flip_y = false ): string {
		$data = HeaderStudioSettings::shapes()[ $shape ] ?? null;
		if ( ! $data ) {
			return '';
		}
		$out = '';
		foreach ( (array) $data['paths'] as $path ) {
			$d = (string) ( $path['d'] ?? '' );
			if ( ! preg_match( '/^[MmLlHhVvCcSsQqTtAaZz\d\s.,eE+-]+$/', $d ) ) {
				continue;
			}
			$out .= '<path d="' . $d . '"'
				. ( isset( $path['opacity'] ) ? ' fill-opacity="' . (float) $path['opacity'] . '"' : '' )
				. ( 'evenodd' === ( $path['rule'] ?? '' ) ? ' fill-rule="evenodd"' : '' ) . '/>';
		}
		$transform = array();
		if ( $flip_x ) {
			$transform[] = 'translate(1440 0) scale(-1 1)';
		}
		if ( $flip_y ) {
			$transform[] = 'translate(0 100) scale(1 -1)';
		}
		if ( $transform ) {
			$out = '<g transform="' . implode( ' ', $transform ) . '">' . $out . '</g>';
		}
		return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 100" preserveAspectRatio="none">' . $out . '</svg>';
	}

	/**
	 * Height of an edge shape: the set height, or — when it follows the screen width — the set
	 * height at the 1440px reference width, growing with screens wider than that (up to the
	 * chosen limit), as the cover blocks do. The drawing then keeps the proportions it has at
	 * 1440px, so wide monitors do not stretch it; narrower screens keep the set height.
	 *
	 * @param string $shape  Shape name ("none": no height).
	 * @param int    $height Set height (px).
	 * @param bool   $scale  Follow the screen width.
	 * @param int    $max    Upper limit in % of the set height.
	 */
	public static function shape_height( string $shape, int $height, bool $scale, int $max ): string {
		if ( 'none' === $shape || $height <= 0 ) {
			return '0px';
		}
		if ( ! $scale ) {
			return $height . 'px';
		}
		$limit = (int) round( $height * max( 100, $max ) / 100 );
		return 'clamp(' . $height . 'px, calc(100vw * ' . $height . ' / 1440), ' . $limit . 'px)';
	}

	/**
	 * How the mask is laid out across the width: a pattern shape (stars, paws … "keep" in
	 * data/shapes.json) keeps its proportions where the area is narrower than the drawing and
	 * shows the part around its focus; other shapes stretch to the width.
	 *
	 * @param string $shape  Shape name.
	 * @param bool   $flip_x Mirrored sideways.
	 * @param string $height CSS height of the shape (a var()).
	 * @return array{0:string,1:string} Mask width and horizontal position.
	 */
	public static function shape_fit( string $shape, bool $flip_x, string $height ): array {
		$data = HeaderStudioSettings::shapes()[ $shape ] ?? null;
		if ( ! $data || empty( $data['keep'] ) ) {
			return array( '100%', '0%' );
		}
		$focus = max( 0.0, min( 1.0, (float) ( $data['focus'] ?? 0.5 ) ) );
		if ( $flip_x ) {
			$focus = 1 - $focus;
		}
		return array( 'max(100%, calc(' . $height . ' * 14.4))', round( $focus * 100 ) . '%' );
	}

	/**
	 * The shape as a CSS image (data URI), or "none".
	 *
	 * @param string $shape  Shape name.
	 * @param bool   $flip_x Mirror sideways.
	 * @param bool   $flip_y Upside down (top edge).
	 */
	public static function shape_mask( string $shape, bool $flip_x = false, bool $flip_y = false ): string {
		$svg = self::shape_svg( $shape, $flip_x, $flip_y );
		return '' !== $svg ? 'url("data:image/svg+xml,' . rawurlencode( $svg ) . '")' : 'none';
	}

	/**
	 * Small icons (drawn for WP-NECO).
	 *
	 * @param string $name Icon name.
	 */
	public static function icon( string $name ): string {
		$paths = array(
			'globe'     => '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.9 5.2 3.9 8.5s-1.3 6.1-3.9 8.5c-2.6-2.4-3.9-5.2-3.9-8.5s1.3-6.1 3.9-8.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
			'x'         => '<path d="M3.5 4h5l12 16h-5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M19.5 4l-6.2 7M10.7 13l-6.2 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
			'instagram' => '<rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.2" fill="currentColor"/>',
			'facebook'  => '<path d="M14 21v-7h2.6l.4-3H14V9.2c0-.9.3-1.5 1.6-1.5H17V5.1c-.3 0-1.2-.1-2.3-.1-2.3 0-3.7 1.4-3.7 3.9V11H8.5v3H11v7z" fill="currentColor"/>',
			'youtube'   => '<rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/>',
			'line'      => '<path d="M12 4C7 4 3 7.2 3 11.2c0 3.5 3.2 6.4 7.5 7l-.6 2.3c-.1.4.3.7.7.5l3.2-2.3C18.1 18.2 21 15 21 11.2 21 7.2 17 4 12 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
			'tiktok'    => '<path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M14 4c.4 2.6 2 4.2 4.5 4.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
			'note'      => '<path d="M6 19V5h7.5a4.5 4.5 0 0 1 4.5 4.5V19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
			'github'    => '<path d="M12 3a9 9 0 0 0-2.8 17.5c.5.1.6-.2.6-.4v-1.6c-2.5.5-3-1.1-3-1.1-.4-1-1-1.3-1-1.3-.8-.6.1-.6.1-.6.9.1 1.4.9 1.4.9.8 1.4 2.1 1 2.6.8.1-.6.3-1 .6-1.2-2-.2-4.1-1-4.1-4.4 0-1 .3-1.8.9-2.4-.1-.2-.4-1.1.1-2.4 0 0 .8-.2 2.5.9a8.6 8.6 0 0 1 4.5 0c1.7-1.1 2.5-.9 2.5-.9.5 1.3.2 2.2.1 2.4.6.6.9 1.4.9 2.4 0 3.4-2.1 4.2-4.1 4.4.3.3.6.8.6 1.6v2.4c0 .2.1.5.6.4A9 9 0 0 0 12 3z" fill="currentColor"/>',
			'linkedin'  => '<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V16M8 7.6v.1M11.5 16v-5.5M11.5 13c0-1.6 1-2.6 2.3-2.6s2.2.9 2.2 2.6V16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
			'search'    => '<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
			'up'        => '<path d="M6 14l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
			'chevron'   => '<path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
			'arrow-up'  => '<path d="M12 19V5M6 11l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
			'double-up' => '<path d="M6 12.5l6-6 6 6M6 18l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
			'tri-up'    => '<path d="M12 6l7 11H5z" fill="currentColor"/>',
			'phone'     => '<path d="M6.6 3.5h2.6l1.4 4-1.9 1.3a11.5 11.5 0 0 0 6.5 6.5l1.3-1.9 4 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
			'mail'      => '<rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.8 6.5l8.2 6.3 8.2-6.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
			'home'      => '<path d="M4 11l8-6.5 8 6.5M6 9.5V20h4.5v-5.5h3V20H18V9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
			'menu'      => '<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
			'toc'       => '<path d="M9 6.5h11M9 12h11M9 17.5h11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="4.8" cy="6.5" r="1.2" fill="currentColor"/><circle cx="4.8" cy="12" r="1.2" fill="currentColor"/><circle cx="4.8" cy="17.5" r="1.2" fill="currentColor"/>',
			'chat'      => '<path d="M4.5 5.5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H10l-4.5 3.5v-3.5h-1a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
			'cart'      => '<path d="M3 4.5h2.5l2.2 10.5h10.6l2-7.5H6.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.5" cy="19" r="1.4" fill="currentColor"/><circle cx="16.5" cy="19" r="1.4" fill="currentColor"/>',
			'user'      => '<circle cx="12" cy="8.5" r="3.8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4.5 20c.8-3.8 3.8-5.8 7.5-5.8s6.7 2 7.5 5.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
			'calendar'  => '<rect x="3.5" y="5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
			'map'       => '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/>',
			'star'      => '<path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
			'info'      => '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v5.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="7.8" r="1.2" fill="currentColor"/>',
			'rss'       => '<path d="M5 4.5a14.5 14.5 0 0 1 14.5 14.5M5 10.5a8.5 8.5 0 0 1 8.5 8.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="6.2" cy="17.8" r="1.7" fill="currentColor"/>',
			'close'     => '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
		);
		return isset( $paths[ $name ] ) ? '<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false">' . $paths[ $name ] . '</svg>' : '';
	}

	/** SNS names for screen readers. */
	private const SNS_NAMES = array(
		'x'         => 'X',
		'instagram' => 'Instagram',
		'facebook'  => 'Facebook',
		'youtube'   => 'YouTube',
		'line'      => 'LINE',
		'tiktok'    => 'TikTok',
		'note'      => 'note',
		'github'    => 'GitHub',
		'linkedin'  => 'LinkedIn',
		'rss'       => 'RSS',
	);

	/**
	 * SNS links.
	 *
	 * @param array<int,array{service:string,url:string}> $sns   Links.
	 * @param string                                      $class Class.
	 */
	public static function sns( array $sns, string $class ): string { // phpcs:ignore Universal.NamingConventions.NoReservedKeywordParameterNames.classFound -- Preserve the public PHP named argument.
		$out = '';
		foreach ( $sns as $item ) {
			if ( '' === $item['url'] ) {
				continue;
			}
			$out .= sprintf( '<li><a href="%1$s" target="_blank" rel="noopener" aria-label="%2$s">%3$s</a></li>', esc_url( $item['url'] ), esc_attr( self::SNS_NAMES[ $item['service'] ] ?? $item['service'] ), self::icon( $item['service'] ) );
		}
		return '' !== $out ? '<ul class="' . esc_attr( $class ) . '">' . $out . '</ul>' : '';
	}

	/**
	 * Whether a menu link is the page shown.
	 *
	 * @param string $url     Link.
	 * @param string $current Current URL (path).
	 */
	private static function is_current( string $url, string $current ): bool {
		$path = (string) wp_parse_url( $url, PHP_URL_PATH );
		$here = (string) wp_parse_url( $current, PHP_URL_PATH );
		return '' !== $path && untrailingslashit( $path ) === untrailingslashit( $here );
	}

	/**
	 * Menu list.
	 *
	 * @param array<int,array<string,mixed>> $items   Items.
	 * @param array<string,mixed>            $context Page context.
	 * @param string                         $class   List class.
	 * @param bool                           $panel   For the phone menu (numbered for the stagger).
	 */
	public static function menu( array $items, array $context, string $class, bool $panel = false ): string { // phpcs:ignore Universal.NamingConventions.NoReservedKeywordParameterNames.classFound -- Preserve the public PHP named argument.
		$lang = (string) ( $context['lang'] ?? '' );
		$out  = '';
		$i    = 0;
		foreach ( $items as $index => $item ) {
			if ( '' !== $item['lang'] && '' !== $lang && $item['lang'] !== $lang ) {
				continue;
			}
			// PC-only items stay out of the phone menu, phone-only items out of the PC menu.
			if ( ( $panel && 'pc' === ( $item['show'] ?? 'all' ) ) || ( ! $panel && 'sp' === ( $item['show'] ?? 'all' ) ) ) {
				continue;
			}
			$current  = self::is_current( $item['url'], (string) ( $context['url'] ?? '' ) );
			$children = '';
			foreach ( $item['children'] as $child ) {
				if ( '' !== $child['lang'] && '' !== $lang && $child['lang'] !== $lang ) {
					continue;
				}
				if ( ( $panel && 'pc' === ( $child['show'] ?? 'all' ) ) || ( ! $panel && 'sp' === ( $child['show'] ?? 'all' ) ) ) {
					continue;
				}
				$children .= sprintf( '<li><a href="%1$s"%2$s>%3$s</a></li>', esc_url( $child['url'] ), self::is_current( $child['url'], (string) ( $context['url'] ?? '' ) ) ? ' aria-current="page"' : '', esc_html( $child['label'] ) );
			}
			$sub = '';
			if ( '' !== $children ) {
				$sub = sprintf(
					'<button type="button" class="neco-hs__sub-toggle" aria-expanded="false" aria-label="%1$s">%2$s</button><ul class="neco-hs__sub">%3$s</ul>',
					/* translators: %s: menu item */
					esc_attr( sprintf( __( '%s のサブメニュー', 'wp-neco' ), $item['label'] ) ),
					self::icon( 'chevron' ),
					$children
				);
			}
			$out .= sprintf(
				'<li class="%1$s"%2$s><a href="%3$s"%4$s data-label="%5$s"><span>%6$s</span></a>%7$s</li>',
				'' !== $children ? 'has-sub' : '',
				$panel ? ' style="--i:' . (int) $i . '"' : '',
				esc_url( $item['url'] ),
				$current ? ' aria-current="page"' : '',
				esc_attr( $item['label'] ),
				esc_html( $item['label'] ),
				$sub
			);
			++$i;
			unset( $index );
		}
		return '<ul class="' . esc_attr( $class ) . '">' . $out . '</ul>';
	}

	/**
	 * Logo (image or site name).
	 *
	 * @param array<string,mixed> $logo    Logo settings.
	 * @param array<string,mixed> $context Page context.
	 * @param string              $class   Class.
	 */
	public static function logo( array $logo, array $context, string $class ): string { // phpcs:ignore Universal.NamingConventions.NoReservedKeywordParameterNames.classFound -- Preserve the public PHP named argument.
		$url = '';
		if ( 'custom' === ( $logo['source'] ?? 'site' ) ) {
			$url = (string) ( $logo['url'] ?? '' );
		} elseif ( 'site' === ( $logo['source'] ?? 'site' ) ) {
			$url = (string) ( $context['logoUrl'] ?? '' );
		}
		$name  = (string) ( $context['siteName'] ?? '' );
		$inner = '' !== $url
			? '<img class="neco-hs__logo-img" src="' . esc_url( $url ) . '" alt="' . esc_attr( $name ) . '">'
			: '<span class="neco-hs__site-name">' . esc_html( $name ) . '</span>';
		// Another logo image while the header lies over the title area or a hero (not scrolled).
		if ( '' !== (string) ( $logo['overlayUrl'] ?? '' ) ) {
			$inner .= '<img class="neco-hs__logo-img neco-hs__logo-over" src="' . esc_url( (string) $logo['overlayUrl'] ) . '" alt="" aria-hidden="true">';
		}
		if ( ! empty( $logo['showTagline'] ) && '' !== (string) ( $context['tagline'] ?? '' ) ) {
			$inner .= '<span class="neco-hs__tagline">' . esc_html( (string) $context['tagline'] ) . '</span>';
		}
		return '<a class="' . esc_attr( $class ) . '" href="' . esc_url( (string) ( $context['home'] ?? '/' ) ) . '" rel="home">' . $inner . '</a>';
	}

	/**
	 * Hex color with opacity as rgba(), else color-mix().
	 *
	 * @param string $color   Color.
	 * @param int    $opacity 0–100.
	 */
	public static function alpha( string $color, int $opacity ): string {
		if ( '' === $color ) {
			return 'transparent';
		}
		if ( preg_match( '/^#([0-9a-f]{3}|[0-9a-f]{6})$/i', $color, $m ) ) {
			$hex = 3 === strlen( $m[1] ) ? preg_replace( '/(.)/', '$1$1', $m[1] ) : $m[1];
			return sprintf( 'rgba(%d,%d,%d,%s)', hexdec( substr( $hex, 0, 2 ) ), hexdec( substr( $hex, 2, 2 ) ), hexdec( substr( $hex, 4, 2 ) ), rtrim( rtrim( number_format( $opacity / 100, 2, '.', '' ), '0' ), '.' ) );
		}
		return $opacity >= 100 ? $color : sprintf( 'color-mix(in srgb, %s %d%%, transparent)', $color, $opacity );
	}

	/**
	 * A value, or a fallback when it is empty.
	 *
	 * @param string $value    Value.
	 * @param string $fallback Fallback.
	 */
	private static function fallback( string $value, string $fallback ): string {
		return '' !== $value ? $value : $fallback;
	}

	/**
	 * Relative luminance of a #rgb / #rrggbb(aa) colour, or null for other values.
	 *
	 * @param string $color Colour.
	 */
	public static function luminance( string $color ): ?float {
		if ( ! preg_match( '/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i', trim( $color ), $m ) ) {
			return null;
		}
		$hex = 3 === strlen( $m[1] ) ? preg_replace( '/(.)/', '$1$1', $m[1] ) : substr( $m[1], 0, 6 );
		$out = 0.0;
		foreach ( array( 0.2126, 0.7152, 0.0722 ) as $i => $weight ) {
			$c    = hexdec( substr( $hex, $i * 2, 2 ) ) / 255;
			$c    = $c <= 0.03928 ? $c / 12.92 : ( ( $c + 0.055 ) / 1.055 ) ** 2.4;
			$out += $weight * $c;
		}
		return $out;
	}

	/**
	 * The text colour, or white / near-black when it is hard to read on the background
	 * (contrast below 4.5:1, WCAG AA) — e.g. a dark sub menu background with the default
	 * dark text.
	 *
	 * @param string $background Background colour.
	 * @param string $text       Chosen text colour.
	 */
	public static function readable( string $background, string $text ): string {
		$bg = self::luminance( $background );
		$fg = self::luminance( $text );
		if ( null === $bg || null === $fg ) {
			return $text;
		}
		$ratio = ( max( $bg, $fg ) + 0.05 ) / ( min( $bg, $fg ) + 0.05 );
		if ( $ratio >= 4.5 ) {
			return $text;
		}
		$white = 1.05 / ( $bg + 0.05 );
		$dark  = ( $bg + 0.05 ) / ( (float) self::luminance( '#1e1e1e' ) + 0.05 );
		return $white >= $dark ? '#ffffff' : '#1e1e1e';
	}

	/**
	 * Whether the header area (page title) shows on this page.
	 *
	 * @param array<string,mixed> $hero    Header area settings.
	 * @param array<string,mixed> $context Page context.
	 */
	public static function hero_shown( array $hero, array $context ): bool {
		$front = ! empty( $context['isFront'] );
		switch ( $hero['show'] ) {
			case 'all':
				return true;
			case 'pages':
				return ! $front;
			case 'front':
				return $front;
		}
		return false;
	}

	/**
	 * Language switcher of the header bar and of the phone menu.
	 *
	 * Styles: "code" (JA / EN), "name" (日本語 / English), "dropdown" (the current language,
	 * opening the others) and "globe" (a globe icon with the current code, opening the list).
	 * Dropdowns are <details>: they open with the keyboard and without JavaScript. The phone
	 * menu always lists the language names. A language without a translation of this page links
	 * to its home page, or is left out ("hide").
	 *
	 * @param array<string,mixed>            $h         Header settings.
	 * @param array<int,array<string,mixed>> $languages Languages of the page.
	 * @return array{0:string,1:string} Bar markup, phone menu markup.
	 */
	public static function languages( array $h, array $languages ): array {
		$list = array_values(
			array_filter(
				$languages,
				static fn( $l ): bool => is_array( $l ) && '' !== (string) ( $l['slug'] ?? '' )
					&& ( 'hide' !== ( $h['langUntranslated'] ?? 'home' ) || ! empty( $l['current'] ) || ! isset( $l['translated'] ) || ! empty( $l['translated'] ) )
			)
		);
		if ( count( $list ) < 2 ) {
			return array( '', '' );
		}
		$style   = (string) ( $h['langStyle'] ?? 'code' );
		$current = null;
		foreach ( $list as $l ) {
			if ( ! empty( $l['current'] ) ) {
				$current = $l;
			}
		}
		$name = static fn( array $l ): string => '' !== (string) ( $l['name'] ?? '' ) ? (string) $l['name'] : strtoupper( (string) $l['slug'] );
		$code = static fn( array $l ): string => strtoupper( (string) $l['slug'] );
		$item = static function ( array $l, string $label ) : string {
			$lang = str_replace( '_', '-', '' !== (string) ( $l['locale'] ?? '' ) ? (string) $l['locale'] : (string) $l['slug'] );
			return sprintf(
				'<li class="%5$s"><a href="%1$s" hreflang="%2$s" lang="%2$s"%3$s>%4$s</a></li>',
				esc_url( (string) ( $l['url'] ?? '' ) ),
				esc_attr( $lang ),
				! empty( $l['current'] ) ? ' aria-current="true"' : '',
				esc_html( $label ),
				! empty( $l['current'] ) ? 'is-current' : ( isset( $l['translated'] ) && empty( $l['translated'] ) ? 'is-untranslated' : '' )
			);
		};
		$shown = ! empty( $h['langHideCurrent'] ) && in_array( $style, array( 'code', 'name' ), true )
			? array_values( array_filter( $list, static fn( $l ): bool => empty( $l['current'] ) ) )
			: $list;
		$label = esc_attr__( '言語', 'wp-neco' );
		$items = '';
		foreach ( $shown as $l ) {
			$items .= $item( $l, in_array( $style, array( 'name', 'dropdown' ), true ) ? $name( $l ) : $code( $l ) );
		}
		if ( in_array( $style, array( 'dropdown', 'globe' ), true ) ) {
			$summary = 'globe' === $style
				? self::icon( 'globe' ) . '<span class="neco-hs__lang-code">' . esc_html( $current ? $code( $current ) : '' ) . '</span>'
				: self::icon( 'globe' ) . '<span>' . esc_html( $current ? $name( $current ) : __( '言語', 'wp-neco' ) ) . '</span>';
			$bar = sprintf(
				'<details class="neco-hs__lang is-%1$s"><summary aria-label="%2$s">%3$s%4$s</summary><ul class="neco-hs__lang-list">%5$s</ul></details>',
				esc_attr( $style ),
				esc_attr( sprintf( /* translators: %s: current language */ __( '言語を選ぶ（いまは %s）', 'wp-neco' ), $current ? $name( $current ) : '' ) ),
				$summary,
				self::icon( 'chevron' ),
				$items
			);
		} else {
			$bar = '<ul class="neco-hs__langs is-' . esc_attr( $style ) . '" aria-label="' . $label . '">' . $items . '</ul>';
		}
		$phone = '';
		foreach ( $list as $l ) {
			$phone .= $item( $l, $name( $l ) );
		}
		return array( $bar, '<ul class="neco-hs__plangs" aria-label="' . $label . '">' . $phone . '</ul>' );
	}

	/**
	 * The header.
	 *
	 * @param array<string,mixed> $s       Clean settings.
	 * @param array<string,mixed> $context Page context.
	 */
	public static function header( array $s, array $context ): string {
		$h       = $s['header'];
		$hero    = $h['hero'];
		$shown   = self::hero_shown( $hero, $context );
		$mobile  = $h['mobile'];
		$scroll  = $h['scroll'];
		$menu    = $h['menu'];
		$classes = array(
			'neco-hs',
			'neco-hs--' . $h['layout'],
			'is-menu-' . $menu['position'],
			'is-scroll-' . $scroll['mode'],
			'is-hide-' . $scroll['hideAnimation'],
			'hover-' . $menu['hover'],
			'shape-' . $menu['shape'],
			'sep-' . $menu['separator'],
			'dd-' . $menu['dropdown'],
			'panel-' . $mobile['panel'],
			'toggle-' . $mobile['toggleStyle'],
			'toggle-shape-' . $mobile['toggleShape'],
			'panel-align-' . $mobile['align'],
			'panel-cover-' . $mobile['cover'],
			'logo-' . $h['logo']['tone'],
			'logo-over-' . $h['logo']['toneOverlay'],
			'width-' . $h['width'],
		);
		if ( '' !== $h['logo']['overlayUrl'] ) {
			$classes[] = 'has-logo-over';
		}
		$drawer = $h['drawer'];
		if ( 'off' !== $drawer['pc'] ) {
			$classes[] = 'has-pc-drawer';
			$classes[] = 'drawer-pc-' . $drawer['pc'];
			$classes[] = 'drawer-side-' . $drawer['side'];
		}
		if ( $scroll['shrink'] ) {
			$classes[] = 'is-shrink';
		}
		if ( $menu['uppercase'] ) {
			$classes[] = 'is-upper';
		}
		if ( $menu['activeMark'] ) {
			$classes[] = 'has-active-mark';
		}
		if ( ! empty( $context['isFront'] ) ) {
			$classes[] = 'is-front';
		}
		if ( 'none' !== $mobile['itemAnimation'] ) {
			$classes[] = 'has-item-anim';
			if ( $mobile['itemStagger'] ) {
				$classes[] = 'items-stagger';
			}
		}
		if ( 'none' !== $h['barAnimation'] ) {
			$classes[] = 'has-bar-anim';
		}
		if ( $shown ) {
			$classes[] = 'has-hero';
			if ( 'none' !== $hero['shape'] && isset( HeaderStudioSettings::shapes()[ $hero['shape'] ] ) ) {
				$classes[] = 'has-shape';
				if ( '' !== $hero['accent'] && $hero['accentWidth'] > 0 ) {
					$classes[] = 'has-accent';
				}
			}
			$classes[] = 'hero-scroll-' . $hero['scrollEffect'];
			$classes[] = 'hero-img-' . $hero['imageEffect'];
			// Decoration: a filter on the image, a gradient layer and a pattern over it.
			if ( 'image' === $hero['bgType'] && 'none' !== $hero['imageFilter'] ) {
				$classes[] = 'hero-filter-' . $hero['imageFilter'];
			}
			if ( 'none' !== $hero['pattern'] ) {
				$classes[] = 'hero-pat-' . $hero['pattern'];
			}
			if ( 'none' !== $hero['titleAnimation'] ) {
				$classes[] = 'title-anim';
				if ( $hero['titleSplit'] ) {
					$classes[] = 'title-split';
				}
			}
			$classes[] = 'title-' . $hero['titleAlign'];
			$classes[] = 'title-v-' . $hero['titleVAlign'];
			if ( $h['overlayHero'] ) {
				$classes[] = 'is-overlay';
			}
		} elseif ( ! empty( $h['overlayBlockHero'] ) && ! empty( $context['blockHero'] ) ) {
			// The page starts with a hero block: lie over it like over the title area.
			$classes[] = 'is-overlay';
			$classes[] = 'is-overlay-block';
		}
		$data = array(
			'mode'       => $scroll['mode'],
			'solidAfter' => $scroll['solidAfter'],
			'progress'   => $scroll['progress'],
			'bp'         => $mobile['breakpoint'],
			'pcDrawer'   => 'off' !== $drawer['pc'],
		);

		// Notice bar.
		$notice = '';
		if ( $h['notice']['show'] && '' !== $h['notice']['text'] ) {
			$text   = esc_html( $h['notice']['text'] );
			$notice = sprintf(
				'<div class="neco-hs__notice" data-neco-notice="%1$s">%2$s%3$s</div>',
				esc_attr( substr( md5( $h['notice']['text'] ), 0, 8 ) ),
				'' !== $h['notice']['url'] ? '<a href="' . esc_url( $h['notice']['url'] ) . '">' . $text . '</a>' : '<span>' . $text . '</span>',
				$h['notice']['dismissible'] ? '<button type="button" class="neco-hs__notice-close" aria-label="' . esc_attr__( 'お知らせを閉じる', 'wp-neco' ) . '">×</button>' : ''
			);
		}

		// Tools: search, languages, SNS, button.
		$tools  = '';
		$search = static fn( string $css_class ): string => sprintf(
			'<form class="%4$s" role="search" method="get" action="%1$s"><label><span class="screen-reader-text">%2$s</span><input type="search" name="s" placeholder="%2$s"></label><button type="submit" aria-label="%2$s">%3$s</button></form>',
			esc_url( (string) ( $context['home'] ?? '/' ) ),
			esc_attr__( 'サイト内を検索', 'wp-neco' ),
			self::icon( 'search' ),
			esc_attr( $css_class )
		);
		if ( $h['search'] && 'icon' === $h['searchStyle'] ) {
			// An icon; the search opens over the whole screen (a modal <dialog>, see runtime.ts).
			$tools .= sprintf(
				'<button type="button" class="neco-hs__search-btn" aria-haspopup="dialog" aria-controls="neco-hs-search" aria-label="%1$s">%2$s</button><dialog class="neco-hs__search-full" id="neco-hs-search" aria-label="%1$s"><button type="button" class="neco-hs__search-close" aria-label="%3$s">%4$s</button>%5$s</dialog>',
				esc_attr__( 'サイト内を検索', 'wp-neco' ),
				self::icon( 'search' ),
				esc_attr__( '検索を閉じる', 'wp-neco' ),
				self::icon( 'close' ),
				$search( 'neco-hs__search-big' )
			);
		} elseif ( $h['search'] ) {
			$tools .= $search( 'neco-hs__search' );
		}
		$languages = '';
		$plangs    = '';
		$langsp    = '';
		if ( $h['language'] ) {
			[ $languages, $plangs ] = self::languages( $h, (array) ( $context['languages'] ?? array() ) );
			$tools                 .= $languages;
			if ( ! empty( $h['langMobileBar'] ) && '' !== $languages ) {
				// Phones: a compact language button beside the menu button (the tools are hidden there).
				$compact = self::languages( array_merge( $h, array( 'langStyle' => 'globe' ) ), (array) ( $context['languages'] ?? array() ) )[0];
				$langsp  = '<div class="neco-hs__lang-sp">' . $compact . '</div>';
			}
		}
		$sns = self::sns( $s['sns'], 'neco-hs__sns' );
		if ( $h['sns'] ) {
			$tools .= $sns;
		}
		$cta = '';
		if ( $h['cta']['show'] && '' !== $h['cta']['label'] ) {
			$cta    = sprintf( '<a class="neco-hs__cta is-%1$s" href="%2$s">%3$s</a>', esc_attr( $h['cta']['style'] ), esc_url( $h['cta']['url'] ), esc_html( $h['cta']['label'] ) );
			$tools .= $cta;
		}
		$toggle = sprintf(
			'<button type="button" class="neco-hs__toggle" aria-expanded="false" aria-controls="neco-hs-panel" aria-label="%1$s" data-label-open="%1$s" data-label-close="%2$s"><span class="neco-hs__bars" aria-hidden="true"><i></i><i></i><i></i></span>%3$s</button>',
			esc_attr__( 'メニューを開く', 'wp-neco' ),
			esc_attr__( 'メニューを閉じる', 'wp-neco' ),
			$mobile['toggleLabel'] || 'text' === $mobile['toggleStyle'] ? '<span class="neco-hs__toggle-text">MENU</span>' : ''
		);
		$bar    = sprintf(
			'<div class="neco-hs__bar">%7$s<div class="neco-hs__inner">%1$s<nav class="neco-hs__nav" aria-label="%2$s">%3$s</nav><div class="neco-hs__tools">%4$s</div>%5$s</div>%6$s</div>',
			self::logo( $h['logo'], $context, 'neco-hs__logo' ),
			esc_attr__( 'メインメニュー', 'wp-neco' ),
			self::menu( $menu['items'], $context, 'neco-hs__menu' ),
			$tools,
			$langsp . $toggle,
			$scroll['progress'] ? '<span class="neco-hs__progress" aria-hidden="true"></span>' : '',
			$notice
		);

		// Header area (page title).
		$area = '';
		if ( $shown ) {
			$image = '';
			if ( 'image' === $hero['bgType'] ) {
				$image = $hero['useFeatured'] && ! empty( $context['featured'] ) ? (string) $context['featured'] : $hero['image'];
			}
			$title    = ! empty( $context['isFront'] ) && '' !== $hero['frontTitle'] ? $hero['frontTitle'] : (string) ( $context['title'] ?? '' );
			$subtitle = ! empty( $context['isFront'] ) ? ( '' !== $hero['frontSubtitle'] ? $hero['frontSubtitle'] : (string) ( $context['tagline'] ?? '' ) ) : (string) ( $context['subtitle'] ?? '' );
			$area     = sprintf(
				'<div class="neco-hs__hero">%4$s<div class="neco-hs__hero-surface"><div class="neco-hs__hero-bg">%1$s%5$s</div></div><div class="neco-hs__hero-body"><h1 class="neco-hs__title">%2$s</h1>%3$s</div></div>',
				// The overlay color only darkens an image.
				'' !== $image ? '<img class="neco-hs__hero-img" src="' . esc_url( $image ) . '" alt="" decoding="async" fetchpriority="high"><span class="neco-hs__hero-overlay"></span>' : '',
				esc_html( $title ),
				$hero['showSubtitle'] && '' !== $subtitle ? '<p class="neco-hs__subtitle">' . esc_html( $subtitle ) . '</p>' : '',
				'' !== $hero['accent'] && 'none' !== $hero['shape'] && $hero['accentWidth'] > 0 ? '<span class="neco-hs__hero-accent" aria-hidden="true"></span>' : '',
				( '' !== $hero['layerGradient'] ? '<span class="neco-hs__hero-layer" aria-hidden="true"></span>' : '' )
				. ( 'none' !== $hero['pattern'] ? '<span class="neco-hs__hero-pattern" aria-hidden="true"></span>' : '' )
			);
		}

		// Phone menu (also the PC drawer when that is on).
		$panel = sprintf(
			'<div class="neco-hs__panel" id="neco-hs-panel" role="dialog" aria-modal="true" aria-label="%1$s" hidden><div class="neco-hs__panel-inner">%6$s<nav aria-label="%1$s">%2$s</nav>%7$s%3$s%4$s%5$s</div></div>',
			esc_attr__( 'メニュー', 'wp-neco' ),
			self::menu( $menu['items'], $context, 'neco-hs__pmenu', true ),
			$mobile['showCta'] ? $cta : '',
			$plangs,
			$mobile['showSns'] ? $sns : '',
			$mobile['showSearch'] ? $search( 'neco-hs__search neco-hs__psearch' ) : '',
			self::panel_extra( $drawer )
		);

		$crumbs = '';
		if ( $shown && $hero['breadcrumbs'] && empty( $context['isFront'] ) && ! empty( $context['breadcrumbs'] ) ) {
			$list = '';
			foreach ( (array) $context['breadcrumbs'] as $i => $crumb ) {
				$last  = count( $context['breadcrumbs'] ) - 1 === $i;
				$list .= $last || '' === (string) ( $crumb['url'] ?? '' )
					? '<li aria-current="page">' . esc_html( (string) $crumb['label'] ) . '</li>'
					: '<li><a href="' . esc_url( (string) $crumb['url'] ) . '">' . esc_html( (string) $crumb['label'] ) . '</a></li>';
			}
			$crumbs = '<nav class="neco-hs__crumbs is-' . esc_attr( $hero['breadcrumbsAlign'] ) . '" aria-label="' . esc_attr__( 'パンくずリスト', 'wp-neco' ) . '"><ol>' . $list . '</ol></nav>';
		}

		return sprintf(
			'%1$s<header class="%2$s" data-neco-hs="%3$s">%4$s%5$s%6$s</header>%7$s',
			'',
			esc_attr( implode( ' ', $classes ) ),
			esc_attr( (string) wp_json_encode( $data ) ),
			$bar,
			$area,
			$panel,
			$crumbs
		);
	}

	/**
	 * PC drawer (above the phone breakpoint): the menu button stays, and the menu panel opens as a
	 * side drawer of its own width, whatever the phone menu's way of opening.
	 */
	private const DRAWER_CSS = '.neco-hs.has-pc-drawer .neco-hs__toggle{display:inline-flex}'
		. '.neco-hs.drawer-pc-replace .neco-hs__nav,.neco-hs.drawer-pc-replace .neco-hs__tools{display:none}'
		. '.neco-hs.has-pc-drawer .neco-hs__panel{background:rgba(0,0,0,.45)}'
		. '.neco-hs.has-pc-drawer[data-neco-hs] .neco-hs__panel-inner{top:0;bottom:0;left:auto;right:0;width:min(var(--hs-drawer-w),100vw);max-height:none;clip-path:none;opacity:1;transform:translateX(100%)}'
		. '.neco-hs.has-pc-drawer.drawer-side-left[data-neco-hs] .neco-hs__panel-inner{left:0;right:auto;transform:translateX(-100%)}'
		. '.neco-hs.has-pc-drawer.is-panel-open[data-neco-hs] .neco-hs__panel-inner{transform:none}';

	/**
	 * Phone number, contact button and a short note in the menu panel / drawer ('' when none).
	 *
	 * @param array<string,mixed> $drawer Clean drawer settings.
	 */
	public static function panel_extra( array $drawer ): string {
		$out    = '';
		$number = (string) $drawer['tel']['number'];
		$digits = (string) preg_replace( '/[^0-9+]/', '', $number );
		if ( '' !== $digits ) {
			$label = (string) $drawer['tel']['label'];
			$out  .= '<a class="neco-hs__tel" href="' . esc_url( 'tel:' . $digits, array( 'tel' ) ) . '">'
				. ( '' !== $label ? '<span class="neco-hs__tel-label">' . esc_html( $label ) . '</span>' : '' )
				. '<span class="neco-hs__tel-number">' . self::icon( 'phone' ) . esc_html( $number ) . '</span></a>';
		}
		if ( '' !== $drawer['contact']['label'] && '' !== $drawer['contact']['url'] ) {
			$out .= '<a class="neco-hs__contact" href="' . esc_url( (string) $drawer['contact']['url'] ) . '">' . self::icon( 'mail' ) . '<span>' . esc_html( (string) $drawer['contact']['label'] ) . '</span></a>';
		}
		if ( '' !== $drawer['note'] ) {
			$out .= '<p class="neco-hs__note">' . nl2br( esc_html( (string) $drawer['note'] ) ) . '</p>';
		}
		return '' !== $out ? '<div class="neco-hs__extra">' . $out . '</div>' : '';
	}

	/**
	 * The footer.
	 *
	 * @param array<string,mixed> $s       Clean settings.
	 * @param array<string,mixed> $context Page context.
	 */
	public static function footer( array $s, array $context ): string {
		$f      = $s['footer'];
		$groups = '';
		foreach ( $f['groups'] as $group ) {
			$groups .= sprintf(
				'<div class="neco-hf__group">%1$s%2$s</div>',
				'' !== $group['title'] && 'row' !== $f['menuDisplay'] ? '<p class="neco-hf__title">' . esc_html( $group['title'] ) . '</p>' : '',
				self::menu( $group['items'], $context, 'neco-hf__menu' )
			);
		}
		$logo    = $f['logo']['show'] ? self::logo(
			array(
				'source' => $s['header']['logo']['source'],
				'url'    => $s['header']['logo']['url'],
			),
			$context,
			'neco-hf__logo'
		) : '';
		$copy    = strtr(
			$f['copyright'],
			array(
				'{year}' => (string) ( $context['year'] ?? gmdate( 'Y' ) ),
				'{site}' => (string) ( $context['siteName'] ?? '' ),
			)
		);
		$classes = array(
			'neco-hf',
			'neco-hf--' . $f['layout'],
			'menu-' . $f['menuDisplay'],
			'menu-align-' . $f['menuAlign'],
			'hover-' . $f['hover'],
			'sep-' . $f['separator'],
			'none' !== $f['animation'] ? 'has-anim' : 'no-anim',
			$f['stagger'] ? 'is-stagger' : 'is-together',
			'logo-' . $f['logo']['tone'],
			'sns-' . $f['snsShape'],
			'width-' . $f['width'],
		);
		if ( 'none' !== $f['shape'] && isset( HeaderStudioSettings::shapes()[ $f['shape'] ] ) ) {
			$classes[] = 'has-shape';
			if ( '' !== $f['shapeAccent'] && $f['shapeAccentWidth'] > 0 ) {
				$classes[] = 'has-accent';
			}
		}
		return sprintf(
			'<footer class="%1$s">%2$s%3$s<div class="neco-hf__inner"><div class="neco-hf__brand">%4$s%5$s%6$s</div><nav class="neco-hf__menus" aria-label="%7$s">%8$s</nav></div><div class="neco-hf__bottom"><p class="neco-hf__copy">%9$s</p></div>%10$s</footer>',
			esc_attr( implode( ' ', $classes ) ),
			in_array( 'has-accent', $classes, true ) ? '<span class="neco-hf__accent" aria-hidden="true"></span>' : '',
			'<div class="neco-hf__bg">' . ( '' !== $f['bgImage'] ? '<img src="' . esc_url( $f['bgImage'] ) . '" alt="" loading="lazy" decoding="async"><span></span>' : '' ) . '</div>',
			$logo,
			'' !== $f['about'] ? '<p class="neco-hf__about">' . nl2br( esc_html( $f['about'] ), false ) . '</p>' : '',
			$f['snsShow'] ? self::sns( $s['sns'], 'neco-hf__sns' ) : '',
			esc_attr__( 'フッターメニュー', 'wp-neco' ),
			$groups,
			esc_html( $copy ),
			$f['backToTop']['show'] ? self::back_to_top( $f['backToTop'] ) : ''
		);
	}

	/**
	 * スマホ下部の固定バー (narrow screens only; buttons for links, the menu, search, the table of
	 * contents and the top of the page). The menu button needs the studio header's menu.
	 *
	 * @param array<string,mixed> $s       Settings.
	 * @param array<string,mixed> $context Page facts.
	 */
	public static function bottom_bar( array $s, array $context ): string {
		$bar = $s['footer']['mobileBar'];
		if ( empty( $bar['show'] ) || ! $bar['tabs'] ) {
			return '';
		}
		$names = array(
			'menu'   => __( 'メニュー', 'wp-neco' ),
			'search' => __( '検索', 'wp-neco' ),
			'toc'    => __( '目次', 'wp-neco' ),
			'top'    => __( 'ページの先頭へ', 'wp-neco' ),
		);
		$items = '';
		$count = 0;
		$has_search = false;
		foreach ( $bar['tabs'] as $tab ) {
			$kind = (string) $tab['kind'];
			if ( 'menu' === $kind && empty( $s['header']['enabled'] ) ) {
				continue;
			}
			$label = '' !== (string) $tab['label'] ? (string) $tab['label'] : ( $names[ $kind ] ?? '' );
			$icon  = self::icon( (string) $tab['icon'] );
			$text  = '<span class="neco-mbar__label">' . esc_html( $label ) . '</span>';
			if ( 'link' === $kind ) {
				$current = self::is_current( (string) $tab['url'], (string) ( $context['url'] ?? '' ) );
				$items  .= '<li class="neco-mbar__item"><a class="neco-mbar__btn" href="' . esc_url( (string) $tab['url'], array( 'http', 'https', 'tel', 'mailto' ) ) . '"' . ( $current ? ' aria-current="page"' : '' ) . '>' . $icon . $text . '</a></li>';
			} else {
				$extra = '';
				if ( 'menu' === $kind || 'search' === $kind ) {
					$extra = ' aria-expanded="false"';
				}
				if ( 'search' === $kind ) {
					$has_search = true;
					$extra     .= ' aria-controls="neco-mbar-search"';
				}
				$items .= '<li class="neco-mbar__item is-' . esc_attr( $kind ) . '"><button type="button" class="neco-mbar__btn" data-mbar="' . esc_attr( $kind ) . '"' . $extra . '>' . $icon . $text . '</button></li>';
			}
			++$count;
		}
		if ( ! $count ) {
			return '';
		}
		$search = $has_search ? '<form id="neco-mbar-search" class="neco-mbar__search" role="search" method="get" action="' . esc_url( (string) ( $context['home'] ?? '/' ) ) . '" hidden><label class="screen-reader-text" for="neco-mbar-s">' . esc_html__( 'サイト内を検索', 'wp-neco' ) . '</label><input id="neco-mbar-s" type="search" name="s" placeholder="' . esc_attr__( 'キーワードを入力', 'wp-neco' ) . '"><button type="submit">' . esc_html__( '検索', 'wp-neco' ) . '</button></form>' : '';
		return '<nav class="neco-mbar' . ( $bar['labels'] ? ' has-labels' : ' no-labels' ) . ( $bar['border'] ? ' has-border' : '' ) . '" aria-label="' . esc_attr__( 'スマホ用のナビゲーション', 'wp-neco' ) . '" data-neco-mbar>' . $search . '<ul class="neco-mbar__list" style="--mbar-n:' . (int) $count . '">' . $items . '</ul></nav>';
	}

	/**
	 * The "back to the top" button: shape, mark, size and place.
	 *
	 * @param array<string,mixed> $b footer.backToTop settings.
	 */
	public static function back_to_top( array $b ): string {
		$icons = array(
			'chevron'  => 'up',
			'arrow'    => 'arrow-up',
			'double'   => 'double-up',
			'triangle' => 'tri-up',
		);
		$style = (string) $b['style'];
		$label = '' !== (string) $b['label'] ? (string) $b['label'] : 'PAGE TOP';
		$text  = in_array( $style, array( 'text', 'vertical' ), true ) ? '<span class="neco-hf__top-text">' . esc_html( $label ) . '</span>' : '';
		// Reading progress: a ring around the button (--hf-read, set by the runtime).
		$ring = 'progress' === $style ? '<svg class="neco-hf__top-ring" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="22" pathLength="100"/></svg>' : '';
		return sprintf(
			'<a class="neco-hf__top is-%1$s icon-%2$s size-%3$s pos-%4$s" href="#" aria-label="%5$s">%6$s%7$s%8$s</a>',
			esc_attr( $style ),
			esc_attr( (string) $b['icon'] ),
			esc_attr( (string) $b['size'] ),
			esc_attr( (string) $b['position'] ),
			esc_attr__( 'ページの先頭へ', 'wp-neco' ),
			$ring,
			self::icon( $icons[ (string) $b['icon'] ] ?? 'up' ),
			$text
		);
	}

	/**
	 * Custom properties of an entrance (its start state), read by the keyframes of
	 * header-studio.css: --in-o, --in-t (transform), --in-f (filter), --in-clip / --in-clip-to,
	 * --in-origin, --in-ease, --in-ls and --in-name.
	 *
	 * @param string $name Entrance name.
	 */
	public static function entrance_vars( string $name ): string {
		$spec = HeaderStudioSettings::entrances()[ $name ] ?? null;
		if ( ! $spec ) {
			return '--in-name:none;';
		}
		$safe = static fn( $v ): string => (string) preg_replace( '/[^a-z0-9.,%()\s\-]/i', '', (string) $v );
		$t    = array();
		if ( isset( $spec['rx'] ) || isset( $spec['ry'] ) ) {
			$t[] = 'perspective(800px)';
		}
		if ( isset( $spec['x'] ) || isset( $spec['y'] ) ) {
			$t[] = 'translate(' . $safe( $spec['x'] ?? '0' ) . ',' . $safe( $spec['y'] ?? '0' ) . ')';
		}
		foreach ( array(
			'r'    => 'rotate',
			'rx'   => 'rotateX',
			'ry'   => 'rotateY',
			'skew' => 'skewX',
		) as $key => $fn ) {
			if ( isset( $spec[ $key ] ) ) {
				$t[] = $fn . '(' . $safe( $spec[ $key ] ) . ')';
			}
		}
		if ( isset( $spec['s'] ) || isset( $spec['sx'] ) || isset( $spec['sy'] ) ) {
			$sc  = (float) ( $spec['s'] ?? 1 );
			$t[] = 'scale(' . round( (float) ( $spec['sx'] ?? 1 ) * $sc, 3 ) . ',' . round( (float) ( $spec['sy'] ?? 1 ) * $sc, 3 ) . ')';
		}
		$out  = '--in-name:' . ( isset( $spec['ls'] ) ? 'neco-hs-in-ls' : 'neco-hs-in' ) . ';';
		$out .= '--in-o:' . ( isset( $spec['o'] ) ? (float) $spec['o'] : 1 ) . ';';
		$out .= '--in-t:' . ( $t ? implode( ' ', $t ) : 'none' ) . ';';
		$out .= '--in-f:' . ( isset( $spec['blur'] ) ? 'blur(' . $safe( $spec['blur'] ) . ')' : 'none' ) . ';';
		$out .= '--in-clip:' . ( isset( $spec['clip'] ) ? $safe( $spec['clip'] ) : 'none' ) . ';';
		$out .= '--in-clip-to:' . ( isset( $spec['clipTo'] ) ? $safe( $spec['clipTo'] ) : 'none' ) . ';';
		$out .= '--in-origin:' . ( isset( $spec['origin'] ) ? $safe( $spec['origin'] ) : '50% 50%' ) . ';';
		$out .= '--in-ease:' . ( isset( $spec['ease'] ) ? $safe( $spec['ease'] ) : 'cubic-bezier(.2,.7,.2,1)' ) . ';';
		if ( isset( $spec['ls'] ) ) {
			$out .= '--in-ls:' . $safe( $spec['ls'] ) . ';';
		}
		return $out;
	}

	/**
	 * CSS made from the settings (custom properties and the phone breakpoint).
	 *
	 * @param array<string,mixed> $s Clean settings.
	 */
	public static function css( array $s ): string {
		$h      = $s['header'];
		$f      = $s['footer'];
		$m      = $h['menu'];
		$hero   = $h['hero'];
		$sc     = $h['scroll'];
		$mob    = $h['mobile'];
		$shadow = array(
			'none'   => 'none',
			'soft'   => '0 2px 16px rgba(0,0,0,.08)',
			'strong' => '0 6px 28px rgba(0,0,0,.22)',
		);
		$width  = array(
			'full'    => '100vw',
			'wide'    => 'var(--wp--style--global--wide-size, 1200px)',
			'content' => 'var(--wp--style--global--content-size, 760px)',
		);
		$vars   = array(
			'--hs-bar-h'            => $h['height'] . 'px',
			'--hs-bar-h-sp'         => $h['heightMobile'] . 'px',
			'--hs-bar-h-scrolled'   => $sc['heightScrolled'] . 'px',
			'--hs-pad-x'            => $h['paddingX'] . 'px',
			'--hs-max'              => $width[ $h['width'] ],
			'--hs-bg'               => self::alpha( $h['bg'], $h['bgOpacity'] ),
			'--hs-blur'             => $h['blur'] . 'px',
			'--hs-text'             => self::fallback( $h['text'], 'inherit' ),
			'--hs-over-text'        => self::fallback( $h['overlayText'], '#ffffff' ),
			'--hs-border'           => $h['border'] ? '1px solid ' . self::fallback( $h['borderColor'], 'rgba(0,0,0,.12)' ) : '0 solid transparent',
			'--hs-shadow'           => $shadow[ $h['shadow'] ],
			'--hs-s-bg'             => '' !== $sc['scrolledBg'] ? self::alpha( $sc['scrolledBg'], $sc['scrolledBgOpacity'] ) : 'var(--hs-bg)',
			'--hs-s-text'           => self::fallback( $sc['scrolledText'], 'var(--hs-text)' ),
			'--hs-s-shadow'         => $shadow[ $sc['scrolledShadow'] ],
			'--hs-progress'         => self::fallback( $sc['progressColor'], 'currentColor' ),
			'--hs-logo-w'           => $h['logo']['width'] . 'px',
			'--hs-logo-w-sp'        => $h['logo']['widthMobile'] . 'px',
			'--hs-logo-text'        => $h['logo']['textSize'] . 'px',
			'--hs-menu-size'        => $m['fontSize'] . 'px',
			'--hs-menu-weight'      => (string) $m['weight'],
			'--hs-menu-ls'          => $m['letterSpacing'] . 'em',
			'--hs-menu-gap'         => $m['gap'] . 'px',
			'--hs-menu-bw'          => $m['borderWidth'] . 'px',
			'--hs-menu-radius'      => $m['radius'] . 'px',
			'--hs-menu-hover'       => '' !== $m['hoverColor'] ? $m['hoverColor'] : 'currentColor',
			'--hs-menu-hover-color' => '' !== $m['hoverColor'] ? $m['hoverColor'] : 'var(--wp--preset--color--accent-1, #0f6b5c)',
			'--hs-dd-bg'            => self::fallback( $m['dropdownBg'], '#ffffff' ),
			// Sub menus and the language list: the text stays readable on the chosen background.
			'--hs-dd-text'          => self::readable( self::fallback( $m['dropdownBg'], '#ffffff' ), self::fallback( $m['dropdownText'], '#1e1e1e' ) ),
			'--hs-cta-bg'           => self::fallback( $h['cta']['bg'], 'currentColor' ),
			'--hs-cta-text'         => self::fallback( $h['cta']['color'], 'fill' === $h['cta']['style'] ? '#ffffff' : 'currentColor' ),
			'--hs-cta-radius'       => $h['cta']['radius'] . 'px',
			'--hs-hero-h'           => $hero['height'] . 'vh',
			'--hs-hero-h-front'     => $hero['heightFront'] . 'vh',
			'--hs-hero-h-sp'        => $hero['heightMobile'] . 'vh',
			'--hs-hero-bg'          => self::fallback( 'gradient' === $hero['bgType'] ? $hero['gradient'] : $hero['bgColor'], '#0e4ea3' ),
			'--hs-hero-overlay'     => self::alpha( $hero['overlayColor'], $hero['overlayOpacity'] ),
			'--hs-layer'            => '' !== $hero['layerGradient'] ? $hero['layerGradient'] : 'none',
			'--hs-layer-o'          => (string) ( $hero['layerOpacity'] / 100 ),
			'--hs-pat-c'            => self::fallback( $hero['patternColor'], '#ffffff' ),
			'--hs-pat-o'            => (string) ( $hero['patternOpacity'] / 100 ),
			'--hs-pat-s'            => $hero['patternSize'] . 'px',
			'--hs-pat-w'            => $hero['patternWeight'] . 'px',
			'--hs-title-size'       => $hero['titleSize'] . 'px',
			'--hs-title-size-sp'    => $hero['titleSizeMobile'] . 'px',
			'--hs-title-color'      => self::fallback( $hero['titleColor'], '#ffffff' ),
			'--hs-title-weight'     => (string) $hero['titleWeight'],
			'--hs-title-ls'         => $hero['titleSpacing'] . 'em',
			'--hs-shape-h'          => self::shape_height( $hero['shape'], (int) $hero['shapeHeight'], (bool) $hero['shapeScale'], (int) $hero['shapeScaleMax'] ),
			'--hs-shape-mask'       => self::shape_mask( $hero['shape'], $hero['shapeFlip'], false ),
			'--hs-shape-w'          => self::shape_fit( $hero['shape'], $hero['shapeFlip'], 'var(--hs-shape-h)' )[0],
			'--hs-shape-x'          => self::shape_fit( $hero['shape'], $hero['shapeFlip'], 'var(--hs-shape-h)' )[1],
			'--hs-accent'           => self::fallback( $hero['accent'], 'transparent' ),
			'--hs-accent-w'         => '' !== $hero['accent'] ? $hero['accentWidth'] . 'px' : '0px',
			'--hs-toggle-bg'        => 'none' === $mob['toggleShape'] ? 'transparent' : self::fallback( $mob['toggleBg'], 'transparent' ),
			'--hs-toggle-color'     => self::fallback( $mob['toggleColor'], 'currentColor' ),
			'--hs-toggle-size'      => $mob['toggleSize'] . 'px',
			'--hs-panel-w'          => $mob['panelWidth'] . 'vw',
			'--hs-panel-bg'         => self::alpha( $mob['panelBg'], $mob['panelOpacity'] ),
			'--hs-panel-blur'       => $mob['panelBlur'] . 'px',
			'--hs-panel-text'       => self::fallback( $mob['panelText'], '#ffffff' ),
			'--hs-panel-size'       => $mob['fontSize'] . 'px',
			'--hs-panel-gap'        => $mob['itemGap'] . 'px',
			'--hs-drawer-w'         => $h['drawer']['width'] . 'px',
			'--hs-notice-bg'        => self::fallback( $h['notice']['bg'], '#1e1e1e' ),
			'--hs-notice-text'      => self::fallback( $h['notice']['color'], '#ffffff' ),
		);
		$fvars  = array(
			'--hf-max'        => $width[ $f['width'] ],
			'--hf-pad-y'      => $f['paddingY'] . 'px',
			'--hf-pad-x'      => $h['paddingX'] . 'px',
			'--hf-bg'         => self::fallback( $f['bg'], '#1e1e1e' ),
			'--hf-overlay'    => self::alpha( $f['bg'], $f['overlayOpacity'] ),
			'--hf-text'       => self::fallback( $f['text'], 'inherit' ),
			'--hf-link'       => self::fallback( $f['link'], 'inherit' ),
			'--hf-link-hover' => self::fallback( $f['linkHover'], 'inherit' ),
			'--hf-shape-h'    => self::shape_height( $f['shape'], (int) $f['shapeHeight'], (bool) $f['shapeScale'], (int) $f['shapeScaleMax'] ),
			'--hf-shape-mask' => self::shape_mask( $f['shape'], $f['shapeFlip'], true ),
			'--hf-shape-w'    => self::shape_fit( $f['shape'], $f['shapeFlip'], 'var(--hf-shape-h)' )[0],
			'--hf-shape-x'    => self::shape_fit( $f['shape'], $f['shapeFlip'], 'var(--hf-shape-h)' )[1],
			'--hf-accent'     => self::fallback( $f['shapeAccent'], 'transparent' ),
			'--hf-accent-w'   => '' !== $f['shapeAccent'] ? $f['shapeAccentWidth'] . 'px' : '0px',
			'--hf-logo-w'     => $f['logo']['width'] . 'px',
			'--hf-size'       => $f['fontSize'] . 'px',
			'--hf-title-size' => $f['titleSize'] . 'px',
			'--hf-sns-size'   => $f['snsSize'] . 'px',
			'--hf-top-bg'     => self::fallback( $f['backToTop']['bg'], '#1e1e1e' ),
			'--hf-top-text'   => self::fallback( $f['backToTop']['color'], '#ffffff' ),
		);
		$decl   = static function ( array $values ): string {
			$out = '';
			foreach ( $values as $name => $value ) {
				// Values come from clean settings; strip anything that could end the rule.
				$out .= $name . ':' . str_replace( array( ';', '{', '}', '<' ), '', (string) $value ) . ';';
			}
			return $out;
		};
		$bp     = (int) $mob['breakpoint'];
		$anims  = '.neco-hs .neco-hs__hero-body{' . self::entrance_vars( $hero['titleAnimation'] ) . '--in-dur:' . (int) $hero['titleDuration'] . 'ms}'
			. '.neco-hs .neco-hs__bar{' . self::entrance_vars( $h['barAnimation'] ) . '}'
			. '.neco-hs .neco-hs__pmenu{' . self::entrance_vars( $mob['itemAnimation'] ) . '}'
			. '.neco-hf{' . self::entrance_vars( $f['animation'] ) . '}';
		$mbar   = $f['mobileBar'];
		$bvars  = array(
			'--mbar-h'      => $mbar['height'] . 'px',
			'--mbar-bg'     => self::fallback( $mbar['bg'], '#ffffff' ),
			'--mbar-color'  => self::fallback( $mbar['color'], '#1e1e1e' ),
			'--mbar-accent' => self::fallback( $mbar['accent'], 'var(--mbar-color)' ),
		);
		// The bar shows up to the menu breakpoint; the page, the page-top button and the
		// floating CTA leave room for it.
		$bar_css = ! empty( $mbar['show'] )
			? '.neco-mbar{' . $decl( $bvars ) . '}@media (max-width:' . $bp . 'px){.neco-mbar{display:block}body:has(.neco-mbar){padding-bottom:calc(' . (int) $mbar['height'] . 'px + env(safe-area-inset-bottom,0px))}body:has(.neco-mbar) :is(.neco-hf__top,.wp-block-neco-floating-cta){margin-bottom:calc(' . (int) $mbar['height'] . 'px + env(safe-area-inset-bottom,0px))}}'
			: '';
		// Over a hero block the page starts under the bar: the hero's content moves down by
		// the bar's height (body:has(), so pages without it are not touched).
		$over_css = ! empty( $h['overlayBlockHero'] )
			? 'body:has(.neco-hs.is-overlay-block){--neco-hs-over:' . (int) $h['height'] . 'px}@media (max-width:' . $bp . 'px){body:has(.neco-hs.is-overlay-block){--neco-hs-over:' . (int) $h['heightMobile'] . 'px}}'
			: '';
		return '.neco-hs,.neco-hs__notice{' . $decl( $vars ) . '}.neco-hf{' . $decl( $fvars ) . '}' . $bar_css . $over_css . $anims
			. '@media (max-width:' . $bp . 'px){.neco-hs{--hs-bar-h:var(--hs-bar-h-sp);--hs-logo-w:var(--hs-logo-w-sp);--hs-hero-h:var(--hs-hero-h-sp);--hs-hero-h-front:var(--hs-hero-h-sp);--hs-title-size:var(--hs-title-size-sp)}.neco-hs .neco-hs__nav,.neco-hs .neco-hs__tools{display:none}.neco-hs .neco-hs__toggle{display:inline-flex}.neco-hs .neco-hs__lang-sp{display:block}}'
			. ( 'off' === $h['drawer']['pc']
				? '@media (min-width:' . ( $bp + 1 ) . 'px){.neco-hs .neco-hs__panel{display:none!important}}'
				: '@media (min-width:' . ( $bp + 1 ) . 'px){' . self::DRAWER_CSS . '}' );
	}
}
