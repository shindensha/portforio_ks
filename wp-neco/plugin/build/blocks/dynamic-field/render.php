<?php
/**
 * WP-NECO 動的データ — server render (design §7.3.1). Shows a field of the current post with a
 * format, prefix and suffix. The values come from WPNeco\Modules\Blocks\PostData, which is
 * also registered as the Block Bindings source "neco/post-data" for core blocks.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var WP_Block            $block
 */

use WPNeco\Modules\Blocks\PostData;

defined( 'ABSPATH' ) || exit;

$neco_post_id = (int) ( $block->context['postId'] ?? get_the_ID() );
if ( ! $neco_post_id || ! class_exists( PostData::class ) ) {
	return;
}
$neco_value = PostData::value( $neco_post_id, (string) ( $attributes['field'] ?? 'date' ), (string) ( $attributes['metaKey'] ?? '' ), (string) ( $attributes['format'] ?? '' ) );
if ( '' === $neco_value ) {
	$neco_value = (string) ( $attributes['fallback'] ?? '' );
	if ( '' === $neco_value ) {
		return;
	}
}
$neco_tag  = in_array( $attributes['tag'] ?? 'p', array( 'p', 'span', 'div', 'h2', 'h3', 'h4' ), true ) ? (string) $attributes['tag'] : 'p';
$neco_text = esc_html( (string) ( $attributes['prefix'] ?? '' ) ) . '<span class="neco-field__value">' . esc_html( $neco_value ) . '</span>' . esc_html( (string) ( $attributes['suffix'] ?? '' ) );
if ( ! empty( $attributes['link'] ) ) {
	$neco_text = '<a href="' . esc_url( get_permalink( $neco_post_id ) ) . '">' . $neco_text . '</a>';
}
printf(
	'<%1$s %2$s>%3$s</%1$s>',
	tag_escape( $neco_tag ),
	get_block_wrapper_attributes( array( 'class' => 'is-field-' . sanitize_html_class( (string) ( $attributes['field'] ?? 'date' ) ) ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	$neco_text // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
);
