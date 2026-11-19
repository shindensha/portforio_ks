<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) for the translation structure check: an
 * attribute equal to its block type's default means the same written or left out.
 * Run: php tests/php-standalone/translate-validator.php
 */

namespace WPNeco\Core\Security {
	final class ContentStructure {
		public static function attributes( array $a, array $p ): array {
			return $a;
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
	final class WP_Block_Type_Registry {
		public static function get_instance(): self {
			return new self();
		}
		public function get_registered( string $name ) {
			$types = array(
				'core/heading'      => array( 'level' => array( 'type' => 'number', 'default' => 2 ) ),
				'neco/shaped-cover' => array(
					'textColor' => array( 'type' => 'string', 'default' => '#ffffff' ),
					'shape'     => array( 'type' => 'object', 'default' => array( 'top' => 'none', 'bottom' => 'wave' ) ),
				),
			);
			return isset( $types[ $name ] ) ? (object) array( 'attributes' => $types[ $name ] ) : null;
		}
	}
	require __DIR__ . '/../../plugin/src/Modules/Translate/Validator.php';
	$v = WPNeco\Modules\Translate\Validator::class;
	check( 'default level is removed (written = left out)', array() === $v::without_defaults( 'core/heading', array( 'level' => 2 ) ) );
	check( 'a non-default level stays', array( 'level' => 3 ) === $v::without_defaults( 'core/heading', array( 'level' => 3 ) ) );
	check( 'default objects compare without key order', array() === $v::without_defaults( 'neco/shaped-cover', array( 'shape' => array( 'bottom' => 'wave', 'top' => 'none' ), 'textColor' => '#ffffff' ) ) );
	check( 'a changed setting is still a difference', array( 'textColor' => '#ff0000' ) === $v::without_defaults( 'neco/shaped-cover', array( 'textColor' => '#ff0000' ) ) );
	check( 'unknown blocks keep everything', array( 'a' => 1 ) === $v::without_defaults( 'x/y', array( 'a' => 1 ) ) );
	echo $failures ? "\n{$failures} failed\n" : "\nall translate validator checks passed\n";
	exit( $failures ? 1 : 0 );
}
