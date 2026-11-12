<?php
/**
 * Short-lived exclusive leases backed by the options table's unique key.
 *
 * INSERT IGNORE is atomic on option_name, and an expired lease is taken over with a
 * compare-and-swap UPDATE, so a crashed request cannot hold a lock forever.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Lock;

defined( 'ABSPATH' ) || exit;

/**
 * Short-lived exclusive leases backed by the options table's unique key.
 */
final class Lock {

	private const PREFIX = 'neco_lock_';

	/**
	 * Acquire a lease atomically, taking over an expired lease if needed.
	 *
	 * @param string $key Lock name (letters, digits, "_", "-", ".").
	 * @param int    $ttl Seconds until the lease may be taken over.
	 * @return string|null Lease token to pass to release(), or null when the lock is held by someone else.
	 */
	public function acquire( string $key, int $ttl = 300 ): ?string {
		global $wpdb;

		$name = $this->name( $key );
		if ( null === $name ) {
			return null;
		}
		$ttl   = max( 1, min( 3600, $ttl ) );
		$lease = ( time() + $ttl ) . ':' . wp_generate_uuid4();

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Atomic lease ownership requires conditional SQL and uncached state; no Options API cache is used.
		$inserted = $wpdb->query(
			$wpdb->prepare(
				"INSERT IGNORE INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s, %s, 'off')",
				$name,
				$lease
			)
		);
		if ( 1 === $inserted ) {
			return $lease;
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Atomic lease ownership requires conditional SQL and uncached state; no Options API cache is used.
		$current = $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $name ) );
		if ( ! is_string( $current ) || (int) $current >= time() ) {
			return null;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Atomic lease ownership requires conditional SQL and uncached state; no Options API cache is used.
		$updated = $wpdb->query(
			$wpdb->prepare(
				"UPDATE {$wpdb->options} SET option_value = %s WHERE option_name = %s AND option_value = %s",
				$lease,
				$name,
				$current
			)
		);
		return 1 === $updated ? $lease : null;
	}

	/**
	 * Release a lease only when its ownership token matches.
	 *
	 * @param string $key Storage or property key.
	 * @param string $lease Lock ownership token.
	 */
	public function release( string $key, string $lease ): void {
		global $wpdb;

		$name = $this->name( $key );
		if ( null === $name ) {
			return;
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching -- Atomic lease ownership requires conditional SQL and uncached state; no Options API cache is used.
		$wpdb->query(
			$wpdb->prepare(
				"DELETE FROM {$wpdb->options} WHERE option_name = %s AND option_value = %s",
				$name,
				$lease
			)
		);
	}

	/**
	 * Run a callback while holding the lock.
	 *
	 * @param string           $key Storage or property key.
	 * @param int              $ttl Lifetime in seconds.
	 * @param callable():mixed $callback Operation callback.
	 * @return mixed|null The callback result, or null when the lock could not be taken.
	 */
	public function with( string $key, int $ttl, callable $callback ) {
		$lease = $this->acquire( $key, $ttl );
		if ( null === $lease ) {
			return null;
		}
		try {
			return $callback();
		} finally {
			$this->release( $key, $lease );
		}
	}

	/**
	 * Validate and prefix a lock name.
	 *
	 * @param string $key Storage or property key.
	 */
	private function name( string $key ): ?string {
		if ( ! preg_match( '/^[A-Za-z0-9_.-]{1,120}$/', $key ) ) {
			return null;
		}
		return self::PREFIX . $key;
	}
}
