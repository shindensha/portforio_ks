<?php
/**
 * Fonts module — フォント (design §7.6, M1: Font Library route and bring-your-own fonts).
 *
 * - Local fonts live in the WordPress Font Library (wp_font_family / wp_font_face); this module
 *   does not keep a second list.
 * - The Google Fonts collection is hidden unless switched on (D-23).
 * - Only the @font-face rules of families the page uses are printed (UsageCollector).
 * - Every family gets a Japanese fallback stack (gothic / mincho / maru / mono).
 * External services (Adobe Fonts) follow in M2.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Fonts;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

/**
 * Fonts module — フォント (design §7.6, M1: Font Library route and bring-your-own fonts).
 */
final class Module extends BaseModule {

	public const OPTION = 'neco_fonts';

	/** Fallback stacks appended to every font family (4 groups). */
	public const FALLBACKS = array(
		'gothic' => '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic UI", Meiryo, sans-serif',
		'mincho' => '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif',
		'maru'   => '"Hiragino Maru Gothic ProN", "BIZ UDGothic", "Noto Sans JP", sans-serif',
		'mono'   => 'ui-monospace, SFMono-Regular, Menlo, Consolas, "BIZ UDGothic", monospace',
	);

	/**
	 * Usage.
	 *
	 * @var UsageCollector
	 */
	private UsageCollector $usage;

	/**
	 * Register the module’s features.
	 */
	public function register(): void {
		$this->usage = new UsageCollector();
		$this->usage->hooks();

		add_action( 'init', array( self::class, 'collections' ), 20 );
		add_filter( 'wp_theme_json_data_theme', array( self::class, 'with_fallbacks' ) );
		add_filter( 'wp_theme_json_data_user', array( self::class, 'with_fallbacks' ) );
		// Adobe Fonts families in the font picker (design §7.6).
		add_filter( 'wp_theme_json_data_theme', array( Sources::class, 'add_families' ), 20 );
		add_action( 'enqueue_block_assets', array( self::class, 'editor_sources' ) );

		// Print only the faces the page uses. Block templates are rendered before wp_head, so
		// the collector already knows every family by then.
		remove_action( 'wp_head', 'wp_print_font_faces', 50 );
		add_action( 'wp_head', array( $this, 'print_font_faces' ), 50 );
		add_action( 'wp_head', array( $this, 'print_sources' ), 51 );

		( new FontsScreen() )->hooks();
	}

	/**
	 * Return the effective settings.
	 *
	 * @return array{google:bool}
	 */
	public static function settings(): array {
		$raw = get_option( self::OPTION, array() );
		return array( 'google' => is_array( $raw ) && ! empty( $raw['google'] ) );
	}

	/**
	 * Hides the Google Fonts collection unless the site chose to use it (D-23).
	 */
	public static function collections(): void {
		if ( ! self::settings()['google'] && function_exists( 'wp_unregister_font_collection' ) ) {
			wp_unregister_font_collection( 'google-fonts' );
		}
	}

	/**
	 * Which fallback group a family belongs to, from its name.
	 *
	 * @param string $family Family.
	 */
	public static function group_of( string $family ): string {
		if ( preg_match( '/mono|code|等幅/i', $family ) ) {
			return 'mono';
		}
		if ( preg_match( '/maru|rounded|丸/i', $family ) ) {
			return 'maru';
		}
		if ( preg_match( '/mincho|明朝|serif(?!.*sans)|antique|song/i', $family ) && ! preg_match( '/sans/i', $family ) ) {
			return 'mincho';
		}
		return 'gothic';
	}

	/**
	 * Appends the fallback stack when a family list does not end with a generic family.
	 *
	 * @param string $value Value to process.
	 */
	public static function with_fallback( string $value ): string {
		$value = trim( $value );
		if ( '' === $value || 0 === strpos( $value, 'var(' ) ) {
			return $value;
		}
		if ( preg_match( '/(^|,)\s*(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+)\s*$/i', $value ) ) {
			return $value;
		}
		return $value . ', ' . self::FALLBACKS[ self::group_of( $value ) ];
	}

