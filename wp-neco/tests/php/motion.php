<?php
/**
 * Motion module checks (M1). Run on the local test site:
 *
 *   bash tools/wp-local.sh eval-file tests/php/motion.php
 *
 * @package WPNeco
 */

use WPNeco\Modules\Motion\Fx;
use WPNeco\Modules\Motion\Renderer;
use WPNeco\Plugin;

if ( ! defined( 'ABSPATH' ) || ! class_exists( Plugin::class ) ) {
	echo "WP-NECO plugin is not active.\n";
	exit( 1 );
}

$neco_pass = 0;
$neco_fail = array();
$check     = static function ( string $label, $actual, $expected ) use ( &$neco_pass, &$neco_fail ): void {
	if ( $actual === $expected ) {
		++$neco_pass;
		return;
	}
	$neco_fail[] = $label . "\n      expected: " . wp_json_encode( $expected, JSON_UNESCAPED_UNICODE ) . "\n      actual:   " . wp_json_encode( $actual, JSON_UNESCAPED_UNICODE );
};
$ok        = static function ( string $label, $condition ) use ( $check ): void {
	$check( $label, (bool) $condition, true );
};

$plugin = Plugin::instance();
$motion = $plugin->modules()->get( 'motion' );
if ( ! $motion ) {
	echo "Motion module is not active.\n";
	exit( 1 );
}
$fx = $motion->fx();

/* ------------------------------------------------------------------ Dictionary */

$effects = $motion->effects()->all();
$ready   = array_filter( $effects, static fn( $e ) => 'ready' === $e['status'] );
$ok( 'dictionary: at least 110 ready effects', count( $ready ) >= 110 );
$ok( 'dictionary: every reveal.* is ready', ! array_filter( $effects, static fn( $e ) => 0 === strpos( $e['id'], 'reveal.' ) && 'ready' !== $e['status'] ) );
$ok( 'dictionary: flip-x needs transform', in_array( 'transform', $effects['reveal.flip-x']['flags'], true ) );
$ok( 'dictionary: blur-in needs filter', in_array( 'filter', $effects['reveal.blur-in']['flags'], true ) );

$css_dir = NECO_DIR . 'modules/motion/assets/';
$reveal  = (string) file_get_contents( $css_dir . 'reveal.css' );
$loop    = (string) file_get_contents( $css_dir . 'loop.css' );
foreach ( $ready as $id => $effect ) {
	if ( 0 === strpos( $id, 'reveal.' ) ) {
		$key = substr( $id, 7 );
		$ok( "css: {$id} has a rule", false !== strpos( $reveal, '[data-neco-rv="' . $key . '"]' ) );
	}
	if ( 0 === strpos( $id, 'loop.' ) ) {
		$key = substr( $id, 5 );
		$ok( "css: {$id} has a rule", false !== strpos( $loop, '[data-neco-lp="' . $key . '"]' ) );
	}
}
$ok( 'css: no !important in effect sheets', false === strpos( $reveal . $loop, '!important' ) );

/* ------------------------------------------------------------------ Validation */

