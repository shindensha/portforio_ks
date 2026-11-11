<?php
/**
 * GET/POST neco/v1/site — site-level settings stored by WP-NECO.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Rest;

use WPNeco\Core\Settings\Store;
use WPNeco\Plugin;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

final class SiteController extends BaseController {

	private Store $store;

	public function __construct( Store $store ) {
		$this->store = $store;
	}

	public function register_routes(): void {
		$this->route( '/site', WP_REST_Server::READABLE, array( $this, 'show' ), $this->require_cap( 'neco_manage_settings' ) );
		$this->route(
			'/site',
			WP_REST_Server::CREATABLE,
			array( $this, 'update' ),
			$this->require_cap( 'neco_manage_settings' ),
			array(
				'id'    => array(
					'type'      => 'string',
					'required'  => true,
					'maxLength' => 120,
				),
				// Validated against the setting definition by the store.
				'value' => array(
					'type' => array( 'string', 'number', 'boolean', 'object' ),
				),
				// true removes the site override so the theme value applies again.
				'reset' => array(
					'type'    => 'boolean',
					'default' => false,
				),
			)
		);
	}

	/**
	 * @return array<string,mixed>
	 */
	public function show(): array {
		return $this->store->site();
	}

	/**
	 * @return array<string,mixed>|\WP_Error
	 */
	public function update( WP_REST_Request $request ) {
		$id = (string) $request['id'];
		if ( ! $request['reset'] && null === $request['value'] ) {
			return new \WP_Error( 'neco_invalid_value', __( '値を指定してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$result = $this->store->write( $id, 'site', $request['reset'] ? null : $request['value'] );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		Plugin::instance()->logger()->log( 'settings.site', array( 'setting' => $id ) );
		return $this->store->site();
	}
}
