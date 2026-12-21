<?php
/**
 * ヘッダー・フッタースタジオ — the settings: defaults (plugin/data/header-studio-defaults.json),
 * presets and cleaning. Every value printed later comes from clean().
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

defined( 'ABSPATH' ) || exit;

/**
 * Settings of the header / footer studio.
 */
final class HeaderStudioSettings {

	public const OPTION = 'neco_header_studio';

	/** Allowed values of choice settings, by path. */
	public const ENUMS = array(
		'header.layout'                => array( 'logo-left', 'logo-center', 'logo-right', 'logo-center-stack' ),
		'header.width'                 => array( 'full', 'wide', 'content' ),
		'footer.width'                 => array( 'full', 'wide', 'content' ),
		'header.shadow'                => array( 'none', 'soft', 'strong' ),
		'header.scroll.scrolledShadow' => array( 'none', 'soft', 'strong' ),
		'header.logo.source'           => array( 'site', 'custom', 'text' ),
		'header.logo.tone'             => array( 'original', 'white', 'black' ),
		'header.logo.toneOverlay'      => array( 'original', 'white', 'black' ),
		'footer.logo.tone'             => array( 'original', 'white', 'black' ),
		'header.menu.position'         => array( 'right', 'left', 'center' ),
		'header.menu.separator'        => array( 'none', 'line', 'slash', 'dot' ),
		'footer.separator'             => array( 'none', 'line', 'slash', 'dot' ),
		'header.menu.shape'            => array( 'none', 'underline', 'box', 'pill' ),
		'header.menu.hover'            => array( 'none', 'underline', 'underline-center', 'overline', 'fade', 'color', 'lift', 'fill', 'box', 'flip' ),
		'header.menu.dropdown'         => array( 'fade', 'slide', 'scale' ),
		'header.cta.style'             => array( 'fill', 'outline', 'text' ),
		'header.langStyle'             => array( 'code', 'name', 'dropdown', 'globe' ),
		'header.searchStyle'           => array( 'field', 'icon' ),
		'header.langUntranslated'      => array( 'home', 'hide' ),
		'header.hero.show'             => array( 'all', 'pages', 'front', 'none' ),
		'header.hero.bgType'           => array( 'color', 'gradient', 'image' ),
		'header.hero.imageEffect'      => array( 'none', 'zoom-out', 'kenburns' ),
		'header.hero.imageFilter'      => array( 'none', 'mono', 'sepia', 'soft', 'vivid', 'light' ),
		'header.hero.pattern'          => array( 'none', 'dots', 'stripes', 'cross', 'grid', 'lines-h', 'lines-v', 'check' ),
		'header.hero.titleAlign'       => array( 'left', 'center', 'right' ),
		'header.hero.titleVAlign'      => array( 'top', 'center', 'bottom' ),
		'header.hero.scrollEffect'     => array( 'none', 'parallax', 'fade', 'zoom', 'blur' ),
		'header.hero.breadcrumbsAlign' => array( 'left', 'center', 'right' ),
		'header.scroll.mode'           => array( 'static', 'sticky', 'smart', 'hide' ),
		'header.scroll.hideAnimation'  => array( 'slide', 'fade', 'slide-fade', 'scale' ),
		'header.mobile.toggleStyle'    => array( 'lines', 'lines-short', 'dots', 'text' ),
		'header.mobile.toggleShape'    => array( 'square', 'round', 'none' ),
		'header.mobile.panel'          => array( 'slide-right', 'slide-left', 'slide-down', 'fade', 'circle', 'scale' ),
		'header.mobile.align'          => array( 'left', 'center' ),
		'header.mobile.cover'          => array( 'content', 'dim', 'full' ),
		'header.drawer.pc'             => array( 'off', 'button', 'replace' ),
		'header.drawer.side'           => array( 'right', 'left' ),
		'footer.layout'                => array( 'columns', 'center', 'simple' ),
		'footer.menuDisplay'           => array( 'columns', 'row', 'list' ),
		'footer.menuAlign'             => array( 'left', 'center', 'right' ),
		'footer.hover'                 => array( 'none', 'underline', 'slide', 'color', 'fade' ),
		'footer.snsShape'              => array( 'circle', 'square', 'none' ),
		'footer.backToTop.style'       => array( 'circle', 'square', 'rounded', 'text', 'outline-circle', 'outline-square', 'plain', 'vertical', 'progress' ),
		'footer.backToTop.icon'        => array( 'chevron', 'arrow', 'double', 'triangle' ),
		'footer.backToTop.size'        => array( 's', 'm', 'l' ),
		'footer.backToTop.position'    => array( 'right', 'left', 'center' ),
	);

