<?php
/**
 * WP-NECO グラフ — server render (design §7.3.1). The SVG, legend and screen-reader table
 * are built by WPNeco\Modules\Blocks\Chart.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var WP_Block            $block
 */

use WPNeco\Modules\Blocks\Chart;

defined( 'ABSPATH' ) || exit;

if ( ! class_exists( Chart::class ) ) {
	return;
}
$neco_rows = array();
if ( 'table' === ( $attributes['source'] ?? 'manual' ) ) {
	$neco_post = get_post( (int) ( $block->context['postId'] ?? get_the_ID() ) );
	if ( $neco_post ) {
		$neco_rows = Chart::table_rows( (string) $neco_post->post_content, (string) ( $attributes['tableId'] ?? '' ), (string) ( $attributes['range'] ?? '' ) );
	}
} else {
	$neco_rows = Chart::parse_csv( (string) ( $attributes['csv'] ?? '' ) );
}
$neco_data = Chart::dataset( $neco_rows );
if ( ! $neco_data['labels'] || ! $neco_data['series'] ) {
	if ( wp_is_serving_rest_request() ) {
		echo '<p class="neco-chart__empty">' . esc_html__( 'グラフにするデータがありません。1行目に系列名、1列目に項目名を入れてください。', 'wp-neco' ) . '</p>';
	}
	return;
}
$neco_type   = in_array( $attributes['type'] ?? 'bar', array( 'bar', 'hbar', 'stacked', 'line', 'area', 'pie', 'donut' ), true ) ? (string) $attributes['type'] : 'bar';
$neco_colors = array_values( array_filter( array_map( 'strval', (array) ( $attributes['colors'] ?? array() ) ), static fn( string $c ): bool => (bool) preg_match( '/^(#[0-9a-f]{3,8}|var\(--wp--preset--color--[a-z0-9-]+\))$/i', $c ) ) );
$neco_id     = wp_unique_id( 'neco-chart-' );
$neco_title  = (string) ( $attributes['title'] ?? '' );
$neco_unit   = mb_substr( sanitize_text_field( (string) ( $attributes['unit'] ?? '' ) ), 0, 10 );
$neco_svg    = Chart::svg( $neco_data, $neco_type, (int) ( $attributes['height'] ?? 320 ), $neco_colors, ! empty( $attributes['values'] ), $neco_id, $neco_title, $neco_unit );
$neco_legend = '';
if ( ! empty( $attributes['legend'] ) ) {
	$neco_names   = in_array( $neco_type, array( 'pie', 'donut' ), true ) ? $neco_data['labels'] : $neco_data['series'];
	$neco_palette = $neco_colors ? $neco_colors : Chart::COLORS;
	$neco_legend  = '<ul class="neco-chart__legend" aria-hidden="true">';
	foreach ( $neco_names as $neco_i => $neco_name ) {
		$neco_legend .= '<li><i style="background:' . esc_attr( $neco_palette[ $neco_i % count( $neco_palette ) ] ) . '"></i>' . esc_html( $neco_name ) . '</li>';
	}
	$neco_legend .= '</ul>';
}
printf(
	'<figure %1$s>%2$s%3$s%4$s%5$s</figure>',
	get_block_wrapper_attributes( array( 'class' => 'is-type-' . $neco_type ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	'' !== $neco_title ? '<figcaption class="neco-chart__title">' . esc_html( $neco_title ) . '</figcaption>' : '',
	$neco_svg, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built with escaping in Chart::svg().
	$neco_legend, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	Chart::table( $neco_data, $neco_unit ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in Chart::table().
);
