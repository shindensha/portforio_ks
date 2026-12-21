<?php
/**
 * WP-NECO シェアボタン — server render (markup in WPNeco\Modules\Article\Share).
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

$neco_post = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : 0;
if ( ! $neco_post && is_singular() ) {
	$neco_post = (int) get_queried_object_id();
}
$neco_url   = $neco_post ? (string) get_permalink( $neco_post ) : home_url( '/' );
$neco_title = $neco_post ? (string) get_the_title( $neco_post ) : (string) get_bloginfo( 'name' );

echo \WPNeco\Modules\Article\Share::markup( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- markup() escapes.
	array(
		'services'  => is_array( $attributes['services'] ?? null ) ? $attributes['services'] : array(),
		'style'     => (string) ( $attributes['shareStyle'] ?? 'color' ),
		'title'     => trim( wp_strip_all_tags( (string) ( $attributes['title'] ?? '' ) ) ),
		'url'       => $neco_url,
		'pageTitle' => $neco_title,
		'wrapper'   => get_block_wrapper_attributes(),
	)
);
