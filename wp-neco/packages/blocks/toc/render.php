<?php
/**
 * WP-NECO 目次 — server render. Prints the box with a marker; the list is filled from the page's
 * headings once the whole content has rendered (WPNeco\Modules\Blocks\Toc::filter()).
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 */

defined( 'ABSPATH' ) || exit;

$neco_level = in_array( (int) ( $attributes['maxLevel'] ?? 3 ), array( 2, 3, 4, 5, 6 ), true ) ? (int) $attributes['maxLevel'] : 3;
$neco_title = trim( wp_strip_all_tags( (string) ( $attributes['title'] ?? '' ) ) );

// The list comes from the page content, so the block works inside the content only.
if ( ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || ! doing_filter( 'the_content' ) ) {
	return;
}

echo '<nav ' . get_block_wrapper_attributes( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	array(
		'class'               => ! empty( $attributes['numbered'] ) ? 'is-numbered' : '',
		'aria-label'          => '' !== $neco_title ? $neco_title : __( '目次', 'wp-neco' ),
		'data-neco-toc-level' => (string) $neco_level,
	)
) . '>' . \WPNeco\Modules\Blocks\Toc::inner( $neco_title, ! empty( $attributes['collapsible'] ), ! empty( $attributes['initiallyOpen'] ), \WPNeco\Modules\Blocks\Toc::MARKER ) . '</nav>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- inner() escapes.
