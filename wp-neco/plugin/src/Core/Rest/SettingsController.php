<?php
/**
 * GET neco/v1/settings/registry — setting definitions for the editor.
 * POST neco/v1/settings/resolve — effective value and origin of settings in a context.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Rest;

use WPNeco\Core\Settings\Context;
use WPNeco\Core\Settings\Registry;
use WPNeco\Core\Settings\Resolver;
use WP_Error;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * GET neco/v1/settings/registry — setting definitions for the editor.
 */
final class SettingsController extends BaseController {

	/**
	 * Registry.
	 *
	 * @var Registry
	 */
	private Registry $registry;
	/**
	 * Resolver.
	 *
	 * @var Resolver
	 */
	private Resolver $resolver;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param Registry $registry Settings registry.
	 * @param Resolver $resolver Settings resolver.
	 */
	public function __construct( Registry $registry, Resolver $resolver ) {
		$this->registry = $registry;
		$this->resolver = $resolver;
	}

	/**
	 * Register this controller’s REST routes.
	 */
	public function register_routes(): void {
		$this->route( '/settings/registry', WP_REST_Server::READABLE, array( $this, 'registry' ), $this->require_cap( 'edit_posts' ) );
		$this->route(
			'/settings/search',
			WP_REST_Server::READABLE,
			array( $this, 'search' ),
			$this->require_cap( 'edit_posts' ),
			array(
				'q' => array(
					'type'      => 'string',
					'required'  => true,
					'minLength' => 1,
					'maxLength' => 100,
				),
			)
		);
		$this->route(
			'/settings/resolve',
			WP_REST_Server::CREATABLE,
			array( $this, 'resolve' ),
			array( $this, 'can_resolve' ),
			array(
				'ids'        => array(
					'type'     => 'array',
					'required' => true,
					'maxItems' => 100,
					'items'    => array(
						'type'      => 'string',
						'maxLength' => 120,
					),
				),
				'postId'     => array(
					'type'    => 'integer',
					'minimum' => 0,
					'default' => 0,
				),
				'device'     => array(
					'type'    => 'string',
					'enum'    => array( 'base', 'tablet', 'mobile' ),
					'default' => 'base',
				),
				'necoId'     => array(
					'type'      => 'string',
					'maxLength' => 40,
					'default'   => '',
				),
				'blockName'  => array(
					'type'      => 'string',
					'maxLength' => 80,
					'default'   => '',
				),
				'blockAttrs' => array(
					'type'    => 'object',
					'default' => array(),
				),
			)
		);
	}

	/**
	 * Check access to a setting resolution context.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return true|WP_Error
	 */
	public function can_resolve( WP_REST_Request $request ) {
		$post_id = (int) $request['postId'];
		$allowed = $post_id > 0 ? current_user_can( 'edit_post', $post_id ) : current_user_can( 'edit_posts' );
		if ( $allowed ) {
			return true;
		}
		return new WP_Error( 'neco_forbidden', __( 'この操作を行う権限がありません。', 'wp-neco' ), array( 'status' => rest_authorization_required_code() ) );
	}

	/**
	 * Return the public setting registry definitions.
	 *
	 * @return array<string,mixed>
	 */
	public function registry(): array {
		return array(
			'schema'   => 1,
			'settings' => array_values( $this->registry->all() ),
		);
	}

	/**
	 * Return registry settings matching the search request.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return array<int,array<string,mixed>>
	 */
	public function search( WP_REST_Request $request ): array {
		$out = array();
		foreach ( $this->registry->search( (string) $request['q'] ) as $hit ) {
			$definition = $this->registry->get( $hit['id'] );
			if ( $definition ) {
				$out[] = array(
					'id'     => $hit['id'],
					'score'  => $hit['score'],
					'label'  => $definition['label'],
					'group'  => $definition['group'],
					'scopes' => $definition['scopes'],
				);
			}
		}
		return $out;
	}

	/**
	 * Return a resolved setting and its source metadata.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return array<string,mixed>
	 */
	public function resolve( WP_REST_Request $request ): array {
		$context = new Context(
			array(
				'post_id'     => (int) $request['postId'],
				'device'      => (string) $request['device'],
				'neco_id'     => (string) $request['necoId'],
				'block_name'  => (string) $request['blockName'],
				'block_attrs' => (array) $request['blockAttrs'],
			)
		);
		$out     = array();
		foreach ( (array) $request['ids'] as $id ) {
			$resolved = $this->resolver->resolve( (string) $id, $context );
			if ( null !== $resolved ) {
				$out[ (string) $id ] = $resolved;
			}
		}
		return $out;
	}
}
