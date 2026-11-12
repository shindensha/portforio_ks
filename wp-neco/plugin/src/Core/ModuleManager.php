<?php
/**
 * Discovers modules, resolves dependencies and loads the enabled ones.
 *
 * @package WPNeco
 */

namespace WPNeco\Core;

use WPNeco\Core\Log\Logger;
use WPNeco\Plugin;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Discovers modules, resolves dependencies and loads the enabled ones.
 */
final class ModuleManager {

	public const OPTION = 'neco_modules';

	/**
	 * Modules dir.
	 *
	 * @var string
	 */
	private string $modules_dir;
	/**
	 * Logger.
	 *
	 * @var Logger
	 */
	private Logger $logger;

	/**
	 * Manifests.
	 *
	 * @var array<string,array<string,mixed>> id => manifest
	 */
	private array $manifests = array();

	/**
	 * Loaded.
	 *
	 * @var array<string,Module> id => loaded module
	 */
	private array $loaded = array();

	/**
	 * Discovered.
	 *
	 * @var bool
	 */
	private bool $discovered = false;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param string $modules_dir Modules dir.
	 * @param Logger $logger Audit logger.
	 */
	public function __construct( string $modules_dir, Logger $logger ) {
		$this->modules_dir = trailingslashit( $modules_dir );
		$this->logger      = $logger;
	}

	/**
	 * Read every modules/<id>/module.json. Only metadata is read here; no module code runs.
	 */
	public function discover(): void {
		if ( $this->discovered ) {
			return;
		}
		$this->discovered = true;

		$files = glob( $this->modules_dir . '*/module.json' );
		if ( ! is_array( $files ) ) {
			return;
		}
		foreach ( $files as $file ) {
			$manifest = $this->read_manifest( $file );
			if ( null !== $manifest ) {
				$this->manifests[ $manifest['id'] ] = $manifest;
			}
		}
		ksort( $this->manifests );
	}