$n = $fx->normalize(
	array(
		'v'        => 1,
		'anim'     => array(
			array( 'id' => 'rv', 'trigger' => 'inview', 'effect' => 'reveal.fade-up', 'params' => array( 'duration' => 1200, 'delay' => 99999, 'distance' => '40px', 'easing' => 'ease-out' ) ),
			array( 'id' => 'rv2', 'effect' => 'reveal.zoom-in' ),
			array( 'id' => 'lp', 'effect' => 'loop.float', 'params' => array( 'strength' => 2 ) ),
			array( 'id' => 'px', 'effect' => 'scroll.parallax', 'params' => array( 'y' => 9999, 'opacity' => 'in' ) ),
		),
		'interact' => array( array( 'id' => 'hv', 'trigger' => 'hover', 'effect' => 'hover.zoom', 'params' => array( 'scale' => 1.2 ) ) ),
		'static'   => array( 'blend' => 'multiply', 'filter' => 'sepia', 'mask' => array( 'shape' => 'circle' ), 'glow' => array( 'size' => 10, 'color' => 'var:preset|color|accent-1' ) ),
		'devices'  => array( 'mobile' => array( 'off' => array( 'px' ) ) ),
	),
	'core/image'
);
$check( 'fx: reveal kept, second reveal ignored', $n['reveal']['key'] ?? '', 'fade-up' );
$check( 'fx: delay clamped', $n['reveal']['delay'] ?? null, 20000 );
$check( 'fx: parallax clamped', $n['parallax']['values']['y'] ?? null, 400.0 );
$check( 'fx: mobile off', $n['parallax']['mobileOff'] ?? null, true );
$check( 'fx: hover scale', $n['hover']['scale'] ?? null, 1.2 );
$check( 'fx: filter preset to css', $n['static']['filter'] ?? '', 'sepia(0.75)' );
$check( 'fx: glow color token', $n['static']['glow']['color'] ?? '', 'var(--wp--preset--color--accent-1)' );
$check( 'fx: split ignored for images', $fx->normalize( array( 'anim' => array( array( 'effect' => 'reveal.fade', 'params' => array( 'split' => 'chars' ) ) ) ), 'core/image' )['reveal']['split'], 'none' );
$check( 'fx: split kept for headings', $fx->normalize( array( 'anim' => array( array( 'effect' => 'reveal.fade', 'params' => array( 'split' => 'words' ) ) ) ), 'core/heading' )['reveal']['split'], 'words' );
$check( 'fx: typewriter splits in place', $fx->normalize( array( 'anim' => array( array( 'effect' => 'text.typing' ) ) ), 'core/paragraph' )['reveal']['split'], 'chars-inline' );
$check( 'fx: unknown effect dropped', $fx->normalize( array( 'anim' => array( array( 'effect' => 'reveal.nope' ) ) ) ), array() );
$check( 'fx: planned effect dropped', $fx->normalize( array( 'anim' => array( array( 'effect' => 'page.transition' ) ) ) ), array() );
$check( 'fx: bad easing dropped', $fx->normalize( array( 'anim' => array( array( 'effect' => 'reveal.fade', 'params' => array( 'easing' => 'ease;}body{x' ) ) ) ) )['reveal']['easing'], null );
$check( 'fx: unknown filter dropped', $fx->normalize( array( 'static' => array( 'filter' => 'url(x)' ) ) ), array() );
$check( 'fx: not an array', $fx->normalize( 'boom' ), array() );

/* S1: hover colours share the server-side colour policy and survive rendering. */
$hover = $fx->normalize( array( 'static' => array( 'hover' => array( 'text' => 'var:preset|color|accent-1', 'background' => '#123456', 'border' => 'red;}</style><script>alert(1)</script>', 'unknown' => '#fff' ) ) ), 'core/button' );
$check( 'S1: hover token becomes a CSS variable', $hover['static']['hover']['text'] ?? '', 'var(--wp--preset--color--accent-1)' );
$check( 'S1: hover background survives normalization', $hover['static']['hover']['background'] ?? '', '#123456' );
$check( 'S1: injected and unknown hover properties are rejected', array_keys( $hover['static']['hover'] ), array( 'text', 'background' ) );
$hover_output = Renderer::output( $hover );
$ok( 'S1: renderer outputs the hover background class', in_array( 'neco-hl-background', $hover_output['classes'], true ) );
$ok( 'S1: renderer outputs the normalized hover background', str_contains( implode( ';', $hover_output['style'] ), '--neco-hl-background:#123456' ) );

/* ------------------------------------------------------------------ Rendering */

$render = static function ( string $name, string $html, array $attrs ): string {
	return render_block(
		array(
			'blockName'    => $name,
			'attrs'        => $attrs,
			'innerBlocks'  => array(),
			'innerHTML'    => $html,
			'innerContent' => array( $html ),
		)
	);
};

$html = $render(
	'core/heading',
	'<h2 class="wp-block-heading" style="color:red">見出し</h2>',
	array(
		'necoFx' => array(
			'anim'    => array(
				array( 'effect' => 'reveal.flip-x', 'trigger' => 'load', 'params' => array( 'duration' => 900, 'split' => 'chars' ) ),
				array( 'effect' => 'loop.pendulum' ),
			),
			'devices' => array( 'mobile' => array( 'off' => array( 'rv' ) ) ),
		),
	)
);
$ok( 'render: classes added', 1 === preg_match( '/class="wp-block-heading[^"]*\bneco-fx\b[^"]*\bneco-rv\b[^"]*\bneco-lp\b[^"]*\bneco-fx-m\b[^"]*\bneco-fx-t\b/', $html ) );
$ok( 'render: data-neco-rv', false !== strpos( $html, 'data-neco-rv="flip-x"' ) );
$ok( 'render: trigger load', false !== strpos( $html, 'data-neco-trigger="load"' ) );
$ok( 'render: split chars', false !== strpos( $html, 'data-neco-split="chars"' ) );
$ok( 'render: loop key', false !== strpos( $html, 'data-neco-lp="pendulum"' ) );
$ok( 'render: mobile off', false !== strpos( $html, 'data-neco-off="rv"' ) );
$ok( 'render: existing style kept', false !== strpos( $html, 'style="color:red;--neco-rv-dur-user:900ms' ) );
$ok( 'render: loop duration from dictionary', false !== strpos( $html, '--neco-lp-dur-user:2400ms' ) );
$ok( 'render: text untouched', false !== strpos( $html, '>見出し</h2>' ) );

