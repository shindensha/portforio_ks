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
use WPNeco\Core\Assets\AssetVersion;
use WPNeco\Core\Compat\ThemeCompat;
use WPNeco\Core\Http\SafeHttp;
use WPNeco\Core\Lock\Lock;
use WPNeco\Core\Log\Logger;
use WPNeco\Core\Migrate\Migrator;
use WPNeco\Core\ModuleManager;
use WPNeco\Core\Rest\ModulesController;
use WPNeco\Core\Rest\SettingsController;
use WPNeco\Core\Rest\SiteController;
use WPNeco\Core\Rest\NoCache;
use WPNeco\Core\Security\Caps;
use WPNeco\Core\Security\ClientEditor;
use WPNeco\Core\Security\Secrets;
use WPNeco\Core\Settings\PageMeta;
use WPNeco\Core\Settings\Registry;
use WPNeco\Core\Settings\Resolver;
use WPNeco\Core\Settings\Store;
use WPNeco\Core\Style\DeviceSizes;
use WPNeco\Core\Style\StableId;
use WPNeco\Core\Style\StyleCompiler;

defined( 'ABSPATH' ) || exit;

/**
 * Plugin bootstrap and service access.
 */
final class Plugin {

	/**
	 * Instance.
	 *
	 * @var Plugin|null
	 */
	private static ?Plugin $instance = null;

	/**
	 * Modules.
	 *
	 * @var ModuleManager
	 */
	private ModuleManager $modules;
	/**
	 * Registry.
	 *
	 * @var Registry
	 */
	private Registry $registry;
	/**
	 * Store.
	 *
	 * @var Store
	 */
	private Store $store;
	/**
	 * Resolver.
	 *
	 * @var Resolver
	 */
	private Resolver $resolver;
	/**
	 * Styles.
	 *
	 * @var StyleCompiler
	 */
	private StyleCompiler $styles;
	/**
	 * Assets.
	 *
	 * @var AssetManager
	 */
	private AssetManager $assets;
	/**
	 * Secrets.
	 *
	 * @var Secrets
	 */
	private Secrets $secrets;
	/**
	 * Http.
	 *
	 * @var SafeHttp
	 */
	private SafeHttp $http;
	/**
	 * Lock.
	 *
	 * @var Lock
	 */
	private Lock $lock;
	/**
	 * Logger.
	 *
	 * @var Logger
	 */
	private Logger $logger;
	/**
	 * Migrator.
	 *
	 * @var Migrator
	 */
	private Migrator $migrator;
	/**
	 * Caps.
	 *
	 * @var Caps
	 */
	private Caps $caps;

	/**
	 * Initialize the dependencies and stored context.
	 */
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

	/**
	 * Return the shared plugin instance.
	 */
	public static function instance(): Plugin {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	/**
	 * Hooked on plugins_loaded.
	 */
	public static function boot(): void {
		$plugin = self::instance();

		load_plugin_textdomain( 'wp-neco', false, dirname( plugin_basename( NECO_FILE ) ) . '/languages' );

		$plugin->caps->hooks();
		( new ClientEditor() )->hooks();
		$plugin->registry->load_file( NECO_DIR . 'data/registry/core.json', 'core' );
		$plugin->migrator->register_core();
		$plugin->migrator->maybe_run();

		( new StableId() )->hooks();
		( new DeviceSizes( $plugin->styles ) )->hooks();
		( new PageMeta() )->hooks();
		$plugin->styles->hooks();
		$plugin->assets->hooks();
		AssetVersion::hooks();
		( new EditorAssets() )->hooks();
		( new ThemeCompat() )->hooks();

		// Modules: only enabled ones are instantiated, registered and booted.
		$plugin->modules->discover();
		$plugin->modules->load_enabled( $plugin );

		NoCache::hooks();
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
			( new \WPNeco\Core\Admin\Backup() )->hooks();
		}

		/**
		 * Fires after WP-NECO core and all enabled modules are loaded.
		 *
		 * @param Plugin $plugin Plugin instance.
		 */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- Preserve the public slash-namespaced hook API.
		do_action( 'neco/loaded', $plugin );
	}

	/**
	 * Initialize activation data.
	 */
	public static function activate(): void {
		$plugin = self::instance();
		$plugin->caps->grant_defaults();
		$plugin->migrator->register_core();
		$plugin->migrator->maybe_run( true );
		$plugin->modules->discover();
		$plugin->modules->run_lifecycle( 'activate', $plugin );
	}

	/**
	 * Release runtime resources on deactivation.
	 */
	public static function deactivate(): void {
		$plugin = self::instance();
		$plugin->modules->discover();
		$plugin->modules->run_lifecycle( 'deactivate', $plugin );
	}

	/**
	 * Return the module manager.
	 */
	public function modules(): ModuleManager {
		return $this->modules;
	}

	/**
	 * Return the settings registry.
	 */
	public function registry(): Registry {
		return $this->registry;
	}

	/**
	 * Return the settings store.
	 */
	public function store(): Store {
		return $this->store;
	}

	/**
	 * Return the settings resolver.
	 */
	public function resolver(): Resolver {
		return $this->resolver;
	}

	/**
	 * Return the CSS compiler.
	 */
	public function styles(): StyleCompiler {
		return $this->styles;
	}

	/**
	 * Return the asset manager.
	 */
	public function assets(): AssetManager {
		return $this->assets;
	}

	/**
	 * Return the secret storage service.
	 */
	public function secrets(): Secrets {
		return $this->secrets;
	}

	/**
	 * Return the HTTP gateway.
	 */
	public function http(): SafeHttp {
		return $this->http;
	}

	/**
	 * Return the lock service.
	 */
	public function lock(): Lock {
		return $this->lock;
	}

	/**
	 * Return the audit logger.
	 */
	public function logger(): Logger {
		return $this->logger;
	}

	/**
	 * Return the schema migrator.
	 */
	public function migrator(): Migrator {
		return $this->migrator;
	}

	/**
	 * Return the capability service.
	 */
	public function caps(): Caps {
		return $this->caps;
	}
}