	/**
	 * Add fallbacks.
	 *
	 * @param \WP_Theme_JSON_Data $data Data to process.
	 * @return \WP_Theme_JSON_Data
	 */
	public static function with_fallbacks( $data ) {
		if ( ! is_object( $data ) || ! method_exists( $data, 'get_data' ) ) {
			return $data;
		}
		$json     = $data->get_data();
		$families = $json['settings']['typography']['fontFamilies'] ?? null;
		if ( ! is_array( $families ) ) {
			return $data;
		}
		$changed = false;
		// theme.json data arrives either as a plain list or keyed by origin.
		$lists = array_is_list( $families ) ? array( null => $families ) : $families;
		foreach ( $lists as $origin => $list ) {
			if ( ! is_array( $list ) ) {
				continue;
			}
			foreach ( $list as $i => $family ) {
				if ( isset( $family['fontFamily'] ) && is_string( $family['fontFamily'] ) ) {
					$next = self::with_fallback( $family['fontFamily'] );
					if ( $next !== $family['fontFamily'] ) {
						$list[ $i ]['fontFamily'] = $next;
						$changed                  = true;
					}
				}
			}
			$lists[ $origin ] = $list;
		}
		if ( ! $changed ) {
			return $data;
		}
		$json['settings']['typography']['fontFamilies'] = array_is_list( $families ) ? $lists[ null ] : $lists;
		return $data->update_with(
			array(
				'version'  => $json['version'] ?? 3,
				'settings' => array( 'typography' => array( 'fontFamilies' => $json['settings']['typography']['fontFamilies'] ) ),
			)
		);
	}

	/**
	 * Print font faces used by the current page.
	 */
	public function print_font_faces(): void {
		if ( ! class_exists( '\WP_Font_Face_Resolver' ) ) {
			return;
		}
		$fonts = \WP_Font_Face_Resolver::get_fonts_from_theme_json();
		if ( ! $fonts ) {
			return;
		}
		// Classic themes render after wp_head: nothing is known yet, so keep every face.
		if ( wp_is_block_theme() ) {
			$used  = $this->usage->used_family_names();
			$fonts = array_values(
				array_filter(
					$fonts,
					static function ( $faces ) use ( $used ): bool {
						$name = is_array( $faces ) && isset( $faces[0]['font-family'] ) ? strtolower( trim( (string) $faces[0]['font-family'], "\"' " ) ) : '';
						return '' !== $name && isset( $used[ $name ] );
					}
				)
			);
		}
		if ( $fonts ) {
			wp_print_font_faces( $fonts );
		}
	}

	/**
	 * Adobe Fonts project stylesheets for the families this page uses (official embed).
	 */
	public function print_sources(): void {
		$used = wp_is_block_theme() ? $this->usage->used_family_names() : array_fill_keys( array_column( array_merge( ...array_map( static fn( $s ) => $s['families'], Sources::all() ) ), 'cssFamily' ), true );
		foreach ( Sources::needed( $used ) as $url ) {
			printf( "<link rel=\"preconnect\" href=\"https://use.typekit.net\" crossorigin>\n<link rel=\"stylesheet\" href=\"%s\">\n", esc_url( $url ) ); // phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedStylesheet -- printed only when used, after the page has been rendered.
		}
	}

	/**
	 * In the editor canvas every enabled project is available, so the fonts can be chosen.
	 */
	public static function editor_sources(): void {
		if ( ! is_admin() ) {
			return;
		}
		foreach ( Sources::all() as $source ) {
			if ( $source['enabled'] ) {
				wp_enqueue_style( 'neco-' . $source['id'], Sources::stylesheet( $source['projectId'] ), array(), null ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- Adobe controls the version.
			}
		}
	}
}
