<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) of the translation job lease: a long translation
 * renews its lease and can still save after the deadline when nobody took it over; a screen
 * that was taken over (the token changed) can neither renew nor save; the same save sent again
 * returns the saved draft; the message tells the item's state; the lease keeps the key the screen
 * sent, and an item already taken is never taken again (even when the read was stale).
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

namespace WPNeco\Core\Rest {
	/** Stand-in for the REST base class. */
	abstract class BaseController {}
}

namespace WPNeco\Core\I18n {
	/** Stand-in: languages of posts. */
	final class Languages {
		public static function of_post( int $id ): string {
			return 'ja';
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
	function current_time( $type, $gmt = 0 ) {
		return gmdate( 'Y-m-d H:i:s' );
	}
	function get_current_user_id() {
		return 1;
	}
	function current_user_can( ...$args ) {
		return true;
	}
	function mysql_to_rfc3339( $d ) {
		return $d;
	}
	function get_the_title( $id ) {
		return '原文';
	}
	/** Minimal WP_Post. */
	final class WP_Post {
		public int $ID;
		public string $post_type    = 'post';
		public string $post_title   = '原文';
		public string $post_excerpt = '';
		public string $post_content = '本文';
	}
	function get_post( $id ) {
		$post     = new WP_Post();
		$post->ID = (int) $id;
		return $post;
	}
	function get_post_type_object( $type ) {
		return (object) array( 'cap' => (object) array( 'create_posts' => 'edit_posts' ) );
	}
	function wp_generate_password( $length = 12, $special = true, $extra = false ) {
		return substr( bin2hex( random_bytes( 32 ) ), 0, $length );
	}
	function get_preview_post_link( $post ) {
		return "https://example.test/?preview=true";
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
		public array $job      = array( 'id' => 3, 'created_by' => 1, 'status' => 'open', 'source_lang' => 'ja', 'target_langs' => '["en"]', 'created_at' => '2026-11-16 00:00:00' );
		public bool $stale     = false; // The "free item" read returns the row even when it is taken.
		private function free( string $now ): bool {
			return 'pending' === $this->row['status'] || ( 'leased' === $this->row['status'] && $this->row['lease_until'] < $now );
		}
		public function get_row( $prepared, $output = null ) {
			[ $sql, $args ] = $prepared;
			if ( str_contains( $sql, 'neco_tr_jobs' ) ) {
				return $this->job;
			}
			if ( str_contains( $sql, "status = 'pending' OR" ) ) {
				return ( $this->stale || $this->free( $args[1] ) ) ? $this->row : null;
			}
			return (int) $args[0] === (int) $this->row['id'] ? $this->row : null;
		}
		public function get_results( $prepared, $output = null ) {
			return array();
		}
		public function get_var( $prepared ) {
			return in_array( $this->row['status'], array( 'pending', 'leased' ), true ) ? 1 : 0;
		}
		public function query( $prepared ) {
			[ $sql, $args ] = $prepared;
			if ( str_contains( $sql, "SET status = 'leased'" ) ) {
				if ( (int) $args[4] === (int) $this->row['id'] && $this->free( $args[5] ) ) {
					$this->row = array_merge( $this->row, array( 'status' => 'leased', 'lease_token' => $args[0], 'lease_until' => $args[1], 'source_hash' => $args[2], 'attempts' => $args[3] ) );
					return 1;
				}
				return 0;
			}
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
	require __DIR__ . '/../../plugin/src/Modules/Translate/Hashes.php';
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

	// Leasing: the key the screen sent is the token; a taken item is never taken again.
	$GLOBALS['wpdb']->row = array( 'id' => 9, 'job_id' => 3, 'post_id' => 5, 'target_lang' => 'en', 'status' => 'pending', 'lease_token' => '', 'lease_until' => null, 'attempts' => 0, 'source_hash' => '', 'result_post_id' => 0 );
	$key = str_repeat( 'a1', 16 );
	$r   = $jobs::lease( 3, $key );
	check( 'lease: the screen\'s key becomes the token (returned and recorded)', is_array( $r ) && $key === $r['token'] && $key === $GLOBALS['wpdb']->row['lease_token'] && 1 === (int) $GLOBALS['wpdb']->row['attempts'], print_r( $r, true ) );
	$GLOBALS['wpdb']->stale = true;
	$r = $jobs::lease( 3, str_repeat( 'b2', 16 ) );
	$GLOBALS['wpdb']->stale = false;
	check( 'lease: a stale read cannot take the item again (token and attempt unchanged)', is_wp_error( $r ) && 'neco_locked' === $r->get_error_code() && $key === $GLOBALS['wpdb']->row['lease_token'] && 1 === (int) $GLOBALS['wpdb']->row['attempts'], is_wp_error( $r ) ? $r->get_error_message() : print_r( $r, true ) );
	$r = $jobs::renew( 9, $key );
	check( 'lease: the screen renews with its own key', ! is_wp_error( $r ) );
	$GLOBALS['wpdb']->row['lease_token'] = 'zzzzzzzzzzzzzzzzzz';
	$r = $jobs::renew( 9, $key );
	check( 'mismatch: the message shows both keys (start only)', is_wp_error( $r ) && str_contains( $r->get_error_message(), 'a1a1a1…' ) && str_contains( $r->get_error_message(), 'zzzzzz…' ) && ! str_contains( $r->get_error_message(), $key ), is_wp_error( $r ) ? $r->get_error_message() : '' );
	$GLOBALS['wpdb']->row = array_merge( $GLOBALS['wpdb']->row, array( 'status' => 'pending', 'lease_token' => '' ) );
	$r = $jobs::lease( 3, 'bad key!' );
	check( 'lease: an invalid key is replaced by one made on the server', is_array( $r ) && 32 === strlen( $r['token'] ) && $r['token'] === $GLOBALS['wpdb']->row['lease_token'], print_r( $r, true ) );

	// REST: the lease key is not sent back (a security function on the way could rewrite values
	// named "token"); the answer says whether the screen's key was recorded. Saves accept the
	// key as "lease" (and "token" from older screens).
	if ( ! class_exists( 'WP_REST_Request' ) ) {
		/** Minimal request. */
		class WP_REST_Request implements ArrayAccess {
			public function __construct( private array $p = array() ) {}
			public function offsetExists( $k ): bool {
				return isset( $this->p[ $k ] );
			}
			public function offsetGet( $k ): mixed {
				return $this->p[ $k ] ?? '';
			}
			public function offsetSet( $k, $v ): void {
				$this->p[ $k ] = $v;
			}
			public function offsetUnset( $k ): void {
				unset( $this->p[ $k ] );
			}
		}
	}
	$GLOBALS['wpdb']->row = array( 'id' => 11, 'job_id' => 3, 'post_id' => 5, 'target_lang' => 'en', 'status' => 'pending', 'lease_token' => '', 'lease_until' => null, 'attempts' => 0, 'source_hash' => '', 'result_post_id' => 0 );
	require_once __DIR__ . '/../../plugin/src/Modules/Translate/RestController.php';
	$rest   = ( new ReflectionClass( WPNeco\Modules\Translate\RestController::class ) )->newInstanceWithoutConstructor();
	$key    = str_repeat( 'c3', 16 );
	$answer = $rest->lease( new WP_REST_Request( array( 'id' => 3, 'lease' => $key ) ) );
	check( 'REST lease: the key is recorded and reported as accepted', is_array( $answer ) && true === $answer['keyAccepted'] && true === $answer['keyReceived'] && $key === $GLOBALS['wpdb']->row['lease_token'], print_r( $answer, true ) );
	check( 'REST lease: the answer does not carry the key (nothing on the way can change it)', ! isset( $answer['item']['token'] ) && ! str_contains( json_encode( $answer ), $key ) );
	$r = $rest->renew( new WP_REST_Request( array( 'id' => 11, 'lease' => $key ) ) );
	check( 'REST renew with "lease"', ! is_wp_error( $r ), is_wp_error( $r ) ? $r->get_error_message() : '' );
	$r = $rest->renew( new WP_REST_Request( array( 'id' => 11, 'token' => $key ) ) );
	check( 'REST renew with "token" (older screens)', ! is_wp_error( $r ) );
	$GLOBALS['wpdb']->row = array_merge( $GLOBALS['wpdb']->row, array( 'status' => 'pending', 'lease_token' => '' ) );
	$answer = $rest->lease( new WP_REST_Request( array( 'id' => 3 ) ) );
	check( 'REST lease without a key: reported as not received (the screen stops with a clear message)', is_array( $answer ) && false === $answer['keyAccepted'] && false === $answer['keyReceived'] );

	// WP-NECO's REST answers carry no-cache headers (a host's proxy cache must not keep them).
	if ( ! class_exists( 'WP_HTTP_Response' ) ) {
		/** Minimal response. */
		class WP_HTTP_Response {
			public array $headers = array();
			public function header( $key, $value ) {
				$this->headers[ $key ] = $value;
			}
		}
	}
	$request = new class() {
		public string $route = '/neco/v1/translate/jobs/3/lease';
		public function get_route() {
			return $this->route;
		}
	};
	require __DIR__ . '/../../plugin/src/Core/Rest/NoCache.php';
	$out = WPNeco\Core\Rest\NoCache::headers( new WP_HTTP_Response(), null, $request );
	check( 'neco/v1 answers: not kept by proxy caches (X-Accel-Expires: 0, no-store)', '0' === ( $out->headers['X-Accel-Expires'] ?? '' ) && str_contains( $out->headers['Cache-Control'] ?? '', 'no-store' ) && str_contains( $out->headers['Cache-Control'] ?? '', 'private' ) );
	$request->route = '/wp/v2/posts';
	$out            = WPNeco\Core\Rest\NoCache::headers( new WP_HTTP_Response(), null, $request );
	check( 'other REST answers are left alone', array() === $out->headers );

	echo $failures ? "\n$failures FAILED\n" : "\nall translate lease checks passed\n";
	exit( $failures ? 1 : 0 );
}