$plain = $render( 'core/paragraph', '<p>普通の段落</p>', array() );
$ok( 'render: blocks without effects unchanged', false === strpos( $plain, 'neco-fx' ) );

$hostile = $render(
	'core/paragraph',
	'<p>x</p>',
	array(
		'necoFx' => array(
			'anim'   => array( array( 'effect' => 'reveal.fade', 'params' => array( 'distance' => '1px;}</style><script>alert(1)</script>' ) ) ),
			'static' => array( 'overlay' => array( 'gradient' => 'url(javascript:alert(1))' ) ),
		),
	)
);
$ok( 'render: hostile values not printed', false === strpos( $hostile, 'script' ) && false === strpos( $hostile, 'javascript' ) );

$static_only = $render( 'core/image', '<figure class="wp-block-image"><img src="a.jpg" alt=""/></figure>', array( 'necoFx' => array( 'static' => array( 'mask' => array( 'shape' => 'star' ) ) ) ) );
$ok( 'render: static only → no motion class', false === strpos( $static_only, 'neco-fx-m' ) && false !== strpos( $static_only, 'neco-st-mask' ) );

$output = Renderer::output( $fx->normalize( array( 'static' => array( 'blend' => 'screen' ) ) ) );
$check( 'output: static effect loads only the static sheet', $output['features'], array( 'motion:static' ) );
$output = Renderer::output( $fx->normalize( array( 'anim' => array( array( 'effect' => 'reveal.fade' ) ) ) ) );
$check( 'output: reveal loads reveal sheet', $output['features'], array( 'motion:reveal' ) );

$output = Renderer::output( $fx->normalize( array( 'anim' => array( array( 'id' => 'blur', 'effect' => 'scroll.blur-reveal' ) ), 'devices' => array( 'mobile' => array( 'off' => array( 'blur' ) ) ) ), 'neco/shaped-cover' ) );
$check( 'output: scroll reveal mobile-off flag reaches runtime', $output['data']['data-neco-off'] ?? '', 'sr' );

/* ------------------------------------------------------------------ Assets on a real page */

$admins = get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) );
wp_set_current_user( (int) $admins[0] );

$with = wp_insert_post(
	array(
		'post_type'    => 'page',
		'post_status'  => 'publish',
		'post_title'   => 'neco motion test',
		'post_content' => "<!-- wp:paragraph {\"necoFx\":{\"anim\":[{\"id\":\"rv\",\"effect\":\"reveal.fade-up\"}]}} -->\n<p>動く段落</p>\n<!-- /wp:paragraph -->",
	)
);
$without = wp_insert_post(
	array(
		'post_type'    => 'page',
		'post_status'  => 'publish',
		'post_title'   => 'neco plain test',
		'post_content' => "<!-- wp:paragraph -->\n<p>動かない段落</p>\n<!-- /wp:paragraph -->",
	)
);
wp_set_current_user( 0 );

$fetch = static function ( int $id ): string {
	$response = wp_remote_get( add_query_arg( 'neco_nocache', wp_generate_password( 6, false ), get_permalink( $id ) ), array( 'timeout' => 20 ) );
	return is_wp_error( $response ) ? '' : (string) wp_remote_retrieve_body( $response );
};
$page_with    = $fetch( $with );
$page_without = $fetch( $without );
$ok( 'page: fetched', '' !== $page_with && '' !== $page_without );
$ok( 'page: effect markup present', false !== strpos( $page_with, 'data-neco-rv="fade-up"' ) );
$ok( 'page: reveal sheet loaded where used', false !== strpos( $page_with, 'modules/motion/assets/reveal.css' ) );
$ok( 'page: runtime module loaded where used', false !== strpos( $page_with, 'build/motion-runtime.js' ) );
$ok( 'page: runtime config printed', false !== strpos( $page_with, 'wp-script-module-data-@neco/motion/runtime' ) );
$ok( 'page: reveal sheet in <head>', strpos( $page_with, 'reveal.css' ) < strpos( $page_with, '</head>' ) );
$ok( 'page: nothing loaded where unused', false === strpos( $page_without, 'modules/motion/assets/' ) && false === strpos( $page_without, 'motion-runtime' ) );

wp_delete_post( $with, true );
wp_delete_post( $without, true );

echo "\n";
foreach ( $neco_fail as $failure ) {
	echo "  FAIL  {$failure}\n";
}
printf( "WP-NECO Motion checks: %d passed, %d failed\n", $neco_pass, count( $neco_fail ) );
if ( $neco_fail ) {
	exit( 1 );
}
