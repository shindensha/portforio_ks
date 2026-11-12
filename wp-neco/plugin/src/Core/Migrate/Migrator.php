<?php
/**
 * Schema versions and step-by-step migrations per component.
 *
 * Each component (core or a module id) registers numbered steps. The stored version
 * only advances after a step succeeds, so a failed step is retried on the next run
 * and later steps never run on top of a broken one.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Migrate;

use WPNeco\Core\Lock\Lock;
use WPNeco\Core\Log\Logger;
use Throwable;

defined( 'ABSPATH' ) || exit;

/**
 * Schema versions and step-by-step migrations per component.
 */
final class Migrator {

	public const OPTION = 'neco_schema_versions';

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
	 * Steps.
	 *
	 * @var array<string,array<int,callable>> component => version => step
	 */
	private array $steps = array();

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param Lock   $lock Lock.
	 * @param Logger $logger Audit logger.
	 */
	public function __construct( Lock $lock, Logger $logger ) {
		$this->lock   = $lock;
		$this->logger = $logger;
	}

	/**
	 * Register a versioned migration step for a component.
	 *
	 * @param string   $component "core" or a module id.
	 * @param int      $version Schema version this step upgrades to (1, 2, 3 ...).
	 * @param callable $step Returns void; throw to signal failure.
	 */
	public function add( string $component, int $version, callable $step ): void {
		$this->steps[ $component ][ $version ] = $step;
	}

	/**
	 * Register the core schema migrations.
	 */
	public function register_core(): void {
		if ( isset( $this->steps['core'][1] ) ) {
			return;
		}
		$this->add( 'core', 1, array( $this, 'core_1_create_log_table' ) );
	}

	/**
	 * Return the applied component migration versions.
	 *
	 * @return array<string,int>
	 */
	public function versions(): array {
		$stored = get_option( self::OPTION, array() );
		return is_array( $stored ) ? array_map( 'intval', $stored ) : array();
	}

	/**
	 * Highest registered version for a component.
	 *
	 * @param string $component Component.
	 */
	public function target( string $component ): int {
		return empty( $this->steps[ $component ] ) ? 0 : max( array_keys( $this->steps[ $component ] ) );
	}

	/**
	 * Return migrations newer than the stored versions.
	 */
	public function pending(): bool {
		$versions = $this->versions();
		foreach ( array_keys( $this->steps ) as $component ) {
			if ( ( $versions[ $component ] ?? 0 ) < $this->target( $component ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Run pending steps. Cheap when nothing is pending (one autoloaded option read).
	 *
	 * @param bool $force Run even outside admin/cron/CLI (used on activation).
	 */
	public function maybe_run( bool $force = false ): void {
		if ( ! $this->pending() ) {
			return;
		}
		// Front-end visitors never pay for migrations.
		if ( ! $force && ! is_admin() && ! wp_doing_cron() && ! ( defined( 'WP_CLI' ) && WP_CLI ) ) {
			return;
		}
		$this->lock->with( 'migrate', 120, array( $this, 'run' ) );
	}

	/**
	 * Run pending migrations and persist successful versions.
	 */
	public function run(): void {
		$versions = $this->versions();
		foreach ( $this->steps as $component => $steps ) {
			ksort( $steps );
			foreach ( $steps as $version => $step ) {
				if ( ( $versions[ $component ] ?? 0 ) >= $version ) {
					continue;
				}
				try {
					$step();
				} catch ( Throwable $e ) {
					$this->logger->log(
						'migrate.failed',
						array(
							'component' => $component,
							'version'   => $version,
							'message'   => $e->getMessage(),
						)
					);
					break; // Do not run later steps of this component.
				}
				$versions[ $component ] = $version;
				update_option( self::OPTION, $versions, true );
				$this->logger->log(
					'migrate.done',
					array(
						'component' => $component,
						'version'   => $version,
					)
				);
			}
		}
	}

	/**
	 * Create and verify the audit log table.
	 *
	 * @throws \RuntimeException When the audit log table could not be created.
	 */
	public function core_1_create_log_table(): void {
		global $wpdb;

		require_once ABSPATH . 'wp-admin/includes/upgrade.php';

		$table   = Logger::table();
		$charset = $wpdb->get_charset_collate();
		dbDelta(
			"CREATE TABLE {$table} (
				id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
				event varchar(80) NOT NULL DEFAULT '',
				user_id bigint(20) unsigned NOT NULL DEFAULT 0,
				context longtext NOT NULL,
				created_at datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
				PRIMARY KEY  (id),
				KEY event (event),
				KEY created_at (created_at)
			) {$charset};"
		);

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		if ( $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) ) !== $table ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.SchemaChange -- Reports a failed migration; this statement does not change the schema.
			throw new \RuntimeException( 'Could not create the log table.' );
		}
	}
}
