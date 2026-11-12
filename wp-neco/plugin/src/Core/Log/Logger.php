<?php
/**
 * Audit log for important changes (modules, settings, outbound requests).
 *
 * Secrets are redacted before anything is written. Rows older than the retention
 * period are removed by the daily cleanup.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Log;

use WPNeco\Core\Security\Secrets;

defined( 'ABSPATH' ) || exit;

/**
 * Audit log for important changes (modules, settings, outbound requests).
 */
final class Logger {

	public const TABLE          = 'neco_log';
	public const RETENTION_DAYS = 90;

	/**
	 * Return the audit log table name.
	 */
	public static function table(): string {
		global $wpdb;
		return $wpdb->prefix . self::TABLE;
	}

	/**
	 * Write an audit event with secret values removed.
	 *
	 * @param string              $event Dot separated event name, e.g. "module.toggle".
	 * @param array<string,mixed> $context Extra data. Secret-looking keys are redacted.
	 */
	public function log( string $event, array $context = array() ): void {
		global $wpdb;

		if ( ! $this->table_exists() ) {
			return;
		}
		$event = substr( preg_replace( '/[^a-z0-9._-]/', '', strtolower( $event ) ), 0, 80 );
		$json  = wp_json_encode( Secrets::redact( $context ) );
		if ( false === $json ) {
			$json = '{}';
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- custom table.
		$wpdb->insert(
			self::table(),
			array(
				'event'      => $event,
				'user_id'    => get_current_user_id(),
				'context'    => mb_substr( $json, 0, 8000 ),
				'created_at' => current_time( 'mysql', true ),
			),
			array( '%s', '%d', '%s', '%s' )
		);
	}

	/**
	 * Return the most recent audit log entries.
	 *
	 * @param int    $limit Maximum number of results.
	 * @param string $event_prefix Event prefix.
	 * @return array<int,array<string,mixed>>
	 */
	public function recent( int $limit = 50, string $event_prefix = '' ): array {
		global $wpdb;

		if ( ! $this->table_exists() ) {
			return array();
		}
		$limit = max( 1, min( 500, $limit ) );
		$table = self::table();
		// phpcs:disable WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery -- table name is fixed.
		if ( '' !== $event_prefix ) {
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					"SELECT id, event, user_id, context, created_at FROM {$table} WHERE event LIKE %s ORDER BY id DESC LIMIT %d",
					$wpdb->esc_like( $event_prefix ) . '%',
					$limit
				),
				ARRAY_A
			);
		} else {
			$rows = $wpdb->get_results(
				$wpdb->prepare( "SELECT id, event, user_id, context, created_at FROM {$table} ORDER BY id DESC LIMIT %d", $limit ),
				ARRAY_A
			);
		}
		// phpcs:enable
		return is_array( $rows ) ? $rows : array();
	}

	/**
	 * Delete audit log entries outside the retention period.
	 */
	public function cleanup(): void {
		global $wpdb;

		if ( ! $this->table_exists() ) {
			return;
		}
		$table = self::table();
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.DirectDatabaseQuery
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$table} WHERE created_at < %s", gmdate( 'Y-m-d H:i:s', time() - self::RETENTION_DAYS * DAY_IN_SECONDS ) ) );
	}

	/**
	 * Check whether the audit log table exists.
	 */
	private function table_exists(): bool {
		static $exists = null;
		if ( null === $exists || false === $exists ) {
			global $wpdb;
			$table = self::table();
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$exists = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) ) === $table;
		}
		return $exists;
	}
}
