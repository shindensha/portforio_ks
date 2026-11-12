<?php
/**
 * GET/POST neco/v1/modules — list modules and switch them on or off.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Rest;

use WPNeco\Core\ModuleManager;
use WPNeco\Plugin;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * GET/POST neco/v1/modules — list modules and switch them on or off.
 */
final class ModulesController extends BaseController {

	/**
	 * Modules.
	 *
	 * @var ModuleManager
	 */
	private ModuleManager $modules;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param ModuleManager $modules Module manager.
	 */
	public function __construct( ModuleManager $modules ) {
		$this->modules = $modules;
	}

	/**
	 * Register this controller’s REST routes.
	 */
	public function register_routes(): void {
		$this->route( '/modules', WP_REST_Server::READABLE, array( $this, 'index' ), $this->require_cap( 'manage_options' ) );
		$this->route(
			'/modules',
			WP_REST_Server::CREATABLE,
			array( $this, 'update' ),
			$this->require_cap( 'manage_options' ),
			array(
				'id'      => array(
					'type'     => 'string',
					'required' => true,
					'pattern'  => '^[a-z][a-z0-9-]{1,30}$',
				),
				'enabled' => array(
					'type'     => 'boolean',
					'required' => true,
				),
			)
		);
	}

	/**
	 * Return module manifests and runtime states.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public function index(): array {
		return self::describe( $this->modules );
	}

	/**
	 * Validate and persist a module enablement change.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return array<int,array<string,mixed>>|\WP_Error
	 */
	public function update( WP_REST_Request $request ) {
		$result = $this->modules->set_enabled( (string) $request['id'], (bool) $request['enabled'], Plugin::instance() );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		return self::describe( $this->modules );
	}

	/**
	 * Build the public module metadata and runtime status.
	 *
	 * @param ModuleManager $modules Module manager.
	 * @return array<int,array<string,mixed>>
	 */
	public static function describe( ModuleManager $modules ): array {
		$states = $modules->states();
		$out    = array();
		foreach ( $modules->manifests() as $id => $manifest ) {
			$module = $modules->get( $id );
			$out[]  = array(
				'id'            => $id,
				'name'          => $manifest['name'],
				'label'         => $manifest['label'],
				'description'   => $manifest['description'],
				'version'       => $manifest['version'],
				'stage'         => $manifest['stage'],
				'enabled'       => ! empty( $states[ $id ] ),
				'active'        => $modules->is_active( $id ),
				'requires'      => $manifest['requires'],
				'optional'      => $manifest['optional'],
				'blockers'      => $modules->blockers( $id, array( $id => true ) + $states ),
				'dependents'    => $modules->dependents( $id ),
				'capabilities'  => $manifest['capabilities'],
				'rest'          => $manifest['rest'],
				'cron'          => $manifest['cron'],
				'externalHosts' => $manifest['externalHosts'],
				'usage'         => $module ? $module->usage() : array(),
			);
		}
		return $out;
	}
}
