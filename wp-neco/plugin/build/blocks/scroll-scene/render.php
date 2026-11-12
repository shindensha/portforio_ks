<?php
/**
 * WP-NECO スクロールシーン — server render (design §7.2.6, §7.3.1).
 *
 * The scene is a tall box (length = scroll distance in vh) with a sticky stage that holds the
 * child blocks. view.ts writes the scroll progress (0…1) to --neco-scene-progress and
 * data-neco-progress; the Motion runtime plays child effects whose timeline is in scroll %.
 * Without JavaScript, with reduced motion, or with "simplify on mobile" on phones, the stage
 * is not sticky and every child is shown in its final state.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 */

defined( 'ABSPATH' ) || exit;

$neco_length = max( 100, min( 2000, (int) ( $attributes['length'] ?? 300 ) ) );
$neco_mobile = (int) ( $attributes['lengthMobile'] ?? 0 );
$neco_mobile = $neco_mobile > 0 ? max( 100, min( 2000, $neco_mobile ) ) : $neco_length;
$neco_height = (string) ( $attributes['stageHeight'] ?? '100svh' );
if ( ! preg_match( '/^\d+(\.\d+)?(px|vh|svh|dvh|lvh|rem|%)$/', $neco_height ) ) {
	$neco_height = '100svh';
}
$neco_classes = array( 'is-stage-' . ( 'center' === ( $attributes['stageAlign'] ?? 'top' ) ? 'center' : 'top' ) );
if ( ! empty( $attributes['simplifyMobile'] ) ) {
	$neco_classes[] = 'is-simplify-mobile';
}
if ( ! empty( $attributes['showProgress'] ) ) {
	$neco_classes[] = 'has-progress';
}
$neco_wrapper = get_block_wrapper_attributes(
	array(
		'class' => implode( ' ', $neco_classes ),
		'style' => sprintf( '--neco-scene-length:%dvh;--neco-scene-length-mobile:%dvh;--neco-scene-stage:%s', $neco_length, $neco_mobile, $neco_height ),
	)
);
printf(
	'<section %1$s data-neco-scene="1"><div class="neco-scene__stage">%2$s</div>%3$s</section>',
	$neco_wrapper, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	$content, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered inner blocks.
	! empty( $attributes['showProgress'] ) ? '<span class="neco-scene__progress" aria-hidden="true"></span>' : ''
);
