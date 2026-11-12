<?php
/**
 * GET neco/v1/motion/effects — effect dictionary for the editor.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Motion;

use WPNeco\Core\Rest\BaseController;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * GET neco/v1/motion/effects — effect dictionary for the editor.
 */
final class EffectsController extends BaseController {

	/**
	 * Effects.
	 *
	 * @var EffectRegistry
	 */
	private EffectRegistry $effects;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param EffectRegistry $effects Effect definitions.
	 */
	public function __construct( EffectRegistry $effects ) {
		$this->effects = $effects;
	}

	/**
	 * Register this controller’s REST routes.
	 */
	public function register_routes(): void {
		$this->route( '/motion/effects', WP_REST_Server::READABLE, array( $this, 'index' ), $this->require_cap( 'edit_posts' ) );
	}

	/**
	 * Return motion effect and easing definitions.
	 *
	 * @return array<string,mixed>
	 */
	public function index(): array {
		return array(
			'schema'  => 1,
			'effects' => array_values( $this->effects->all() ),
			'easings' => $this->effects->easings(),
		);
	}
}
