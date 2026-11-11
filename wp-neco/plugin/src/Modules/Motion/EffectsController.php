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

final class EffectsController extends BaseController {

	private EffectRegistry $effects;

	public function __construct( EffectRegistry $effects ) {
		$this->effects = $effects;
	}

	public function register_routes(): void {
		$this->route( '/motion/effects', WP_REST_Server::READABLE, array( $this, 'index' ), $this->require_cap( 'edit_posts' ) );
	}

	/**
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
