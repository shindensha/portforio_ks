<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) for the lock of 「ひな形からサイトを作る」.
 *
 * SQLite Database Integration (3.1.3) answers SELECT GET_LOCK(…) with the string "1=1"; the
 * builder must then use its options-table lock instead of reporting "作成処理中" forever.
 * The options table here is a real SQLite database (PDO); INSERT IGNORE is translated to
 * INSERT OR IGNORE as the integration does. A MySQL-like database is simulated too.
 * Run: php tests/php-standalone/builder-lock.php
 */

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
	function __( $s ) {
		return $s;
	}
	class WP_Error {
	}
	class WP_REST_Request {
	}
	class WP_REST_Server {
	}

	/** wpdb over a SQLite database, answering GET_LOCK like SQLite Database Integration. */
	final class Sqlite_Wpdb {
		public string $options = 'wp_options';
		public int $rows_affected = 0;
		public array $log = array();
		public function __construct( public PDO $pdo, public $get_lock = '1=1' ) {
			$pdo->exec( 'CREATE TABLE IF NOT EXISTS wp_options (option_id INTEGER PRIMARY KEY AUTOINCREMENT, option_name TEXT NOT NULL UNIQUE, option_value TEXT NOT NULL, autoload TEXT NOT NULL DEFAULT "yes")' );
		}
		public function suppress_errors( $on = true ) {
			return false;
		}
		public function prepare( string $sql, ...$args ): string {
			$args = array_map( fn( $a ) => $this->pdo->quote( (string) $a ), $args );
			return vsprintf( str_replace( '%s', '%s', $sql ), $args );
		}
		private function translate( string $sql ): string {
			return preg_replace( '/^INSERT IGNORE/i', 'INSERT OR IGNORE', $sql );
		}
		public function get_var( string $sql ) {
			$this->log[] = $sql;
			if ( preg_match( '/GET_LOCK|RELEASE_LOCK/', $sql ) ) {
				return $this->get_lock;
			}
			$value = $this->pdo->query( $this->translate( $sql ) )->fetchColumn();
			return false === $value ? null : (string) $value;
		}
		public function query( string $sql ) {
			$this->log[] = $sql;
			$this->rows_affected = $this->pdo->exec( $this->translate( $sql ) );
			return $this->rows_affected;
		}
	}

	/** wpdb of a MySQL server: GET_LOCK is held per connection (shared state here). */
	final class Mysql_Wpdb {
		public string $options = 'wp_options';
		public int $rows_affected = 0;
		public static array $locks = array();
		public array $log = array();
		public function __construct( public string $connection ) {
		}
		public function suppress_errors( $on = true ) {
			return false;
		}
		public function prepare( string $sql, ...$args ): string {
			return vsprintf( $sql, array_map( fn( $a ) => "'" . $a . "'", $args ) );
		}
		public function get_var( string $sql ) {
			$this->log[] = $sql;
			preg_match( "/'([^']+)'/", $sql, $m );
			if ( str_contains( $sql, 'RELEASE_LOCK' ) ) {
				unset( self::$locks[ $m[1] ] );
				return '1';
			}
			if ( isset( self::$locks[ $m[1] ] ) && self::$locks[ $m[1] ] !== $this->connection ) {
				return '0';
			}
			self::$locks[ $m[1] ] = $this->connection;
			return '1';
		}
		public function query( string $sql ) {
			$this->log[] = $sql;
			return 0;
		}
	}

	require __DIR__ . '/../../plugin/src/Modules/Studio/SiteBuilder.php';
	$b = WPNeco\Modules\Studio\SiteBuilder::class;

	check( "GET_LOCK result '1' is held", 'held' === $b::lock_result( '1' ) && 'held' === $b::lock_result( 1 ) );
	check( "GET_LOCK result '0' is busy", 'busy' === $b::lock_result( '0' ) );
	check( "GET_LOCK result '1=1' (SQLite) is unsupported", 'unsupported' === $b::lock_result( '1=1' ) );
	check( 'GET_LOCK result NULL is unsupported', 'unsupported' === $b::lock_result( null ) );

	// ---- SQLite: two requests (two connections to the same file) ----
	$file = tempnam( sys_get_temp_dir(), 'neco-lock' );
	$a    = new Sqlite_Wpdb( new PDO( 'sqlite:' . $file ) );
	$c    = new Sqlite_Wpdb( new PDO( 'sqlite:' . $file ) );
	$key  = 'neco_builder_test';
	$mode = $b::acquire( $a, $key );
	check( 'SQLite ("1=1"): the first request gets the options-table lock', 'option' === $mode, var_export( $mode, true ) );
	check( 'SQLite: a second request at the same time is told to wait', null === $b::acquire( $c, $key ) );
	$b::release( $a, $key, 'option' );
	check( 'SQLite: the lock row is removed on release', '0' === (string) $a->pdo->query( "SELECT COUNT(*) FROM wp_options WHERE option_name = 'neco_builder_test'" )->fetchColumn() );
	check( 'SQLite: after release the retry gets the lock (resend works)', 'option' === $b::acquire( $c, $key ) );
	$b::release( $c, $key, 'option' );

	// A lock row left by a crashed request is taken over after LOCK_STALE seconds.
	$a->pdo->exec( "INSERT INTO wp_options (option_name, option_value, autoload) VALUES ('neco_builder_test', '" . ( time() - $b::LOCK_STALE - 5 ) . "', 'no')" );
	check( 'SQLite: a stale lock row is taken over', 'option' === $b::acquire( $c, $key ) );
	check( 'SQLite: the taken-over lock still blocks others', null === $b::acquire( $a, $key ) );
	$b::release( $c, $key, 'option' );

	// Other unexpected answers (NULL) also fall back to the row lock.
	$n = new Sqlite_Wpdb( new PDO( 'sqlite:' . $file ), null );
	check( 'NULL from GET_LOCK falls back to the row lock', 'option' === $b::acquire( $n, $key ) );
	$b::release( $n, $key, 'option' );
	unlink( $file );

	// ---- MySQL: advisory lock per connection ----
	$m1 = new Mysql_Wpdb( 'one' );
	$m2 = new Mysql_Wpdb( 'two' );
	check( 'MySQL: the first request holds GET_LOCK', 'mysql' === $b::acquire( $m1, $key ) );
	check( 'MySQL: a second connection is told to wait', null === $b::acquire( $m2, $key ) );
	check( 'MySQL: no options row is written', ! preg_grep( '/INSERT/', array_merge( $m1->log, $m2->log ) ) );
	$b::release( $m1, $key, 'mysql' );
	check( 'MySQL: after release the second connection gets it', 'mysql' === $b::acquire( $m2, $key ) );

	echo $failures ? "\n{$failures} failed\n" : "\nall builder lock checks passed\n";
	exit( $failures ? 1 : 0 );
}
