<?php
/**
 * REST neco/v1/ads (design §7.9): the list of ads for the ad-slot block's picker
 * (`neco_place_ads`). Code is never returned.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Ads;

use WPNeco\Core\Rest\BaseController;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Ads REST routes.
 */
final class RestController extends BaseController {

	/**
	 * Register routes.
	 */
	public function register_routes(): void {
		$this->route( '/ads', WP_REST_Server::READABLE, array( $this, 'index' ), $this->require_cap( 'neco_place_ads' ) );
	}

	/**
	 * Ads (id, name, type, enabled, devices).
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public function index(): array {
		return array_map(
			static fn( array $ad ): array => array(
				'id'        => $ad['id'],
				'name'      => $ad['name'],
				'type'      => $ad['type'],
				'enabled'   => $ad['enabled'],
				'devices'   => $ad['devices'],
				'minHeight' => $ad['minHeight'],
			),
			Ads::all()
		);
	}
}
