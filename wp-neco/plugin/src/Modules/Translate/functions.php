<?php
/**
 * Public API of the Translate module (design §7.5.4).
 *
 * @package WPNeco
 */

namespace WPNeco\Translate;

use WPNeco\Modules\Translate\Translatable;

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( __NAMESPACE__ . '\register_translatable' ) ) {
	/**
	 * Declare the translatable attributes of a block.
	 *
	 * @param string              $block_name Block name.
	 * @param array<string,mixed> $args       attributes: path => rich|text; innerHtml: bool.
	 */
	function register_translatable( string $block_name, array $args ): void {
		Translatable::register( $block_name, $args );
	}
}
