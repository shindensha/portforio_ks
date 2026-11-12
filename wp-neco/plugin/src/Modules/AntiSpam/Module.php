<?php
/**
 * AntiSpam module — スパム対策 (design §7.11, D-28). Everything runs on the site; Turnstile is
 * an optional extra. Switching the module off removes all hooks, the widget and requests.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\AntiSpam;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

/**
 * AntiSpam module.
 */
final class Module extends BaseModule {

	/**
	 * Boot.
	 */
	public function boot(): void {
		Guard::hooks();
		if ( is_admin() ) {
			( new SettingsScreen() )->hooks();
		}
	}

	/**
	 * Switched off: remove counters, duplicate markers, stored reasons and the cleanup event.
	 */
	public function deactivate(): void {
		Guard::purge_all();
	}
}
