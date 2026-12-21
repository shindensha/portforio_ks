<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) for 「すぐ使えるブロック」: every motion setting in
 * theme/patterns/ready-*.php goes through the real motion normalizer and output builder
 * (Fx / Renderer) and gives the classes the public page needs (entrance, one-after-another for
 * rows, hover). Also checks the space settings of each pattern.
 * Run: php tests/php-standalone/ready-patterns.php
 */

namespace WPNeco\Core\Assets {
	class AssetManager {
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
	function trailingslashit( $s ) {
		return rtrim( (string) $s, '/\\' ) . '/';
	}
	function apply_filters( $hook, $value ) {
		return $value;
	}
	function wp_json_encode( $v, $f = 0 ) {
		return json_encode( $v, $f );
	}
	function _wp_to_kebab_case( $s ) {
		return strtolower( (string) preg_replace( '/(?<=[a-z0-9])(?=[A-Z0-9])|[^A-Za-z0-9]+/', '-', (string) $s ) );
	}
	$src = __DIR__ . '/../../plugin/src/';
	require $src . 'Core/Security/Sanitizer.php';
	require $src . 'Modules/Motion/EffectRegistry.php';
	require $src . 'Modules/Motion/Fx.php';
	require $src . 'Modules/Motion/Renderer.php';
	$fx = new WPNeco\Modules\Motion\Fx( new WPNeco\Modules\Motion\EffectRegistry( __DIR__ . '/../../plugin/data/effects' ) );

	$files = glob( __DIR__ . '/../../theme/patterns/ready-*.php' );
	check( 'at least 40 ready-to-use patterns', count( $files ) >= 40, (string) count( $files ) );
	$reveals = 0;
	$hovers  = 0;
	$stagger = 0;
	foreach ( $files as $file ) {
		$name = basename( $file, '.php' );
		$src  = (string) file_get_contents( $file );
		preg_match_all( '#<!-- wp:([a-z0-9/-]+) (\{.*?\}) /?-->#', $src, $blocks, PREG_SET_ORDER );
		$moving = 0;
		foreach ( $blocks as [ , $block, $json ] ) {
			$attrs = json_decode( $json, true );
			if ( ! is_array( $attrs ) || empty( $attrs['necoFx'] ) ) {
				continue;
			}
			$block  = false === strpos( $block, '/' ) ? 'core/' . $block : $block;
			$groups = $fx->normalize( $attrs['necoFx'], $block );
			$out    = WPNeco\Modules\Motion\Renderer::output( $groups );
			$want   = array();
			foreach ( array_merge( $attrs['necoFx']['anim'] ?? array(), $attrs['necoFx']['interact'] ?? array() ) as $item ) {
				$want[] = $item['effect'];
			}
			$ok = in_array( 'neco-fx', $out['classes'], true );
			foreach ( $want as $effect ) {
				if ( 0 === strpos( $effect, 'reveal.' ) ) {
					$ok = $ok && in_array( 'neco-rv', $out['classes'], true ) && isset( $out['data']['data-neco-rv'] );
					++$reveals;
					if ( 'reveal.stagger' === $effect ) {
						++$stagger;
						$ok = $ok && false !== strpos( implode( ' ', $out['classes'] ) . ' ' . implode( ' ', $out['data'] ), 'children' ) || ( $ok && isset( $groups['reveal']['split'] ) && 'children' === $groups['reveal']['split'] );
					}
				} else {
					++$hovers;
					$ok = $ok && isset( $groups['hover'] );
				}
			}
			check( "$name: $block " . implode( '+', $want ) . ' becomes motion on the page', $ok, json_encode( array( $groups, $out ) ) );
			++$moving;
		}
		check( "$name: has motion set", $moving > 0 );
		check( "$name: has its spacing set (padding / margin / gap presets)", false !== strpos( $src, 'var:preset|spacing|' ) );
	}
	check( 'entrances, rows one after another and hovers are all used', $reveals > 40 && $stagger > 15 && $hovers > 20, "$reveals / $stagger / $hovers" );
	echo $failures ? "\n{$failures} failed\n" : "\nall ready-pattern checks passed\n";
	exit( $failures ? 1 : 0 );
}