	/**
	 * Read and validate a module manifest.
	 *
	 * @param string $file Local file path.
	 * @return array<string,mixed>|null
	 */
	private function read_manifest( string $file ): ?array {
		$raw = file_get_contents( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
		if ( false === $raw ) {
			return null;
		}
		$data = json_decode( $raw, true );
		if ( ! is_array( $data ) || empty( $data['id'] ) || ! is_string( $data['id'] ) ) {
			return null;
		}
		$id = $data['id'];
		if ( ! preg_match( '/^[a-z][a-z0-9-]{1,30}$/', $id ) || basename( dirname( $file ) ) !== $id ) {
			return null;
		}

		$list = static function ( $value ): array {
			return is_array( $value ) ? array_values( array_filter( $value, 'is_string' ) ) : array();
		};

		return array(
			'id'             => $id,
			'name'           => isset( $data['name'] ) && is_string( $data['name'] ) ? $data['name'] : ucfirst( $id ),
			'label'          => isset( $data['label'] ) && is_string( $data['label'] ) ? $data['label'] : $id,
			'description'    => isset( $data['description'] ) && is_string( $data['description'] ) ? $data['description'] : '',
			'version'        => isset( $data['version'] ) && is_string( $data['version'] ) ? $data['version'] : '0.0.0',
			'schema'         => isset( $data['schema'] ) ? (int) $data['schema'] : 1,
			'class'          => isset( $data['class'] ) && is_string( $data['class'] ) ? $data['class'] : '',
			'requires'       => array_values( array_diff( $list( $data['requires'] ?? array() ), array( 'core' ) ) ),
			'optional'       => $list( $data['optional'] ?? array() ),
			'requiresPlugin' => $list( $data['requiresPlugin'] ?? array() ),
			'defaultEnabled' => ! empty( $data['defaultEnabled'] ),
			'capabilities'   => $list( $data['capabilities'] ?? array() ),
			'rest'           => $list( $data['rest'] ?? array() ),
			'cron'           => $list( $data['cron'] ?? array() ),
			'externalHosts'  => $list( $data['externalHosts'] ?? array() ),
			'settings'       => isset( $data['settings'] ) && is_string( $data['settings'] ) ? $data['settings'] : '',
			'stage'          => isset( $data['stage'] ) && is_string( $data['stage'] ) ? $data['stage'] : '',
		);
	}

	/**
	 * Return all module manifests.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public function manifests(): array {
		$this->discover();
		return $this->manifests;
	}

	/**
	 * Return the module manifest.
	 *
	 * @param string $id Identifier to look up.
	 * @return array<string,mixed>|null
	 */
	public function manifest( string $id ): ?array {
		$this->discover();
		return $this->manifests[ $id ] ?? null;
	}

	/**
	 * Stored on/off state merged with manifest defaults.
	 *
	 * @return array<string,bool>
	 */
	public function states(): array {
		$this->discover();
		$stored = get_option( self::OPTION, array() );
		$stored = is_array( $stored ) ? $stored : array();
		$states = array();
		foreach ( $this->manifests as $id => $manifest ) {
			if ( isset( $stored[ $id ] ) && is_array( $stored[ $id ] ) && array_key_exists( 'enabled', $stored[ $id ] ) ) {
				$states[ $id ] = (bool) $stored[ $id ]['enabled'];
			} else {
				$states[ $id ] = (bool) $manifest['defaultEnabled'];
			}
		}
		return $states;
	}

	/**
	 * Check whether the module is enabled.
	 *
	 * @param string $id Identifier to look up.
	 */
	public function is_enabled( string $id ): bool {
		$states = $this->states();
		return ! empty( $states[ $id ] );
	}

	/**
	 * Enabled and actually loaded in this request (dependencies satisfied).
	 *
	 * @param string $id Identifier to look up.
	 */
	public function is_active( string $id ): bool {
		return isset( $this->loaded[ $id ] );
	}

	/**
	 * Return the loaded module identified by its ID.
	 *
	 * @param string $id Identifier to look up.
	 */
	public function get( string $id ): ?Module {
		return $this->loaded[ $id ] ?? null;
	}

	/**
	 * Reasons why a module cannot run right now. Empty array means it can.
	 *
	 * @param string                  $id Identifier to look up.
	 * @param array<string,bool>|null $states States to check against (defaults to stored states).
	 * @return string[]
	 */
	public function blockers( string $id, ?array $states = null ): array {
		$manifest = $this->manifest( $id );
		if ( null === $manifest ) {
			return array( __( '不明なモジュールです。', 'wp-neco' ) );
		}
		$states  = $states ?? $this->states();
		$reasons = array();
		foreach ( $manifest['requires'] as $dep ) {
			if ( empty( $states[ $dep ] ) ) {
				$dep_manifest = $this->manifest( $dep );
				$reasons[]    = sprintf(
					/* translators: %s: module label */
					__( '必要なモジュール「%s」が無効です。', 'wp-neco' ),
					$dep_manifest ? $dep_manifest['label'] : $dep
				);
			}
		}
		foreach ( $manifest['requiresPlugin'] as $function_name ) {
			if ( ! function_exists( $function_name ) ) {
				$reasons[] = sprintf(
					/* translators: %s: PHP function name provided by the required plugin */
					__( '必要なプラグインが有効ではありません（%s が見つかりません）。', 'wp-neco' ),
					$function_name
				);
			}
		}
		return $reasons;
	}

	/**
	 * Enabled modules that require the given module.
	 *
	 * @param string $id Identifier to look up.
	 * @return string[] Module ids.
	 */
	public function dependents( string $id ): array {
		$out = array();
		foreach ( $this->states() as $other => $enabled ) {
			if ( $enabled && in_array( $id, $this->manifests[ $other ]['requires'], true ) ) {
				$out[] = $other;
			}
		}
		return $out;
	}

	/**
	 * Instantiate, register and boot enabled modules in dependency order.
	 *
	 * @param Plugin $plugin Shared plugin services.
	 */
	public function load_enabled( Plugin $plugin ): void {
		$states = $this->states();
		foreach ( $this->sorted_ids() as $id ) {
			if ( empty( $states[ $id ] ) || isset( $this->loaded[ $id ] ) ) {
				continue;
			}
			// A module whose requirement is not loaded stays off for this request.
			$manifest = $this->manifests[ $id ];
			$ready    = true;
			foreach ( $manifest['requires'] as $dep ) {
				if ( ! isset( $this->loaded[ $dep ] ) ) {
					$ready = false;
					break;
				}
			}
			if ( ! $ready || $this->blockers( $id, $states ) ) {
				continue;
			}
			$module = $this->instantiate( $plugin, $manifest );
			if ( null === $module ) {
				continue;
			}
			$this->loaded[ $id ] = $module;
			if ( '' !== $manifest['settings'] ) {
				$plugin->registry()->load_file( NECO_DIR . $manifest['settings'], $id );
			}
			$module->register();
			$module->boot();
		}
	}

	/**
	 * Construct the module class declared by its manifest.
	 *
	 * @param Plugin              $plugin Shared plugin services.
	 * @param array<string,mixed> $manifest Module manifest.
	 */
	private function instantiate( Plugin $plugin, array $manifest ): ?Module {
		$class = $manifest['class'];
		if ( '' === $class ) {
			$studly = str_replace( ' ', '', ucwords( str_replace( '-', ' ', $manifest['id'] ) ) );
			$class  = 'WPNeco\\Modules\\' . $studly . '\\Module';
		}
		if ( 0 !== strpos( $class, 'WPNeco\\Modules\\' ) || ! class_exists( $class ) || ! is_subclass_of( $class, Module::class ) ) {
			$this->logger->log( 'module.class_missing', array( 'module' => $manifest['id'] ) );
			return null;
		}
		return new $class( $plugin, $manifest );
	}

	/**
	 * Ids sorted so that requirements come first.
	 *
	 * @return string[]
	 */
	private function sorted_ids(): array {
		$sorted  = array();
		$visited = array();
		$visit   = function ( string $id ) use ( &$visit, &$sorted, &$visited ): void {
			if ( isset( $visited[ $id ] ) || ! isset( $this->manifests[ $id ] ) ) {
				return;
			}
			$visited[ $id ] = true;
			foreach ( $this->manifests[ $id ]['requires'] as $dep ) {
				$visit( $dep );
			}
			$sorted[] = $id;
		};
		foreach ( array_keys( $this->manifests ) as $id ) {
			$visit( $id );
		}
		return $sorted;
	}

	/**
	 * Switch a module on or off. Takes effect on the next request.
	 *
	 * @param string $id Identifier to look up.
	 * @param bool   $enabled Whether to enable the feature.
	 * @param Plugin $plugin Shared plugin services.
	 * @return true|WP_Error
	 */
	public function set_enabled( string $id, bool $enabled, Plugin $plugin ) {
		$manifest = $this->manifest( $id );
		if ( null === $manifest ) {
			return new WP_Error( 'neco_unknown_module', __( '不明なモジュールです。', 'wp-neco' ), array( 'status' => 404 ) );
		}
		$states = $this->states();
		if ( $enabled ) {
			$probe        = $states;
			$probe[ $id ] = true;
			$blockers     = $this->blockers( $id, $probe );
			if ( $blockers ) {
				return new WP_Error( 'neco_module_blocked', implode( ' ', $blockers ), array( 'status' => 409 ) );
			}
		} else {
			$dependents = $this->dependents( $id );
			if ( $dependents ) {
				$labels = array_map(
					fn( string $dep ): string => $this->manifests[ $dep ]['label'],
					$dependents
				);
				return new WP_Error(
					'neco_module_in_use',
					sprintf(
						/* translators: %s: comma separated module labels */
						__( '次のモジュールがこのモジュールを必要としています：%s', 'wp-neco' ),
						implode( '、', $labels )
					),
					array( 'status' => 409 )
				);
			}
		}

		if ( ! empty( $states[ $id ] ) === $enabled ) {
			return true;
		}

		$stored        = get_option( self::OPTION, array() );
		$stored        = is_array( $stored ) ? $stored : array();
		$stored[ $id ] = array(
			'enabled' => $enabled,
			'version' => $manifest['version'],
		);
		update_option( self::OPTION, $stored, true );

		// Lifecycle callbacks.
		if ( $enabled ) {
			$module = $this->loaded[ $id ] ?? $this->instantiate( $plugin, $manifest );
			if ( $module ) {
				$module->activate();
			}
		} elseif ( isset( $this->loaded[ $id ] ) ) {
			$this->loaded[ $id ]->deactivate();
		}
		$this->unschedule_cron( $manifest, $enabled );

		$this->logger->log(
			'module.toggle',
			array(
				'module'  => $id,
				'enabled' => $enabled,
			)
		);
		return true;
	}

	/**
	 * Cron hooks declared in module.json are always cleared when a module is switched off.
	 *
	 * @param array<string,mixed> $manifest Module manifest.
	 * @param bool                $enabled Whether to enable the feature.
	 */
	private function unschedule_cron( array $manifest, bool $enabled ): void {
		if ( $enabled ) {
			return;
		}
		foreach ( $manifest['cron'] as $hook ) {
			wp_clear_scheduled_hook( $hook );
		}
	}

	/**
	 * Run activate()/deactivate() on every enabled module (plugin activation/deactivation).
	 *
	 * @param string $method HTTP method.
	 * @param Plugin $plugin Shared plugin services.
	 */
	public function run_lifecycle( string $method, Plugin $plugin ): void {
		if ( ! in_array( $method, array( 'activate', 'deactivate' ), true ) ) {
			return;
		}
		$states = $this->states();
		foreach ( $this->sorted_ids() as $id ) {
			if ( empty( $states[ $id ] ) ) {
				continue;
			}
			$module = $this->loaded[ $id ] ?? $this->instantiate( $plugin, $this->manifests[ $id ] );
			if ( $module ) {
				$module->{$method}();
			}
			if ( 'deactivate' === $method ) {
				$this->unschedule_cron( $this->manifests[ $id ], false );
			}
		}
	}

	/**
	 * Hosts that enabled modules declared for outbound requests.
	 *
	 * @return array<string,string[]> module id => hosts
	 */
	public function external_hosts(): array {
		$out = array();
		foreach ( $this->states() as $id => $enabled ) {
			if ( $enabled && $this->manifests[ $id ]['externalHosts'] ) {
				$out[ $id ] = $this->manifests[ $id ]['externalHosts'];
			}
		}
		return $out;
	}
}