	/** Number ranges, by path. */
	public const RANGES = array(
		'header.height'                   => array( 40, 240 ),
		'header.heightMobile'             => array( 40, 160 ),
		'header.paddingX'                 => array( 0, 120 ),
		'header.bgOpacity'                => array( 0, 100 ),
		'header.blur'                     => array( 0, 40 ),
		'header.logo.width'               => array( 20, 600 ),
		'header.logo.widthMobile'         => array( 20, 400 ),
		'header.logo.textSize'            => array( 10, 60 ),
		'header.menu.fontSize'            => array( 10, 32 ),
		'header.menu.weight'              => array( 100, 900 ),
		'header.menu.letterSpacing'       => array( 0, 0.5 ),
		'header.menu.gap'                 => array( 0, 80 ),
		'header.menu.borderWidth'         => array( 0, 6 ),
		'header.menu.radius'              => array( 0, 999 ),
		'header.cta.radius'               => array( 0, 999 ),
		'header.hero.height'              => array( 10, 100 ),
		'header.hero.heightFront'         => array( 10, 100 ),
		'header.hero.heightMobile'        => array( 10, 100 ),
		'header.hero.overlayOpacity'      => array( 0, 100 ),
		'header.hero.layerOpacity'        => array( 0, 100 ),
		'header.hero.patternOpacity'      => array( 0, 100 ),
		'header.hero.patternSize'         => array( 4, 80 ),
		'header.hero.patternWeight'       => array( 1, 20 ),
		'header.hero.titleSize'           => array( 14, 120 ),
		'header.hero.titleSizeMobile'     => array( 12, 80 ),
		'header.hero.titleWeight'         => array( 100, 900 ),
		'header.hero.titleSpacing'        => array( 0, 0.5 ),
		'header.hero.titleDuration'       => array( 200, 4000 ),
		'header.hero.shapeHeight'         => array( 0, 240 ),
		'header.hero.shapeScaleMax'       => array( 100, 300 ),
		'footer.shapeScaleMax'            => array( 100, 300 ),
		'header.hero.accentWidth'         => array( 0, 60 ),
		'footer.shapeAccentWidth'         => array( 0, 60 ),
		'header.scroll.heightScrolled'    => array( 40, 200 ),
		'header.scroll.solidAfter'        => array( 0, 1000 ),
		'header.scroll.scrolledBgOpacity' => array( 0, 100 ),
		'header.mobile.breakpoint'        => array( 480, 1440 ),
		'header.mobile.toggleSize'        => array( 32, 80 ),
		'header.mobile.panelWidth'        => array( 50, 100 ),
		'header.mobile.panelOpacity'      => array( 0, 100 ),
		'header.mobile.panelBlur'         => array( 0, 40 ),
		'header.mobile.fontSize'          => array( 12, 40 ),
		'header.mobile.itemGap'           => array( 0, 48 ),
		'header.drawer.width'             => array( 260, 640 ),
		'footer.paddingY'                 => array( 0, 200 ),
		'footer.overlayOpacity'           => array( 0, 100 ),
		'footer.shapeHeight'              => array( 0, 240 ),
		'footer.logo.width'               => array( 20, 500 ),
		'footer.fontSize'                 => array( 10, 24 ),
		'footer.titleSize'                => array( 10, 24 ),
		'footer.snsSize'                  => array( 24, 64 ),
		'footer.mobileBar.height'         => array( 48, 88 ),
	);

