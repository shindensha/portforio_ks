<?php
/**
 * Prints the markup of a scroll scene (render.php with small stand-ins) for the browser
 * checks: two image backgrounds (0 % and 50 %) and three child blocks.
 * Run: php tests/php-standalone/render-scroll-scene.php
 */

define( 'ABSPATH', __DIR__ . '/' );
function esc_url( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES );
}
function esc_attr( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES );
}
function get_block_wrapper_attributes( $extra ) {
	return 'class="wp-block-neco-scroll-scene ' . $extra['class'] . '" style="' . $extra['style'] . '"';
}
$img        = static fn( string $color ): string => "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='500'%3E%3Crect width='800' height='500' fill='%23" . $color . "'/%3E%3C/svg%3E";
$attributes = array(
	'backgrounds' => array(
		array(
			'start' => 0,
			'kind'  => 'image',
			'url'   => $img( 'd33' ),
		),
		array(
			'start' => 50,
			'kind'  => 'image',
			'url'   => $img( '33d' ),
		),
	),
);
$content    = '<h2>見出し</h2><p>文章</p><p>三つ目</p>';
include __DIR__ . '/../../packages/blocks/scroll-scene/render.php';
