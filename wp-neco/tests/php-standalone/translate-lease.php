<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) of the translation job lease: a long translation
 * renews its lease and can still save after the deadline when nobody took it over; a screen
 * that was taken over (the token changed) can neither renew nor save; the same save sent again
 * returns the saved draft; the message tells the item's state.
 * Run: php tests/php-standalone/translate-lease.php
 */

namespace WPNeco {
	/** Stand-in for the plugin: a lock that is always free. */
	final class Plugin {
		public static function instance(): self {
			return new self();
		}
		public function lock(): object {
			return new class() {
				public function acquire( string $key, int $ttl ) {
					return 'lease';
				}
				public function release( string $key, $lease ): void {}
			};
		}
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}
	require __DIR__ . '/wp-stubs.php';
	if ( ! defined( 'ARRAY_A' ) ) {
		define( 'ARRAY_A', 'ARRAY_A' );
	}
	function get_edit_post_link( $id, $context = 'display' ) {
		return 'https://example.test/wp-admin/post.php?post=' . $id . '&action=edit';
	}
	if ( ! class_exists( 'WP_Error' ) ) {
		/** Minimal WP_Error. */
		class WP_Error {
			public function __construct( private string $code = '', private string $message = '', private $data = null ) {}
			public function get_error_code(): string {
				return $this->code;
			}
			public function get_error_message(): string {
				return $this->message;
			}
		}
		function is_wp_error( $thing ): bool {
			return $thing instanceof WP_Error;
		}
	}

	/** One item row in memory; understands the few queries the lease code sends. */
	final class Fake_Wpdb {
		public string $prefix = 'wp_';
		public array $row     = array();
		public function prepare( string $query, ...$args ): array {
			return array( $query, $args );
		}
		public function get_row( $prepared, $output = null ) {
			return (int) $prepared[1][0] === (int) $this->row['id'] ? $this->row : null;
		}
		public function query( $prepared ) {
			[ $sql, $args ] = $prepared;
			if ( str_contains( $sql, 'SET lease_until' ) ) {
				if ( 'leased' === $this->row['status'] && $this->row['lease_token'] === $args[2] && (int) $args[1] === (int) $this->row['id'] ) {
					$this->row['lease_until'] = $args[0];
					return 1;
				}
				return 0;
			}
			return 0;
		}
		public function update( string $table, array $data, array $where ) {
			$this->row = array_merge( $this->row, $data );
			return 1;
		}
	}
	$GLOBALS['wpdb']       = new Fake_Wpdb();
	$GLOBALS['wpdb']->row = array(
		'id'          => 7,
		'status'      => 'leased',
		'lease_token' => 'tokenA',
		'lease_until' => '2000-01-01 00:00:00', // Past the deadline.
		'attempts'    => 1,
	);
	require __DIR__ . '/../../plugin/src/Modules/Translate/Schema.php';
	require __DIR__ . '/../../plugin/src/Modules/Translate/Jobs.php';
	$jobs = WPNeco\Modules\Translate\Jobs::class;

	$r = $jobs::renew( 7, 'tokenA' );
	check( 'past the deadline, nobody took over: the lease is renewed', ! is_wp_error( $r ) && $GLOBALS['wpdb']->row['lease_until'] > gmdate( 'Y-m-d H:i:s' ), print_r( $r, true ) );
	check( 'renewed for about 5 minutes', abs( strtotime( $GLOBALS['wpdb']->row['lease_until'] . ' UTC' ) - ( time() + $jobs::LEASE_SECONDS ) ) <= 5 );
	$GLOBALS['wpdb']->row['lease_until'] = '2000-01-01 00:00:00';
	$r = $jobs::fail( 7, 'tokenA', 'テスト' );
	check( 'past the deadline, nobody took over: the screen can still report its result', ! is_wp_error( $r ) && 'pending' === $r['status'], print_r( $r, true ) );

	// Another screen took the item over (new token).
	$GLOBALS['wpdb']->row = array_merge( $GLOBALS['wpdb']->row, array( 'status' => 'leased', 'lease_token' => 'tokenB', 'lease_until' => gmdate( 'Y-m-d H:i:s', time() + 300 ) ) );
	$r = $jobs::renew( 7, 'tokenA' );
	check( 'taken over: the old screen cannot renew', is_wp_error( $r ) && 'neco_tr_lease' === $r->get_error_code() );
	$r = $jobs::fail( 7, 'tokenA', 'x' );
	check( 'taken over: the old screen cannot report', is_wp_error( $r ) && 'neco_tr_lease' === $r->get_error_code() && 'tokenB' === $GLOBALS['wpdb']->row['lease_token'] );
	check( 'an empty token is never accepted', is_wp_error( $jobs::renew( 7, '' ) ) );
	$r = $jobs::renew( 7, 'tokenB' );
	check( 'the screen holding the item renews it', ! is_wp_error( $r ) );
	$GLOBALS['wpdb']->row['status'] = 'done';
	check( 'a finished item cannot be renewed', is_wp_error( $jobs::renew( 7, 'tokenB' ) ) );

	// Messages tell the state.
	$GLOBALS['wpdb']->row = array_merge( $GLOBALS['wpdb']->row, array( 'status' => 'leased', 'lease_token' => 'tokenC', 'attempts' => 2 ) );
	$r = $jobs::renew( 7, 'tokenA' );
	check( 'taken over: the message says so, with the attempt', is_wp_error( $r ) && str_contains( $r->get_error_message(), '引き継ぎました' ) && str_contains( $r->get_error_message(), '2 回目' ), is_wp_error( $r ) ? $r->get_error_message() : '' );
	$GLOBALS['wpdb']->row = array_merge( $GLOBALS['wpdb']->row, array( 'status' => 'failed', 'lease_token' => '' ) );
	$r = $jobs::complete( 7, 'tokenC', array() );
	check( 'cancelled (failed): the message says so and how to retry', is_wp_error( $r ) && str_contains( $r->get_error_message(), '取り消されています' ) && str_contains( $r->get_error_message(), '失敗' ) && str_contains( $r->get_error_message(), '再試行' ), is_wp_error( $r ) ? $r->get_error_message() : '' );

	// The same save sent again (e.g. a request retried on the way): the saved draft is returned.
	$GLOBALS['wpdb']->row = array_merge( $GLOBALS['wpdb']->row, array( 'status' => 'done', 'lease_token' => 'tokenD', 'result_post_id' => 42 ) );
	$r = $jobs::complete( 7, 'tokenD', array() );
	check( 'repeated save: the saved draft is returned', ! is_wp_error( $r ) && 42 === $r['postId'] && ! empty( $r['repeated'] ), print_r( $r, true ) );
	$r = $jobs::complete( 7, 'tokenX', array() );
	check( 'a finished item: another token gets "already translated"', is_wp_error( $r ) && str_contains( $r->get_error_message(), '翻訳済み' ), is_wp_error( $r ) ? $r->get_error_message() : '' );

	echo $failures ? "\n$failures FAILED\n" : "\nall translate lease checks passed\n";
	exit( $failures ? 1 : 0 );
}