	/** スマホ下部の固定バー: what a button does, and its icon. */
	public const BAR_KINDS = array( 'link', 'menu', 'search', 'toc', 'top' );
	public const BAR_ICONS = array( 'home', 'menu', 'search', 'toc', 'up', 'phone', 'mail', 'chat', 'cart', 'user', 'calendar', 'map', 'star', 'info' );
	public const BAR_MAX   = 5;

	/** Settings that take an entrance of data/header-studio-entrances.json (or "none"). */
	public const ANIMS = array( 'header.barAnimation', 'header.hero.titleAnimation', 'header.mobile.itemAnimation', 'footer.animation' );

	/** Old names of entrances (earlier versions of the studio). */
	private const OLD_ANIMS = array(
		'zoom'    => 'zoom-in',
		'stagger' => 'fade-up',
	);

	/** Settings that take an edge shape of data/shapes.json (or "none"). */
	public const SHAPE_PATHS = array( 'header.hero.shape', 'footer.shape' );

	public const SNS = array( 'x', 'instagram', 'facebook', 'youtube', 'line', 'tiktok', 'note', 'github', 'linkedin', 'rss' );

	/** Keys whose value is a URL. */
	private const URLS = array( 'url', 'image', 'bgImage', 'overlayUrl' );

	/** Keys whose value is free text (one line / several lines). "text" is a color except in the notice. */
	private const TEXTS     = array( 'label', 'title', 'frontTitle', 'frontSubtitle', 'copyright' );
	private const TEXTAREAS = array( 'about', 'note' );

