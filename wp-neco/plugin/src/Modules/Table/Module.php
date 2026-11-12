<?php
/**
 * Table module — WP-NECO テーブル (neco/table, design §7.4).
 *
 * The block is static (saved HTML, no front-end JavaScript). Switching the module off
 * unregisters the block; saved tables then show WordPress's "unsupported block" notice in
 * the editor while the public page keeps the saved HTML.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Table;

use WPNeco\Core\Module as BaseModule;
use WPNeco\Modules\Blocks\Module as Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Table module — WP-NECO テーブル (neco/table, design §7.4).
 */
final class Module extends BaseModule {

	/**
	 * Register the module’s features.
	 */
	public function register(): void {
		add_action( 'init', array( $this, 'register_block' ) );
		// The WP-NECO inserter category, also when the Blocks module is off.
		add_filter( 'block_categories_all', array( Blocks::class, 'category' ) );
		( new MobileCards() )->hooks();
	}

	/**
	 * Register the server-rendered table block.
	 */
	public function register_block(): void {
		$dir = NECO_DIR . 'build/blocks/table';
		if ( file_exists( $dir . '/block.json' ) && ! \WP_Block_Type_Registry::get_instance()->is_registered( 'neco/table' ) ) {
			register_block_type( $dir );
		}
	}
}
