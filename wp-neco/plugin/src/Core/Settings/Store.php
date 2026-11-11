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

final class Store {

	public const SITE_OPTION = 'neco_site';
	public const PAGE_META   = '_neco_page';
	public const SCHEMA      = 1;

	private Registry $registry;

	public function __construct( Registry $registry ) {
		$this->registry = $registry;
	}

	/** @return array<string,mixed> */
	public function site(): array {
		$stored = get_option( self::SITE_OPTION, array() );
		return is_array( $stored ) ? $stored : array();
	}

	/** @return array<string,mixed> */
	public function page( int $post_id ): array {
		$stored = get_post_meta( $post_id, self::PAGE_META, true );
		return is_array( $stored ) ? $stored : array();
	}

	/**
	 * Raw stored value of a setting at one scope (may be a per-device array). Null when not set.
	 *
	 * @return mixed|null
	 */
	public function read( string $id, string $scope, int $post_id = 0 ) {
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
	 * @param string[] $path   Path starting with "settings" or "styles".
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
	 * Validate and store a value. Pass null to remove the override at that scope.
	 *
	 * @param mixed $value
	 * @return true|WP_Error
	 */
	public function write( string $id, string $scope, $value, int $post_id = 0 ) {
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
			$data = get_option( $location->target, array() );
			$data = is_array( $data ) ? $data : array();
			$data = Location::put( $data, $location->path, $value );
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