	/**
	 * Defaults.
	 *
	 * @return array<string,mixed>
	 */
	public static function defaults(): array {
		static $defaults = null;
		if ( null === $defaults ) {
			$file     = dirname( __DIR__, 3 ) . '/data/header-studio-defaults.json';
			$data     = is_readable( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
			$defaults = is_array( $data ) ? $data : array();
		}
		return $defaults;
	}

	/**
	 * Presets (each a partial settings tree laid over the defaults).
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function presets(): array {
		$file = dirname( __DIR__, 3 ) . '/data/header-studio-presets.json';
		$data = is_readable( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
		return is_array( $data['presets'] ?? null ) ? $data['presets'] : array();
	}

	/**
	 * Entrances (name → start state), from the standard editor's table.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function entrances(): array {
		static $list = null;
		if ( null === $list ) {
			$file = dirname( __DIR__, 3 ) . '/data/header-studio-entrances.json';
			$data = is_readable( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
			$list = array();
			foreach ( (array) ( $data['entrances'] ?? array() ) as $entry ) {
				if ( is_array( $entry ) && isset( $entry['name'] ) ) {
					$list[ (string) $entry['name'] ] = $entry;
				}
			}
		}
		return $list;
	}

	/**
	 * Edge shapes (name → label and paths), see tools/gen-shapes.mjs.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function shapes(): array {
		static $list = null;
		if ( null === $list ) {
			$file = dirname( __DIR__, 3 ) . '/data/shapes.json';
			$data = is_readable( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
			$list = array();
			foreach ( (array) ( $data['shapes'] ?? array() ) as $shape ) {
				if ( is_array( $shape ) && isset( $shape['name'], $shape['paths'] ) ) {
					$list[ (string) $shape['name'] ] = $shape;
				}
			}
		}
		return $list;
	}

	/**
	 * Saved settings (clean).
	 *
	 * @return array<string,mixed>
	 */
	public static function get(): array {
		$raw = function_exists( 'get_option' ) ? get_option( self::OPTION, array() ) : array();
		return self::clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * A CSS color (hex, rgb/hsl, a theme variable, a name) or "".
	 *
	 * @param mixed $value Value.
	 */
	public static function color( $value ): string {
		$value = trim( (string) $value );
		return preg_match( '/^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s\/deg]+\)|var\(--[a-z0-9-]+\)|[a-z]{3,20})$/i', $value ) ? $value : '';
	}

	/**
	 * A CSS gradient without urls or breaking characters, or "".
	 *
	 * @param mixed $value Value.
	 */
	public static function gradient( $value ): string {
		$value = trim( (string) $value );
		if ( strlen( $value ) > 400 || ! preg_match( '/^(repeating-)?(linear|radial|conic)-gradient\(/i', $value ) || preg_match( '/url\s*\(|[;{}<>"\\\\]|expression/i', $value ) ) {
			return '';
		}
		return $value;
	}

	/**
	 * Clean settings: the defaults' shape, with every value checked.
	 *
	 * @param array<string,mixed> $raw Untrusted settings.
	 * @return array<string,mixed>
	 */
	public static function clean( array $raw ): array {
		// Earlier versions: "stagger" was a kind of entrance, now it is a switch beside it.
		if ( 'stagger' === ( $raw['footer']['animation'] ?? null ) && ! isset( $raw['footer']['stagger'] ) ) {
			$raw['footer']['stagger'] = true;
		}
		if ( 'fade' === ( $raw['header']['mobile']['itemAnimation'] ?? null ) && ! isset( $raw['header']['mobile']['itemStagger'] ) ) {
			$raw['header']['mobile']['itemStagger'] = false;
		}
		$out        = self::node( self::defaults(), $raw, '' );
		$out['v']   = 1;
		$out['sns'] = self::sns( $raw['sns'] ?? self::defaults()['sns'] ?? array() );
		return $out;
	}

	/**
	 * Clean one branch of the settings against its default.
	 *
	 * @param mixed  $fallback Default value (decides the type).
	 * @param mixed  $raw     Untrusted value.
	 * @param string $path    Dotted path.
	 * @return mixed
	 */
	private static function node( $fallback, $raw, string $path ) {
		$key = (string) substr( (string) strrchr( '.' . $path, '.' ), 1 );
		if ( 'items' === $key ) {
			return self::items( is_array( $raw ) ? $raw : $fallback );
		}
		if ( 'tabs' === $key ) {
			return self::tabs( is_array( $raw ) ? $raw : $fallback );
		}
		if ( 'groups' === $key ) {
			$groups = array();
			foreach ( array_slice( is_array( $raw ) ? $raw : $fallback, 0, 6 ) as $group ) {
				if ( is_array( $group ) ) {
					$groups[] = array(
						'title' => mb_substr( sanitize_text_field( (string) ( $group['title'] ?? '' ) ), 0, 60 ),
						'items' => self::items( is_array( $group['items'] ?? null ) ? $group['items'] : array() ),
					);
				}
			}
			return $groups;
		}
		if ( is_array( $fallback ) ) {
			$out = array();
			foreach ( $fallback as $k => $value ) {
				$out[ $k ] = self::node( $value, is_array( $raw ) && array_key_exists( $k, $raw ) ? $raw[ $k ] : $value, '' === $path ? (string) $k : $path . '.' . $k );
			}
			return $out;
		}
		if ( is_bool( $fallback ) ) {
			if ( null === $raw ) {
				return $fallback;
			}
			return in_array( $raw, array( true, 1, '1', 'true', 'on' ), true );
		}
		if ( is_int( $fallback ) || is_float( $fallback ) ) {
			if ( ! is_numeric( $raw ) ) {
				return $fallback;
			}
			[ $min, $max ] = self::RANGES[ $path ] ?? array( -100000, 100000 );
			$value         = max( $min, min( $max, (float) $raw ) );
			return is_int( $fallback ) && is_int( $max ) ? (int) round( $value ) : round( $value, 3 );
		}
		$raw = is_scalar( $raw ) ? (string) $raw : (string) $fallback;
		if ( in_array( $path, self::SHAPE_PATHS, true ) ) {
			return 'none' === $raw || isset( self::shapes()[ $raw ] ) ? $raw : (string) $fallback;
		}
		if ( in_array( $path, self::ANIMS, true ) ) {
			$raw = self::OLD_ANIMS[ $raw ] ?? $raw;
			return 'none' === $raw || isset( self::entrances()[ $raw ] ) ? $raw : (string) $fallback;
		}
		if ( isset( self::ENUMS[ $path ] ) ) {
			return in_array( $raw, self::ENUMS[ $path ], true ) ? $raw : (string) $fallback;
		}
		if ( 'gradient' === $key ) {
			$clean = self::gradient( $raw );
			return '' !== $clean ? $clean : (string) $fallback;
		}
		if ( 'layerGradient' === $key ) {
			// An optional layer: empty turns it off.
			return self::gradient( $raw );
		}
		if ( in_array( $key, self::URLS, true ) ) {
			return esc_url_raw( $raw );
		}
		if ( 'header.drawer.tel.number' === $path ) {
			// A phone number: digits and the usual separators only (it also becomes a tel: link).
			return mb_substr( trim( (string) preg_replace( '/[^0-9+\-() ]/', '', $raw ) ), 0, 30 );
		}
		if ( in_array( $key, self::TEXTAREAS, true ) ) {
			return mb_substr( sanitize_textarea_field( $raw ), 0, 600 );
		}
		if ( in_array( $key, self::TEXTS, true ) || 'header.notice.text' === $path ) {
			return mb_substr( sanitize_text_field( $raw ), 0, 200 );
		}
		// Colors: defaults that are colors, and the optional hover color.
		if ( '' === $raw ) {
			return '';
		}
		return self::color( $raw );
	}

	/**
	 * Menu items (one level of children).
	 *
	 * @param array<int,mixed> $raw   Untrusted items.
	 * @param int              $depth Depth (0 = top).
	 * @return array<int,array<string,mixed>>
	 */
	public static function items( array $raw, int $depth = 0 ): array {
		$out = array();
		foreach ( array_slice( $raw, 0, $depth ? 20 : 40 ) as $item ) {
			if ( ! is_array( $item ) ) {
				continue;
			}
			$label = mb_substr( sanitize_text_field( (string) ( $item['label'] ?? '' ) ), 0, 80 );
			if ( '' === $label ) {
				continue;
			}
			$out[] = array(
				'label'    => $label,
				'url'      => esc_url_raw( (string) ( $item['url'] ?? '' ) ),
				'lang'     => sanitize_key( (string) ( $item['lang'] ?? '' ) ),
				// Where the item shows: everywhere, only in the PC menu, or only in the phone menu.
				'show'     => in_array( $item['show'] ?? '', array( 'pc', 'sp' ), true ) ? (string) $item['show'] : 'all',
				'children' => $depth ? array() : self::items( is_array( $item['children'] ?? null ) ? $item['children'] : array(), 1 ),
			);
		}
		return $out;
	}

	/**
	 * Buttons of the smartphone bottom bar (up to five).
	 *
	 * @param array<int,mixed> $raw Untrusted buttons.
	 * @return array<int,array{kind:string,icon:string,label:string,url:string}>
	 */
	public static function tabs( array $raw ): array {
		$out = array();
		foreach ( $raw as $tab ) {
			if ( ! is_array( $tab ) || count( $out ) >= self::BAR_MAX ) {
				continue;
			}
			$kind = in_array( $tab['kind'] ?? '', self::BAR_KINDS, true ) ? (string) $tab['kind'] : 'link';
			$url  = 'link' === $kind ? esc_url_raw( (string) ( $tab['url'] ?? '' ), array( 'http', 'https', 'tel', 'mailto' ) ) : '';
			// A link without an address does nothing; it is left out.
			if ( 'link' === $kind && '' === $url ) {
				continue;
			}
			$out[] = array(
				'kind'  => $kind,
				'icon'  => in_array( $tab['icon'] ?? '', self::BAR_ICONS, true ) ? (string) $tab['icon'] : 'home',
				'label' => mb_substr( sanitize_text_field( (string) ( $tab['label'] ?? '' ) ), 0, 20 ),
				'url'   => $url,
			);
		}
		return $out;
	}

	/**
	 * SNS links.
	 *
	 * @param mixed $raw Untrusted list.
	 * @return array<int,array{service:string,url:string}>
	 */
	public static function sns( $raw ): array {
		$out = array();
		foreach ( array_slice( is_array( $raw ) ? $raw : array(), 0, 12 ) as $item ) {
			if ( is_array( $item ) && in_array( $item['service'] ?? '', self::SNS, true ) ) {
				$out[] = array(
					'service' => (string) $item['service'],
					'url'     => esc_url_raw( (string) ( $item['url'] ?? '' ) ),
				);
			}
		}
		return $out;
	}
}
