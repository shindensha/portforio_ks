<?php
/**
 * WP-NECO シーン — prints a scene made in シーンスタジオ (see SceneStudio).
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 */

use WPNeco\Modules\Blocks\SceneStudio;

defined( 'ABSPATH' ) || exit;

if ( ! class_exists( SceneStudio::class ) ) {
	return;
}
$neco_post = get_post( (int) ( $attributes['sceneId'] ?? 0 ) );
if ( ! $neco_post instanceof WP_Post || SceneStudio::POST_TYPE !== $neco_post->post_type || 'publish' !== $neco_post->post_status ) {
	return;
}
$neco_classes = array();
if ( ! empty( $attributes['simplifyMobile'] ) ) {
	$neco_classes[] = 'is-simplify-mobile';
}
if ( ! empty( $attributes['showProgress'] ) ) {
	$neco_classes[] = 'has-progress';
}
echo SceneStudio::render( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts.
	SceneStudio::data( $neco_post ),
	get_block_wrapper_attributes( array( 'class' => implode( ' ', $neco_classes ) ) ),
	array( 'showProgress' => ! empty( $attributes['showProgress'] ) )
);
