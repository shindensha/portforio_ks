<?php
/**
 * The site's body and heading typefaces, chosen on "WP-NECO → フォント" (the same global style
 * values as デザインスタジオ → 文字). A family installed in the WordPress font library but not
 * activated yet is activated when it is chosen, so nothing has to be done in the Site Editor.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Fonts;

defined( 'ABSPATH' ) || exit;

/**
 * Site typefaces.
 */
final class SiteFonts {

	public const ACTION = 'neco_site_fonts';

	/**
	 * A slug of a font family preset.
	 *
	 * @param mixed $value Value.
	 */
	public static function slug( $value ): string {
		$value = (string) $value;
		if ( preg_match( '/^var:preset\|font-family\|([a-z0-9-]+)$/', $value, $m ) || preg_match( '/^var\(--wp--preset--font-family--([a-z0-9-]+)\)$/', $value, $m ) ) {
			return $m[1];
		}
		return '';
	}

	/**
	 * The theme.json entry of a font library family (post contents of wp_font_family and its
	 * wp_font_face children).
	 *
	 * @param array<string,mixed>            $family Family settings (name, slug, fontFamily).
	 * @param array<int,array<string,mixed>> $faces  Face settings.
	 * @return array<string,mixed>
	 */
	public static function entry( array $family, array $faces ): array {
		$entry = array(
			'name'       => (string) ( $family['name'] ?? $family['slug'] ?? '' ),
			'slug'       => sanitize_key( (string) ( $family['slug'] ?? '' ) ),
			'fontFamily' => (string) ( $family['fontFamily'] ?? '' ),
		);
		$list  = array();
		foreach ( $faces as $face ) {
			if ( is_array( $face ) && ! empty( $face['src'] ) ) {
				$list[] = $face;
			}
		}
		if ( $list ) {
			$entry['fontFace'] = $list;
		}
		return $entry;
	}

	/**
	 * The user's global styles with the chosen typefaces (and newly activated families).
	 *
	 * @param array<string,mixed>            $json     User global styles (theme.json shape).
	 * @param string                         $body     Body family slug ('' = the theme's).
	 * @param string                         $heading  Heading family slug ('' = the theme's).
	 * @param array<int,array<string,mixed>> $activate Entries to add to the custom families.
	 * @return array<string,mixed>
	 */
	public static function apply( array $json, string $body, string $heading, array $activate ): array {
		$json['version']                     = $json['version'] ?? 3;
		$json['isGlobalStylesUserThemeJSON'] = true;
		$custom                              = (array) ( $json['settings']['typography']['fontFamilies']['custom'] ?? array() );
		$known                               = array_column( $custom, 'slug' );
		foreach ( $activate as $entry ) {
			if ( '' !== ( $entry['slug'] ?? '' ) && ! in_array( $entry['slug'], $known, true ) ) {
				$custom[] = $entry;
				$known[]  = $entry['slug'];
			}
		}
		if ( $custom ) {
			$json['settings']['typography']['fontFamilies']['custom'] = array_values( $custom );
		}
		$set = static function ( array &$node, array $path, string $slug ): void {
			$ref = &$node;
			foreach ( array_slice( $path, 0, -1 ) as $key ) {
				if ( ! isset( $ref[ $key ] ) || ! is_array( $ref[ $key ] ) ) {
					$ref[ $key ] = array();
				}
				$ref = &$ref[ $key ];
			}
			$last = end( $path );
			if ( '' === $slug ) {
				unset( $ref[ $last ] );
			} else {
				$ref[ $last ] = 'var:preset|font-family|' . $slug;
			}
		};
		$set( $json, array( 'styles', 'typography', 'fontFamily' ), $body );
		$set( $json, array( 'styles', 'elements', 'heading', 'typography', 'fontFamily' ), $heading );
		return $json;
	}

