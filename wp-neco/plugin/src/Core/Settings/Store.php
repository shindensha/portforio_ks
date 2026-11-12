<?php
/**
 * Reads and writes setting values at the site and page layers.
 *
 * Site values that belong to theme.json live in Global Styles; everything else lives
 * in the neco_site option. Page values live in the _neco_page post meta (design §6.2).
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Settings;

use WPNeco\Core\Security\Sanitizer;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Reads and writes setting values at the site and page layers.
 */
final class Store {

	public const SITE_OPTION = 'neco_site';
	public const PAGE_META   = '_neco_page';
	public const SCHEMA      = 1;

	/** Template slugs as WordPress stores them (e.g. "page", "single-post", "page-landing"). */
	public const TEMPLATE_SLUG = '/^[a-z0-9][a-z0-9_-]{0,99}$/';

	/**
	 * Registry.
	 *
	 * @var Registry
	 */
	private Registry $registry;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param Registry $registry Settings registry.
	 */
	public function __construct( Registry $registry ) {
		$this->registry = $registry;
	}

	/**
	 * Return site-level settings.
	 *
	 * @return array<string,mixed>
	 */
	public function site(): array {
		$stored = get_option( self::SITE_OPTION, array() );
		return is_array( $stored ) ? $stored : array();
	}

	/**
	 * Return page-level settings.
	 *
	 * @param int $post_id Post ID.
	 * @return array<string,mixed>
	 */
	public function page( int $post_id ): array {
		$stored = get_post_meta( $post_id, self::PAGE_META, true );
		return is_array( $stored ) ? $stored : array();
	}

	/**
	 * Raw stored value of a setting at one scope (may be a per-device array). Null when not set.
	 *
	 * Template-scope values kept in an option are stored per template slug:
	 * option[ slug ][ ...path ] (design §6.2, §7.8.3).
	 *
	 * @param string $id Identifier to look up.
	 * @param string $scope Settings scope.
	 * @param int    $post_id Post ID.
	 * @param string $template Template id ("theme//slug") or slug, for the template scope.
	 * @return mixed|null
	 */
	public function read( string $id, string $scope, int $post_id = 0, string $template = '' ) {
		$definition = $this->registry->get( $id );
		if ( null === $definition || empty( $definition['storage'][ $scope ] ) ) {
			return null;
		}
		$location = Location::parse( $definition['storage'][ $scope ] );
		if ( null === $location ) {
			return null;
		}
		switch ( $location->kind ) {
			case 'option':
				if ( 'template' === $scope ) {
					$slug = self::template_slug( $template );
					return '' === $slug ? null : Location::dig( get_option( $location->target, array() ), array_merge( array( $slug ), $location->path ) );
				}
				return Location::dig( get_option( $location->target, array() ), $location->path );
			case 'postMeta':
				return $post_id > 0 ? Location::dig( get_post_meta( $post_id, $location->target, true ), $location->path ) : null;
			case 'globalStyles':
				// The site layer is what the user changed in Global Styles; theme.json itself is the theme layer.
				return $this->read_global_styles( $location->path, 'user' );
			default:
				return null;
		}
	}

	/**
	 * Value the active theme (theme.json and the active style variation) provides for a setting.
	 *
	 * @param string $id Identifier to look up.
	 * @return mixed|null
	 */
	public function read_theme( string $id ) {
		$definition = $this->registry->get( $id );
		if ( null === $definition ) {
			return null;
		}
		foreach ( $definition['storage'] as $location_string ) {
			$location = Location::parse( $location_string );
			if ( $location && 'globalStyles' === $location->kind ) {
				return $this->read_global_styles( $location->path, 'theme' );
			}
		}
		return null;
	}

	/**
	 * Read merged global style data for the active theme.
	 *
	 * @param string[] $path Path starting with "settings" or "styles".
	 * @param string   $origin "user" (Global Styles changes) or "theme" (theme.json).
	 * @return mixed|null
	 */
	private function read_global_styles( array $path, string $origin ) {
		if ( ! class_exists( '\WP_Theme_JSON_Resolver' ) ) {
			return null;
		}
		$data  = 'user' === $origin
			? \WP_Theme_JSON_Resolver::get_user_data()->get_raw_data()
			: \WP_Theme_JSON_Resolver::get_theme_data()->get_raw_data();
		$value = Location::dig( $data, $path );
		return ( null === $value || array() === $value || '' === $value ) ? null : $value;
	}

