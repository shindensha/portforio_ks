<?php
/**
 * Base class for WP-NECO modules.
 *
 * A module that is not enabled is never instantiated: none of its REST routes,
 * hooks, cron events, assets or outbound requests exist (design §5.2).
 *
 * @package WPNeco
 */

namespace WPNeco\Core;

use WPNeco\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * Base class for WP-NECO modules.
 */
abstract class Module {

	/**
	 * Plugin.
	 *
	 * @var Plugin
	 */
	protected Plugin $plugin;

	/**
	 * Manifest.
	 *
	 * @var array<string,mixed> Parsed module.json.
	 */
	protected array $manifest;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param Plugin              $plugin Shared plugin services.
	 * @param array<string,mixed> $manifest Parsed module.json.
	 */
	public function __construct( Plugin $plugin, array $manifest ) {
		$this->plugin   = $plugin;
		$this->manifest = $manifest;
	}

	/**
	 * Return the module identifier.
	 */
	public function id(): string {
		return (string) $this->manifest['id'];
	}

	/**
	 * Return the module manifest.
	 *
	 * @return array<string,mixed>
	 */
	public function manifest(): array {
		return $this->manifest;
	}

	/**
	 * Absolute path of the module's asset directory (modules/<id>/).
	 */
	public function dir(): string {
		return NECO_DIR . 'modules/' . $this->id() . '/';
	}

	/**
	 * Return the module asset URL.
	 */
	public function url(): string {
		return NECO_URL . 'modules/' . $this->id() . '/';
	}

	/**
	 * Register blocks, post types, settings and abilities. Runs on plugins_loaded.
	 */
	public function register(): void {}

	/**
	 * Add hooks. Runs right after register().
	 */
	public function boot(): void {}

	/**
	 * Runs when the module is switched on (or the plugin is activated while the module is enabled).
	 */
	public function activate(): void {}

	/**
	 * Runs when the module is switched off (or the plugin is deactivated). Must unschedule cron events.
	 * Data is kept.
	 */
	public function deactivate(): void {}

	/**
	 * Number of stored items that depend on this module, shown before disabling it.
	 *
	 * @return array<string,int> Label => count.
	 */
	public function usage(): array {
		return array();
	}
}
