<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) for 「前のブロックとの余白」: the PC value of
 * blocks without core's margin setting is accepted, and outer margins are printed with a
 * doubled class so core's layout spacing cannot override them.
 * Run: php tests/php-standalone/spacing-sizes.php
 */

define( 'ABSPATH', __DIR__ . '/' );
$failures = 0;
function check( string $name, bool $ok, string $detail = '' ): void {
	global $failures;
	echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
	if ( ! $ok ) {
		++$failures;
	}
}
// WordPress helper used by the token sanitizer (same result for preset slugs).
function _wp_to_kebab_case( $s ) {
	return strtolower( (string) preg_replace( '/(?<=[a-z0-9])(?=[A-Z0-9])|[^A-Za-z0-9]+/', '-', (string) $s ) );
}
$src = __DIR__ . '/../../plugin/src/';
require $src . 'Core/Security/Sanitizer.php';
require $src . 'Core/Style/StableId.php';
require $src . 'Core/Style/StyleCompiler.php';
require $src . 'Core/Style/DeviceSizes.php';

use WPNeco\Core\Style\DeviceSizes;
use WPNeco\Core\Style\StyleCompiler;

$clean = DeviceSizes::sanitize(
	array(
		'base'   => array(
			'marginTop'  => 'var:preset|spacing|l',
			'paddingTop' => '10px',
			'minHeight'  => '300px',
		),
		'mobile' => array( 'marginTop' => '12px' ),
	),
	'neco/slider'
);
check( 'PC 「前のブロックとの余白」 is kept (with height)', ( $clean['base']['marginTop'] ?? '' ) === 'var(--wp--preset--spacing--l)' && ( $clean['base']['minHeight'] ?? '' ) === '300px', json_encode( $clean ) );
check( 'other PC values in the size rules are still ignored', ! isset( $clean['base']['paddingTop'] ) );
check( 'phone value kept', ( $clean['mobile']['marginTop'] ?? '' ) === '12px' );

$styles = new StyleCompiler();
$sizes  = new DeviceSizes( $styles );
$add    = new ReflectionMethod( DeviceSizes::class, 'add' );
$add->setAccessible( true );
$add->invoke( $sizes, 'abc12345', array( 'margin-top' => '40px', 'min-height' => '300px' ), 'base', '' );
$add->invoke( $sizes, 'abc12345', array( 'margin-top' => '12px' ), 'mobile', '' );
$add->invoke( $sizes, 'abc12345', array( 'border-radius' => '8px' ), 'base', ' img' );
$rules = ( function () {
	return $this->rules;
} )->call( $styles );
$flat  = array();
foreach ( $rules as $device => $list ) {
	foreach ( $list as $rule ) {
		$flat[] = array( $device, $rule['selector'], $rule['declarations'] );
	}
}
$find = static function ( string $selector, string $property, string $only = '' ) use ( $flat ) {
	foreach ( $flat as [ $device, $sel, $decl ] ) {
		if ( $sel === $selector && isset( $decl[ $property ] ) && ( '' === $only || $only === $device ) ) {
			return array( $device, $decl[ $property ] );
		}
	}
	return null;
};
check( 'margin-top uses the doubled class (beats layout spacing)', array( 'base', '40px' ) === $find( '.neco-b-abc12345.neco-b-abc12345', 'margin-top' ), json_encode( $flat ) );
check( 'other properties keep one class', array( 'base', '300px' ) === $find( '.neco-b-abc12345', 'min-height' ) && null === $find( '.neco-b-abc12345', 'margin-top' ) );
check( 'phone margin also uses the doubled class', array( 'mobile', '12px' ) === $find( '.neco-b-abc12345.neco-b-abc12345', 'margin-top', 'mobile' ) );
check( 'image rules unchanged', array( 'base', '8px' ) === $find( '.neco-b-abc12345 img', 'border-radius' ) );

// Presentation release §2: frame sizes and child spacing per device.
$frame = DeviceSizes::sanitize(
	array(
		'base'   => array(
			'width'    => '100%',
			'maxWidth' => '720px',
			'height'   => 'auto',
			'blockGap' => '20px',
		),
		'mobile' => array(
			'blockGap'  => 'var:preset|spacing|s',
			'minHeight' => '66.7svh',
			'maxWidth'  => 'none',
			'width'     => '-20px',
			'height'    => '0',
		),
	),
	'core/group'
);
check( 'PC width / max width / auto height kept in base', '100%' === ( $frame['base']['width'] ?? '' ) && '720px' === ( $frame['base']['maxWidth'] ?? '' ) && 'auto' === ( $frame['base']['height'] ?? '' ), json_encode( $frame ) );
check( 'PC blockGap stays in core style (not base)', ! isset( $frame['base']['blockGap'] ) );
check( 'phone gap token, svh height, none and explicit 0 kept', 'var(--wp--preset--spacing--s)' === ( $frame['mobile']['blockGap'] ?? '' ) && '66.7svh' === ( $frame['mobile']['minHeight'] ?? '' ) && 'none' === ( $frame['mobile']['maxWidth'] ?? '' ) && '0' === ( $frame['mobile']['height'] ?? '' ), json_encode( $frame ) );
check( 'negative width rejected', ! isset( $frame['mobile']['width'] ) );
$image = DeviceSizes::sanitize( array( 'base' => array( 'width' => '200px' ) ), 'core/image' );
check( 'image PC width stays in its own attribute', ! isset( $image['base'] ) );
check( 'columns gap is flex (gap property)', ! DeviceSizes::is_flow( 'core/columns', array() ) && 'gap' === DeviceSizes::target( 'core/columns', 'blockGap' )['property'] );
check( 'a stacked group spaces with margins', DeviceSizes::is_flow( 'core/group', array( 'layout' => array( 'type' => 'constrained' ) ) ) && ! DeviceSizes::is_flow( 'core/group', array( 'layout' => array( 'type' => 'grid' ) ) ) );
$add->invoke( $sizes, 'gap00001', array( 'gap' => '16px' ), 'mobile', '' );
$rules = ( function () {
	return $this->rules;
} )->call( $styles );
$gap   = null;
foreach ( $rules['mobile'] ?? array() as $rule ) {
	if ( '.neco-b-gap00001.neco-b-gap00001' === $rule['selector'] && isset( $rule['declarations']['gap'] ) ) {
		$gap = $rule['declarations']['gap'];
	}
}
check( 'phone gap uses the doubled class (beats layout gap)', '16px' === $gap, json_encode( $rules ) );

echo $failures ? "\n{$failures} failed\n" : "\nall passed\n";
exit( $failures ? 1 : 0 );
