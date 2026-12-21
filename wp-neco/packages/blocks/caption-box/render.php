<?php
/**
 * WP-NECO 見出し付きの囲み枠 — server render.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

$neco_pick = static function ( string $key, array $allowed, string $fallback ) use ( $attributes ): string {
	$value = (string) ( $attributes[ $key ] ?? '' );
	return in_array( $value, $allowed, true ) ? $value : $fallback;
};
$neco_design = $neco_pick( 'design', array( 'band', 'tab', 'legend', 'side', 'simple' ), 'band' );
$neco_line   = $neco_pick( 'line', array( 'solid', 'dashed', 'dotted', 'double' ), 'solid' );
$neco_tone   = $neco_pick( 'tone', array( 'accent', 'blue', 'green', 'red', 'orange', 'gray' ), 'accent' );
$neco_icon   = $neco_pick( 'icon', array( 'check', 'info', 'alert', 'question', 'memo', 'idea', 'star' ), '' );
$neco_label  = trim( wp_kses( (string) ( $attributes['label'] ?? '' ), array( 'strong' => array(), 'em' => array(), 'br' => array() ) ) );

$neco_classes = sprintf( 'neco-caption is-design-%1$s is-line-%2$s is-tone-%3$s', $neco_design, $neco_line, $neco_tone );
if ( '' !== $neco_icon ) {
	$neco_classes .= ' has-icon is-icon-' . $neco_icon;
}
if ( '' === $neco_label ) {
	$neco_classes .= ' has-no-label';
}

printf(
	'<div %1$s>%2$s<div class="neco-caption__body">%3$s</div></div>',
	get_block_wrapper_attributes( array( 'class' => $neco_classes ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	'' !== $neco_label ? '<div class="neco-caption__label">' . $neco_label . '</div>' : '', // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses above.
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- inner blocks.
);
