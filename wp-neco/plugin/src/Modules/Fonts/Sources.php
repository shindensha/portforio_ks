<?php
/**
 * External font services (design §7.6, D-26): Adobe Fonts first.
 *
 * Option neco_font_sources: [ { id, provider: "adobe", projectId, families: [ { name, cssFamily,
 * weights } ], enabled, always } ]
 *
 * - The families are offered in the editor like other fonts (theme.json font families with a
 *   Japanese fallback stack). Their slug is "adobe-{cssFamily}".
 * - Adobe's official embed (the project stylesheet on use.typekit.net) is printed only on pages
 *   that use one of the project's families (or on every page when "always" is chosen). The files
 *   are never downloaded or re-hosted. The whole project is loaded, as Adobe serves it.
 * - The family list is read from the project stylesheet when the project is added (SafeHttp,
 *   module "fonts", host use.typekit.net); it can be refreshed from the screen.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Fonts;

use WPNeco\Plugin;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * External font sources and the Adobe Fonts adapter.
 */
final class Sources {

	public const OPTION = 'neco_font_sources';
	public const HOST   = 'use.typekit.net';

	/**
	 * Stored sources, cleaned.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function all(): array {
		$raw = get_option( self::OPTION, array() );
		$out = array();
		foreach ( is_array( $raw ) ? $raw : array() as $source ) {
			$clean = self::clean( $source );
			if ( $clean ) {
				$out[] = $clean;
			}
		}
		return $out;
	}

	/**
	 * Clean one source.
	 *
	 * @param mixed $source Raw source.
	 * @return array<string,mixed>|null
	 */
	public static function clean( $source ): ?array {
		if ( ! is_array( $source ) || 'adobe' !== ( $source['provider'] ?? '' ) || ! self::valid_project( (string) ( $source['projectId'] ?? '' ) ) ) {
			return null;
		}
		$families = array();
		foreach ( (array) ( $source['families'] ?? array() ) as $family ) {
			$css = is_array( $family ) ? strtolower( (string) ( $family['cssFamily'] ?? '' ) ) : '';
			if ( ! preg_match( '/^[a-z0-9][a-z0-9-]{0,80}$/', $css ) ) {
				continue;
			}
			$weights    = array_values( array_unique( array_filter( array_map( 'intval', (array) ( $family['weights'] ?? array() ) ), static fn( $w ) => $w >= 100 && $w <= 900 ) ) );
			$families[] = array(
				'name'      => sanitize_text_field( (string) ( $family['name'] ?? $css ) ),
				'cssFamily' => $css,
				'weights'   => $weights ? $weights : array( 400 ),
				'group'     => in_array( $family['group'] ?? '', array_keys( Module::FALLBACKS ), true ) ? (string) $family['group'] : Module::group_of( $css ),
			);
		}
		return array(
			'id'        => 'adobe-' . strtolower( (string) $source['projectId'] ),
			'provider'  => 'adobe',
			'projectId' => strtolower( (string) $source['projectId'] ),
			'families'  => $families,
			'enabled'   => ! empty( $source['enabled'] ),
			'always'    => ! empty( $source['always'] ),
		);
	}

	/**
	 * Adobe Fonts project (kit) ids: letters and digits.
	 *
	 * @param string $id Project id.
	 */
	public static function valid_project( string $id ): bool {
		return (bool) preg_match( '/^[a-z0-9]{5,12}$/i', $id );
	}

	/**
	 * Stylesheet URL of a project.
	 *
	 * @param string $project Project id.
	 */
	public static function stylesheet( string $project ): string {
		return 'https://' . self::HOST . '/' . strtolower( $project ) . '.css';
	}

	/**
	 * Families declared in a project stylesheet (@font-face font-family / font-weight).
	 *
	 * @param string $css Project stylesheet.
	 * @return array<int,array{name:string,cssFamily:string,weights:int[]}>
	 */
	public static function parse( string $css ): array {
		$found = array();
		if ( preg_match_all( '/@font-face\s*\{([^}]*)\}/i', $css, $faces ) ) {
			foreach ( $faces[1] as $body ) {
				if ( ! preg_match( '/font-family\s*:\s*["\']?([a-z0-9-]+)["\']?/i', $body, $family ) ) {
					continue;
				}
				$name                      = strtolower( $family[1] );
				$weight                    = preg_match( '/font-weight\s*:\s*(\d{3})/i', $body, $w ) ? (int) $w[1] : 400;
				$found[ $name ][ $weight ] = true;
			}
		}
		$out = array();
		foreach ( $found as $name => $weights ) {
			$list = array_keys( $weights );
			sort( $list );
			$out[] = array(
				'name'      => ucwords( str_replace( '-', ' ', $name ) ),
				'cssFamily' => $name,
				'weights'   => $list,
			);
		}
		return $out;
	}

