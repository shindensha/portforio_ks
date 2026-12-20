<?php
/**
 * WP-NECO ふきだし — server render. The person comes from 「WP-NECO → ふきだし」 (so a new icon
 * shows everywhere); a person who was deleted, or none, uses the name and icon kept in the block.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

$neco_speaker = '' !== (string) ( $attributes['speaker'] ?? '' ) && class_exists( 'WPNeco\\Modules\\Article\\Speakers' )
	? \WPNeco\Modules\Article\Speakers::find( (string) $attributes['speaker'] )
	: null;
$neco_name    = $neco_speaker ? $neco_speaker['name'] : (string) ( $attributes['name'] ?? '' );
$neco_image   = $neco_speaker ? $neco_speaker['image'] : (int) ( $attributes['image'] ?? 0 );
$neco_shape   = $neco_speaker ? $neco_speaker['shape'] : 'circle';
$neco_colors  = array( 'gray', 'blue', 'green', 'red', 'yellow', 'white' );
$neco_pos     = in_array( $attributes['position'] ?? '', array( 'left', 'right' ), true ) ? $attributes['position'] : ( $neco_speaker ? $neco_speaker['position'] : 'left' );
$neco_color   = in_array( $attributes['color'] ?? '', $neco_colors, true ) ? $attributes['color'] : ( $neco_speaker ? $neco_speaker['color'] : 'gray' );
$neco_bubble  = 'think' === ( $attributes['bubble'] ?? '' ) ? 'think' : 'speech';

$neco_icon = $neco_image ? wp_get_attachment_image(
	$neco_image,
	'thumbnail',
	false,
	array(
		'class'   => 'neco-balloon__img',
		'alt'     => '',
		'loading' => 'lazy',
	)
) : '';
if ( '' === $neco_icon ) {
	// No picture: the first letter of the name.
	$neco_icon = '<span class="neco-balloon__initial" aria-hidden="true">' . esc_html( '' !== $neco_name ? mb_substr( $neco_name, 0, 1 ) : '?' ) . '</span>';
}

$neco_wrapper = get_block_wrapper_attributes(
	array(
		'class' => sprintf( 'neco-balloon is-%1$s is-%2$s is-color-%3$s is-shape-%4$s', $neco_pos, $neco_bubble, $neco_color, $neco_shape ),
	)
);
printf(
	'<div %1$s><div class="neco-balloon__speaker"><div class="neco-balloon__icon">%2$s</div>%3$s</div><div class="neco-balloon__bubble">%4$s</div></div>',
	$neco_wrapper, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	$neco_icon, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_get_attachment_image() or escaped above.
	'' !== $neco_name ? '<span class="neco-balloon__name">' . esc_html( $neco_name ) . '</span>' : '',
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- inner blocks.
);
