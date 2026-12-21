<?php
/**
 * WP-NECO 著者ボックス — server render (markup in WPNeco\Modules\Article\Author).
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

$neco_post = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : 0;
if ( ! $neco_post ) {
	$neco_post = (int) get_the_ID();
}
$neco_box = $neco_post ? \WPNeco\Modules\Article\Author::box(
	$neco_post,
	array(
		'title'     => trim( wp_strip_all_tags( (string) ( $attributes['title'] ?? '' ) ) ),
		'showBio'   => ! empty( $attributes['showBio'] ),
		'showSns'   => ! empty( $attributes['showSns'] ),
		'showPosts' => ! empty( $attributes['showPosts'] ),
	)
) : '';
if ( '' !== $neco_box ) {
	printf(
		'<div %1$s>%2$s</div>',
		get_block_wrapper_attributes(), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
		$neco_box // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Author::box() escapes.
	);
}