	/**
	 * Fetch the family list of a project.
	 *
	 * @param string $project Project id.
	 * @return array<int,array<string,mixed>>|WP_Error
	 */
	public static function fetch( string $project ) {
		if ( ! self::valid_project( $project ) ) {
			return new WP_Error( 'neco_fonts_project', __( 'プロジェクト ID の形式が正しくありません（英数字）。', 'wp-neco' ) );
		}
		$response = Plugin::instance()->http()->request(
			'fonts',
			'GET',
			self::stylesheet( $project ),
			array(
				'timeout'   => 10,
				'max_bytes' => 512 * KB_IN_BYTES,
			)
		);
		if ( is_wp_error( $response ) ) {
			return $response;
		}
		if ( $response['status'] >= 400 ) {
			return new WP_Error( 'neco_fonts_project', __( 'プロジェクトが見つかりません。Adobe Fonts の Web プロジェクトの ID を確認してください。', 'wp-neco' ) );
		}
		$families = self::parse( (string) $response['body'] );
		if ( ! $families ) {
			return new WP_Error( 'neco_fonts_empty', __( 'プロジェクトに書体が見つかりません。Adobe Fonts でプロジェクトに書体を追加し、このサイトのドメインを登録してください。', 'wp-neco' ) );
		}
		return $families;
	}

	/**
	 * Save the list of sources.
	 *
	 * @param array<int,array<string,mixed>> $sources Sources.
	 */
	public static function save( array $sources ): void {
		update_option( self::OPTION, array_values( array_filter( array_map( array( self::class, 'clean' ), $sources ) ) ), true );
	}

	/**
	 * Theme-level font families for the enabled projects (shown in the editor's font picker).
	 *
	 * @return array<int,array{name:string,slug:string,fontFamily:string}>
	 */
	public static function theme_families(): array {
		$out = array();
		foreach ( self::all() as $source ) {
			if ( ! $source['enabled'] ) {
				continue;
			}
			foreach ( $source['families'] as $family ) {
				$out[] = array(
					'name'       => $family['name'] . '（Adobe Fonts）',
					'slug'       => 'adobe-' . $family['cssFamily'],
					'fontFamily' => '"' . $family['cssFamily'] . '", ' . Module::FALLBACKS[ $family['group'] ],
				);
			}
		}
		return $out;
	}

	/**
	 * Add the families to the theme data (as theme fonts, so the user's choices stay separate).
	 *
	 * @param \WP_Theme_JSON_Data $data Theme JSON data.
	 * @return \WP_Theme_JSON_Data
	 */
	public static function add_families( $data ) {
		$families = self::theme_families();
		if ( ! $families || ! is_object( $data ) || ! method_exists( $data, 'update_with' ) ) {
			return $data;
		}
		$json     = $data->get_data();
		$existing = (array) ( $json['settings']['typography']['fontFamilies'] ?? array() );
		$list     = array_is_list( $existing ) ? $existing : (array) ( $existing['theme'] ?? array() );
		$slugs    = array_column( $list, 'slug' );
		foreach ( $families as $family ) {
			if ( ! in_array( $family['slug'], $slugs, true ) ) {
				$list[] = $family;
			}
		}
		return $data->update_with(
			array(
				'version'  => $json['version'] ?? 3,
				'settings' => array( 'typography' => array( 'fontFamilies' => $list ) ),
			)
		);
	}

	/**
	 * Stylesheets needed on this page: projects with a used family (or "always").
	 *
	 * @param array<string,true> $used Lower-case first family names used on the page.
	 * @return string[] URLs.
	 */
	public static function needed( array $used ): array {
		$urls = array();
		foreach ( self::all() as $source ) {
			if ( ! $source['enabled'] ) {
				continue;
			}
			$hit = $source['always'] || array_intersect( array_column( $source['families'], 'cssFamily' ), array_keys( $used ) );
			if ( $hit ) {
				$urls[] = self::stylesheet( $source['projectId'] );
			}
		}
		return $urls;
	}
}
