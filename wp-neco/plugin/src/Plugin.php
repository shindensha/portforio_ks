<?php
/**
 * Plugin bootstrap and service access.
 *
 * @package WPNeco
 */

namespace WPNeco;

use WPNeco\Core\Admin\AdminPage;
use WPNeco\Core\Assets\AssetManager;
use WPNeco\Core\Assets\EditorAssets;
use WPNeco\Core\Compat\ThemeCompat;
use WPNeco\Core\Http\SafeHttp;
use WPNeco\Core\Lock\Lock;
use WPNeco\Core\Log\Logger;
use WPNeco\Core\Migrate\Migrator;
use WPNeco\Core\ModuleManager;
use WPNeco\Core\Rest\ModulesController;
use WPNeco\Core\Rest\SettingsController;
use WPNeco\Core\Rest\SiteController;
use WPNeco\Core\Security\Caps;
use WPNeco\Core\Security\Secrets;
use WPNeco\Core\Settings\PageMeta;
use WPNeco\Core\Settings\Registry;
use WPNeco\Core\Settings\Resolver;
use WPNeco\Core\Settings\Store;
use WPNeco\Core\Style\DeviceSizes;
use WPNeco\Core\Style\StableId;
use WPNeco\Core\Style\StyleCompiler;

defined( 'ABSPATH' ) || exit;

final class Plugin {

	private static ?Plugin $instance = null;

	private ModuleManager $modules;
	private Registry $registry;
	private Store $store;
	private Resolver $resolver;
	private StyleCompiler $styles;
	private AssetManager $assets;
	private Secrets $secrets;
	private SafeHttp $http;
	private Lock $lock;
	private Logger $logger;
	private Migrator $migrator;
	private Caps $caps;

	private function __construct() {
		$this->logger   = new Logger();
		$this->caps     = new Caps();
		$this->lock     = new Lock();
		$this->secrets  = new Secrets();
		$this->registry = new Registry();
		$this->store    = new Store( $this->registry );
		$this->resolver = new Resolver( $this->registry, $this->store );
		$this->styles   = new StyleCompiler();
		$this->assets   = new AssetManager();
		$this->migrator = new Migrator( $this->lock, $this->logger );
		$this->modules  = new ModuleManager( NECO_DIR . 'modules/', $this->logger );
		$this->http     = new SafeHttp( $this->modules, $this->logger );
	}

	public static function instance(): Plugin {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/** Hooked on plugins_loaded. */
	public static function boot(): void {
		$plugin = self::instance();

		load_plugin_textdomain( 'wp-neco', false, dirname( plugin_basename( NECO_FILE ) ) . '/languages' );

		$plugin->caps->hooks();
		$plugin->registry->load_file( NECO_DIR . 'data/registry/core.json', 'core' );
		$plugin->migrator->register_core();
		$plugin->migrator->maybe_run();

		( new StableId() )->hooks();
		( new DeviceSizes( $plugin->styles ) )->hooks();
		( new PageMeta() )->hooks();
		$plugin->styles->hooks();
		$plugin->assets->hooks();
		( new EditorAssets() )->hooks();
		( new ThemeCompat() )->hooks();

		// Modules: only enabled ones are instantiated, registered and booted.
		$plugin->modules->discover();
		$plugin->modules->load_enabled( $plugin );

		add_action(
			'rest_api_init',
			static function () use ( $plugin ): void {
				( new ModulesController( $plugin->modules ) )->register_routes();
				( new SettingsController( $plugin->registry, $plugin->resolver ) )->register_routes();
				( new SiteController( $plugin->store ) )->register_routes();
			}
		);

		if ( is_admin() ) {
			( new AdminPage( $plugin ) )->hooks();
		}

		/**
		 * Fires after WP-NECO core and all enabled modules are loaded.
		 *
		 * @param Plugin $plugin Plugin instance.
		 */
		do_action( 'neco/loaded', $plugin );
	}

	public static function activate(): void {
		$plugin = self::instance();
		$plugin->caps->grant_defaults();
		$plugin->migrator->register_core();
		$plugin->migrator->maybe_run( true );
		$plugin->modules->discover();
		$plugin->modules->run_lifecycle( 'activate', $plugin );
	}

	public static function deactivate(): void {
		$plugin = self::instance();
		$plugin->modules->discover();
		$plugin->modules->run_lifecycle( 'deactivate', $plugin );
	}

	public function modules(): ModuleManager {
		return $this->modules;
	}

	public function registry(): Registry {
		return $this->registry;
	}

	public function store(): Store {
		return $this->store;
	}

	public function resolver(): Resolver {
		return $this->resolver;
	}

	public function styles(): StyleCompiler {
		return $this->styles;
	}

	public function assets(): AssetManager {
		return $this->assets;
	}

	public function secrets(): Secrets {
		return $this->secrets;
	}

	public function http(): SafeHttp {
		return $this->http;
	}

	public function lock(): Lock {
		return $this->lock;
	}

	public function logger(): Logger {
		return $this->logger;
	}

	public function migrator(): Migrator {
		return $this->migrator;
	}

	public function caps(): Caps {
		return $this->caps;
	}
}
