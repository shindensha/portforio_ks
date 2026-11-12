<?php
/**
 * Base for every WP-NECO REST controller (design §10.1 common rules).
 *
 * The route() method refuses to register a route without a real permission callback or without an
 * argument schema for write methods, and every response is passed through the secret filter.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Rest;

use WPNeco\Core\Security\Secrets;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Base for every WP-NECO REST controller (design §10.1 common rules).
 */
abstract class BaseController {

	/**
	 * Namespace.
	 *
	 * @var string
	 */
	protected string $namespace = NECO_REST_NAMESPACE;

	/**
	 * Register this controller’s REST routes.
	 */
	abstract public function register_routes(): void;

	/**
	 * Register a REST route after validating its permissions and write schema.
	 *
	 * @param string              $route Route pattern starting with "/".
	 * @param string              $methods WP_REST_Server::READABLE etc.
	 * @param callable            $callback Handler returning data, WP_REST_Response or WP_Error.
	 * @param callable            $permission Permission callback. Must not be __return_true.
	 * @param array<string,mixed> $args Argument schema.
	 */
	protected function route( string $route, string $methods, callable $callback, callable $permission, array $args = array() ): void {
		if ( '__return_true' === $permission || ( is_array( $permission ) && '__return_true' === $permission[1] ) ) {
			_doing_it_wrong( __METHOD__, 'WP-NECO routes need a real permission callback.', '0.1.0' );
			return;
		}
		if ( WP_REST_Server::READABLE !== $methods && ! $args ) {
			_doing_it_wrong( __METHOD__, 'WP-NECO write routes need an argument schema.', '0.1.0' );
			return;
		}
		foreach ( $args as $name => $schema ) {
			if ( ! is_array( $schema ) || empty( $schema['type'] ) ) {
				_doing_it_wrong( __METHOD__, esc_html( "Argument {$name} needs a type." ), '0.1.0' );
				return;
			}
			$args[ $name ] += array(
				'validate_callback' => 'rest_validate_request_arg',
				'sanitize_callback' => 'rest_sanitize_request_arg',
			);
		}

		register_rest_route(
			$this->namespace,
			$route,
			array(
				'methods'             => $methods,
				'permission_callback' => $permission,
				'args'                => $args,
				'callback'            => function ( WP_REST_Request $request ) use ( $callback ) {
					$result = $callback( $request );
					if ( $result instanceof WP_Error ) {
						return $result;
					}
					if ( $result instanceof WP_REST_Response ) {
						$result->set_data( Secrets::redact( $result->get_data() ) );
						return $result;
					}
					return rest_ensure_response( Secrets::redact( $result ) );
				},
			)
		);
	}

	/**
	 * Permission callback factory for a single capability.
	 *
	 * @param string $capability Capability.
	 * @return callable():(bool|WP_Error)
	 */
	protected function require_cap( string $capability ): callable {
		return static function () use ( $capability ) {
			if ( current_user_can( $capability ) ) {
				return true;
			}
			return new WP_Error(
				'neco_forbidden',
				__( 'この操作を行う権限がありません。', 'wp-neco' ),
				array( 'status' => rest_authorization_required_code() )
			);
		};
	}
}
