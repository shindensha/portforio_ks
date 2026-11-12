<?php
/**
 * GET/POST neco/v1/site — site-level settings stored by WP-NECO.
 * GET/POST neco/v1/template — per-template defaults (template layer, design §6.2 / §7.8.3).
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Rest;

use WPNeco\Core\Settings\Store;
use WPNeco\Plugin;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * GET/POST neco/v1/site — site-level settings stored by WP-NECO.
 */
final class SiteController extends BaseController {

	/**
	 * Store.
	 *
	 * @var Store
	 */
	private Store $store;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param Store $store Settings storage.
	 */
	public function __construct( Store $store ) {
		$this->store = $store;
	}

	/**
	 * Register this controller’s REST routes.
	 */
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
		$template_arg = array(
			'type'      => 'string',
			'required'  => true,
			'maxLength' => 200,
		);
		$this->route(
			'/template',
			WP_REST_Server::READABLE,
			array( $this, 'show_template' ),
			$this->require_cap( 'neco_edit_site_design' ),
			array( 'template' => $template_arg )
		);
		$this->route(
			'/template',
			WP_REST_Server::CREATABLE,
			array( $this, 'update_template' ),
			$this->require_cap( 'neco_edit_site_design' ),
			array(
				'template' => $template_arg,
				'id'       => array(
					'type'      => 'string',
					'required'  => true,
					'maxLength' => 120,
				),
				'value'    => array(
					'type' => array( 'string', 'number', 'boolean', 'object' ),
				),
				'reset'    => array(
					'type'    => 'boolean',
					'default' => false,
				),
			)
		);
	}

	/**
	 * Return template-level settings.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return array<string,mixed>|\WP_Error
	 */
	public function show_template( WP_REST_Request $request ) {
		$template = (string) $request['template'];
		if ( '' === Store::template_slug( $template ) ) {
			return new \WP_Error( 'neco_template', __( '対象のテンプレートが正しくありません。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		return array(
			'template' => Store::template_slug( $template ),
			'values'   => (object) $this->store->template_values( $template ),
		);
	}

	/**
	 * Validate and persist template-level settings.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return array<string,mixed>|\WP_Error
	 */
	public function update_template( WP_REST_Request $request ) {
		$id = (string) $request['id'];
		if ( ! $request['reset'] && null === $request['value'] ) {
			return new \WP_Error( 'neco_invalid_value', __( '値を指定してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$template = (string) $request['template'];
		$result   = $this->store->write( $id, 'template', $request['reset'] ? null : $request['value'], 0, $template );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		Plugin::instance()->logger()->log(
			'settings.template',
			array(
				'setting'  => $id,
				'template' => Store::template_slug( $template ),
			)
		);
		return $this->show_template( $request );
	}

	/**
	 * Return site-level settings.
	 *
	 * @return array<string,mixed>
	 */
	public function show(): array {
		return $this->store->site();
	}

	/**
	 * Validate and persist site-level settings.
	 *
	 * @param WP_REST_Request $request REST request.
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
