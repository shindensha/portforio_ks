<?php
/**
 * Where a setting is being resolved: which page, block and device.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Settings;

use WPNeco\Core\Security\Sanitizer;

defined( 'ABSPATH' ) || exit;

/**
 * Where a setting is being resolved: which page, block and device.
 */
final class Context {

	/**
	 * Post id.
	 *
	 * @var int
	 */
	public int $post_id;
	/**
	 * Device.
	 *
	 * @var string
	 */
	public string $device;
	/**
	 * Neco id.
	 *
	 * @var string
	 */
	public string $neco_id;
	/**
	 * Block name.
	 *
	 * @var string
	 */
	public string $block_name;

	/**
	 * Block attrs.
	 *
	 * @var array<string,mixed> Attributes of the block being resolved.
	 */
	public array $block_attrs;

	/**
	 * Template attrs.
	 *
	 * @var array<string,mixed> Attributes of the enclosing template part's top-level block, when known.
	 */
	public array $template_attrs;

	/**
	 * Template id.
	 *
	 * @var string
	 */
	public string $template_id;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param array<string,mixed> $args post_id, device, neco_id, block_name, block_attrs, template_attrs, template_id.
	 */
	public function __construct( array $args = array() ) {
		$this->post_id        = isset( $args['post_id'] ) ? max( 0, (int) $args['post_id'] ) : 0;
		$this->device         = in_array( $args['device'] ?? 'base', Sanitizer::DEVICES, true ) ? (string) ( $args['device'] ?? 'base' ) : 'base';
		$this->neco_id        = (string) ( Sanitizer::id( $args['neco_id'] ?? '' ) ?? '' );
		$this->block_name     = isset( $args['block_name'] ) && is_string( $args['block_name'] ) ? $args['block_name'] : '';
		$this->block_attrs    = isset( $args['block_attrs'] ) && is_array( $args['block_attrs'] ) ? $args['block_attrs'] : array();
		$this->template_attrs = isset( $args['template_attrs'] ) && is_array( $args['template_attrs'] ) ? $args['template_attrs'] : array();
		$this->template_id    = isset( $args['template_id'] ) && is_string( $args['template_id'] ) ? $args['template_id'] : '';
	}
}