	/**
	 * Slug part of a template id: "wp-neco//page" → "page". Empty when invalid.
	 *
	 * @param string $template Template.
	 */
	public static function template_slug( string $template ): string {
		$slug = false !== strpos( $template, '//' ) ? substr( $template, (int) strpos( $template, '//' ) + 2 ) : $template;
		return preg_match( self::TEMPLATE_SLUG, $slug ) ? $slug : '';
	}

	/**
	 * Values stored for one template at the template scope, by setting id.
	 *
	 * @param string $template Template.
	 * @return array<string,mixed>
	 */
	public function template_values( string $template ): array {
		$out = array();
		foreach ( $this->registry->all() as $id => $definition ) {
			$location = isset( $definition['storage']['template'] ) ? Location::parse( $definition['storage']['template'] ) : null;
			if ( $location && 'option' === $location->kind ) {
				$value = $this->read( $id, 'template', 0, $template );
				if ( null !== $value ) {
					$out[ $id ] = $value;
				}
			}
		}
		return $out;
	}

	/**
	 * Validate and store a value. Pass null to remove the override at that scope.
	 *
	 * @param string $id Identifier to look up.
	 * @param string $scope Settings scope.
	 * @param mixed  $value Value to process.
	 * @param int    $post_id Post ID.
	 * @param string $template Template id or slug, for the template scope.
	 * @return true|WP_Error
	 */
	public function write( string $id, string $scope, $value, int $post_id = 0, string $template = '' ) {
		$definition = $this->registry->get( $id );
		if ( null === $definition ) {
			return new WP_Error( 'neco_unknown_setting', __( '不明な設定です。', 'wp-neco' ), array( 'status' => 404 ) );
		}
		if ( ! in_array( $scope, $definition['scopes'], true ) || empty( $definition['storage'][ $scope ] ) ) {
			return new WP_Error( 'neco_scope', __( 'この設定はこの範囲では変更できません。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$location = Location::parse( $definition['storage'][ $scope ] );
		if ( null === $location || ! in_array( $location->kind, array( 'option', 'postMeta' ), true ) ) {
			// Global Styles and block attributes are written through their own editors.
			return new WP_Error( 'neco_storage', __( 'この設定は専用の編集画面から変更します。', 'wp-neco' ), array( 'status' => 400 ) );
		}

		if ( null !== $value ) {
			$value = $definition['responsive']
				? Sanitizer::sanitize_responsive( $definition['type'], $value, $definition['spec'] )
				: Sanitizer::sanitize( $definition['type'], $value, $definition['spec'] );
			if ( null === $value ) {
				return new WP_Error( 'neco_invalid_value', __( '値の形式が正しくありません。', 'wp-neco' ), array( 'status' => 400 ) );
			}
		}

		if ( 'option' === $location->kind ) {
			$path = $location->path;
			if ( 'template' === $scope ) {
				$slug = self::template_slug( $template );
				if ( '' === $slug ) {
					return new WP_Error( 'neco_template', __( '対象のテンプレートが正しくありません。', 'wp-neco' ), array( 'status' => 400 ) );
				}
				// "inherit" at the template layer means "no template default".
				if ( 'inherit' === $value ) {
					$value = null;
				}
				array_unshift( $path, $slug );
			}
			$data           = get_option( $location->target, array() );
			$data           = is_array( $data ) ? $data : array();
			$data           = Location::put( $data, $path, $value );
			$data['schema'] = self::SCHEMA;
			update_option( $location->target, $data, self::SITE_OPTION === $location->target );
			return true;
		}

		if ( $post_id <= 0 || ! get_post( $post_id ) ) {
			return new WP_Error( 'neco_post', __( '対象のページが見つかりません。', 'wp-neco' ), array( 'status' => 404 ) );
		}
		$data = get_post_meta( $post_id, $location->target, true );
		$data = is_array( $data ) ? $data : array();
		$data = Location::put( $data, $location->path, $value );
		unset( $data['schema'] );
		if ( array() === $data ) {
			delete_post_meta( $post_id, $location->target );
		} else {
			$data['schema'] = self::SCHEMA;
			update_post_meta( $post_id, $location->target, $data );
		}
		return true;
	}
}