	/**
	 * Families to choose from: active ones (theme, font library, WordPress) and font library
	 * families that are installed but not active yet.
	 *
	 * @return array<int,array{slug:string,name:string,fontFamily:string,active:bool,post:int}>
	 */
	public static function choices(): array {
		$out    = array();
		$active = function_exists( 'wp_get_global_settings' ) ? (array) wp_get_global_settings( array( 'typography', 'fontFamilies' ) ) : array();
		foreach ( $active as $list ) {
			foreach ( (array) $list as $family ) {
				if ( is_array( $family ) && ! empty( $family['slug'] ) && ! isset( $out[ $family['slug'] ] ) ) {
					$out[ $family['slug'] ] = array(
						'slug'       => (string) $family['slug'],
						'name'       => (string) ( $family['name'] ?? $family['slug'] ),
						'fontFamily' => (string) ( $family['fontFamily'] ?? '' ),
						'active'     => true,
						'post'       => 0,
					);
				}
			}
		}
		if ( post_type_exists( 'wp_font_family' ) ) {
			foreach ( get_posts(
				array(
					'post_type'      => 'wp_font_family',
					'posts_per_page' => 100,
					'post_status'    => 'publish',
				)
			) as $post ) {
				$data = json_decode( (string) $post->post_content, true );
				$slug = (string) ( $post->post_name ? $post->post_name : ( $data['slug'] ?? '' ) );
				if ( '' === $slug || isset( $out[ $slug ] ) ) {
					continue;
				}
				$out[ $slug ] = array(
					'slug'       => $slug,
					'name'       => (string) ( $post->post_title ? $post->post_title : $slug ),
					'fontFamily' => (string) ( $data['fontFamily'] ?? '' ),
					'active'     => false,
					'post'       => (int) $post->ID,
				);
			}
		}
		return array_values( $out );
	}

	/**
	 * The body and heading slugs set in the user's global styles.
	 *
	 * @return array{body:string,heading:string}
	 */
	public static function current(): array {
		$json = self::user_json();
		return array(
			'body'    => self::slug( $json['styles']['typography']['fontFamily'] ?? '' ),
			'heading' => self::slug( $json['styles']['elements']['heading']['typography']['fontFamily'] ?? '' ),
		);
	}

	/**
	 * User global styles as an array.
	 *
	 * @return array<string,mixed>
	 */
	private static function user_json(): array {
		$id = class_exists( '\WP_Theme_JSON_Resolver' ) ? (int) \WP_Theme_JSON_Resolver::get_user_global_styles_post_id() : 0;
		if ( ! $id ) {
			return array();
		}
		$data = json_decode( (string) get_post_field( 'post_content', $id ), true );
		return is_array( $data ) ? $data : array();
	}

	/**
	 * Save the chosen typefaces (activating font library families on the way).
	 *
	 * @param string $body    Body family slug.
	 * @param string $heading Heading family slug.
	 * @return bool Saved.
	 */
	public static function save( string $body, string $heading ): bool {
		$choices  = array_column( self::choices(), null, 'slug' );
		$activate = array();
		foreach ( array( $body, $heading ) as $slug ) {
			if ( '' === $slug ) {
				continue;
			}
			if ( ! isset( $choices[ $slug ] ) ) {
				return false;
			}
			if ( ! $choices[ $slug ]['active'] && $choices[ $slug ]['post'] ) {
				$family = json_decode( (string) get_post_field( 'post_content', $choices[ $slug ]['post'] ), true );
				$faces  = array();
				foreach ( get_posts(
					array(
						'post_type'      => 'wp_font_face',
						'post_parent'    => $choices[ $slug ]['post'],
						'posts_per_page' => 50,
						'post_status'    => 'publish',
					)
				) as $face ) {
					$faces[] = (array) json_decode( (string) $face->post_content, true );
				}
				$activate[] = self::entry(
					array_merge(
						array(
							'slug' => $slug,
							'name' => $choices[ $slug ]['name'],
						),
						is_array( $family ) ? $family : array()
					),
					$faces
				);
			}
		}
		$id = class_exists( '\WP_Theme_JSON_Resolver' ) ? (int) \WP_Theme_JSON_Resolver::get_user_global_styles_post_id() : 0;
		if ( ! $id ) {
			return false;
		}
		$json   = self::apply( self::user_json(), $body, $heading, $activate );
		$result = wp_update_post(
			array(
				'ID'           => $id,
				'post_content' => wp_slash( (string) wp_json_encode( $json ) ),
			),
			true
		);
		if ( function_exists( 'wp_clean_theme_json_cache' ) ) {
			wp_clean_theme_json_cache();
		}
		return ! is_wp_error( $result );
	}
}
