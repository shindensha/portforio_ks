<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) for シーンスタジオ: cleaning of scene data
 * and the public markup. Run: php tests/php-standalone/scene-studio.php [out.html]
 * The optional out.html receives the markup of a sample scene for the browser checks.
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
// Minimal stand-ins for the WordPress helpers used (same intent as core's).
function __( $s ) {
	return $s;
}
function esc_html__( $s ) {
	return $s;
}
function sanitize_text_field( $s ) {
	return trim( preg_replace( '/[\r\n\t ]+/', ' ', strip_tags( (string) $s ) ) );
}
function sanitize_textarea_field( $s ) {
	return trim( strip_tags( (string) $s ) );
}
function esc_url_raw( $s ) {
	$s = trim( (string) $s );
	return preg_match( '#^(https?:)?//|^/|^data:image/#i', $s ) ? $s : '';
}
function esc_url( $s ) {
	return htmlspecialchars( esc_url_raw( $s ), ENT_QUOTES );
}
function esc_attr( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES );
}
function esc_html( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES );
}
function absint( $s ) {
	return abs( (int) $s );
}
function wp_json_encode( $v ) {
	return json_encode( $v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
}
require __DIR__ . '/../../plugin/src/Modules/Blocks/SceneStudio.php';
use WPNeco\Modules\Blocks\SceneStudio;

$img   = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='500'%3E%3Crect width='800' height='500' fill='%23d33'/%3E%3C/svg%3E";
$img2  = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='500'%3E%3Crect width='800' height='500' fill='%2333d'/%3E%3C/svg%3E";
$scene = SceneStudio::sanitize(
	array(
		'length'       => 9999,
		'stageHeight'  => '100svh;color:red',
		'bgTransition' => 'circle',
		'backgrounds'  => array(
			array(
				'start' => 50,
				'kind'  => 'image',
				'url'   => $img2,
			),
			array(
				'start'   => 0,
				'kind'    => 'image',
				'url'     => $img,
				'overlay' => 'rgba(0,0,0,0.2)',
				'focal'   => '50% 30%',
			),
			array(
				'start'    => 70,
				'kind'     => 'gradient',
				'gradient' => 'linear-gradient(red, url(javascript:alert(1)))',
			),
		),
		'layers'       => array(
			array(
				'id'    => 'title',
				'type'  => 'heading',
				'text'  => "大きな<script>alert(1)</script>見出し\n二行目",
				'level' => 9,
				'pc'    => array(
					'x'    => 10,
					'y'    => 20,
					'w'    => 50,
					'size' => 60,
				),
				'in'    => array(
					'effect' => 'fade-up',
					'at'     => 0,
					'dur'    => 10,
				),
				'color' => 'red;}body{display:none',
			),
			array(
				'id'   => 'right',
				'type' => 'image',
				'url'  => $img,
				'alt'  => '写真',
				'pc'   => array(
					'x' => 60,
					'y' => 10,
					'w' => 30,
				),
				'sp'   => array(
					'x' => 5,
					'w' => 90,
				),
				'in'   => array(
					'effect' => 'slide-left',
					'at'     => 40,
					'dur'    => 10,
				),
				'out'  => array(
					'effect' => 'fade',
					'at'     => 70,
					'dur'    => 10,
				),
			),
			array(
				'id'   => 'third',
				'type' => 'text',
				'text' => '三つ目',
				'pc'   => array(
					'x' => 10,
					'y' => 70,
					'w' => 40,
				),
				'in'   => null,
				'loop' => 'float',
			),
			array(
				'id'   => 'btn',
				'type' => 'button',
				'text' => '詳しく',
				'href' => 'javascript:alert(1)',
				'pc'   => array(
					'x' => 10,
					'y' => 85,
					'w' => 20,
				),
				'in'   => array( 'effect' => 'nope' ),
			),
		),
	)
);
check( 'length is limited', 2000.0 === $scene['length'] );
check( 'bad stage height falls back', '100svh' === $scene['stageHeight'] );
check( 'backgrounds are sorted by position', array( 0.0, 50.0, 70.0 ) === array_column( $scene['backgrounds'], 'start' ) );
check( 'gradient with url() is dropped', ! isset( $scene['backgrounds'][2]['gradient'] ) );
check( 'heading level limited to 1-4', 4 === $scene['layers'][0]['level'] );
check( 'tags removed from text, line break kept', "大きなalert(1)見出し\n二行目" === $scene['layers'][0]['text'], json_encode( $scene['layers'][0]['text'], JSON_UNESCAPED_UNICODE ) );
check( 'broken color dropped', ! isset( $scene['layers'][0]['color'] ) );
check( 'javascript: link dropped', '' === $scene['layers'][3]['href'] );
check( 'unknown effect becomes fade', 'fade' === $scene['layers'][3]['in']['effect'] );
check( '"no entrance" (null) is kept', null === $scene['layers'][2]['in'] );
check( 'phone values kept', array( 'x' => 5.0, 'w' => 90.0 ) === $scene['layers'][1]['sp'] );

$html = SceneStudio::render( $scene, 'class="wp-block-neco-scene alignfull"', array( 'showProgress' => true ) );
check( 'scene markup has the runtime hook and lengths', str_contains( $html, 'data-neco-studio-scene="1"' ) && str_contains( $html, '--neco-scene-length:2000vh' ) );
check( 'first background image is shown and eager', (bool) preg_match( '#<div class="neco-scene__bg is-motion-none is-active" data-start="0"><picture><img class="neco-scene__bg-media" src="data:image/svg\+xml#', $html ), substr( $html, 0, 600 ) );
check( 'second background waits for 50%', str_contains( $html, 'data-start="50"' ) );
check( 'four layers printed in order', 4 === substr_count( $html, 'class="neco-ss__layer ' ) && strpos( $html, 'is-type-heading' ) < strpos( $html, 'is-type-image' ) );
check( 'positions as CSS variables (PC and phone)', str_contains( $html, '--x:60%;--y:10%;--w:30%' ) && str_contains( $html, '--sx:5%;--sy:10%;--sw:90%' ) );
check( 'phone text size defaults to 60 % of PC', str_contains( $html, '--size:60;' ) && str_contains( $html, '--ssize:36;' ) );
check( 'script text is escaped, line breaks kept', ! str_contains( $html, '<script>' ) && (bool) preg_match( '#見出し<br>\s*二行目#u', $html ) );
check( 'button without a safe link is not a link', str_contains( $html, '<span class="neco-ss__button"' ) && ! str_contains( $html, 'javascript:' ) );
check( 'entrance / exit data for the runtime', str_contains( $html, 'data-ss="{&quot;in&quot;:{&quot;effect&quot;:&quot;slide-left&quot;,&quot;at&quot;:40' ) );
check( 'progress bar when asked', str_contains( $html, 'neco-scene__progress' ) );

if ( isset( $argv[1] ) ) {
	file_put_contents( $argv[1], $html );
}
echo $failures ? "\n{$failures} failed\n" : "\nall passed\n";
exit( $failures ? 1 : 0 );
