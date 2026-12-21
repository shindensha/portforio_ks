<?php
/**
 * WP-NECO タブ — server render. The tab bar is made from the titles of the inner 「タブの中身」
 * blocks. Panels after the first are `hidden="until-found"`, so the browser's find in page can
 * still reach them (view.ts then opens that tab). view.ts handles clicks and the arrow keys.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

$neco_panels = array();
foreach ( $block->inner_blocks as $neco_inner ) {
	if ( 'neco/tab' !== $neco_inner->name ) {
		continue;
	}
	$neco_panels[] = array(
		'title' => trim( (string) ( $neco_inner->attributes['title'] ?? '' ) ),
		'html'  => $neco_inner->render(),
	);
}
if ( ! $neco_panels ) {
	return;
}

// Ids unique on the page (a page can hold several tab blocks).
$neco_base = wp_unique_id( 'neco-tabs-' );

$neco_style   = in_array( $attributes['tabStyle'] ?? '', array( 'underline', 'box', 'pill' ), true ) ? $attributes['tabStyle'] : 'underline';
$neco_justify = in_array( $attributes['justify'] ?? '', array( 'start', 'center', 'stretch' ), true ) ? $attributes['justify'] : 'start';
$neco_label   = trim( (string) ( $attributes['label'] ?? '' ) );

$neco_buttons = '';
$neco_bodies  = '';
foreach ( $neco_panels as $neco_i => $neco_panel ) {
	$neco_first = 0 === $neco_i;
	/* translators: %d: tab number */
	$neco_title    = '' !== $neco_panel['title'] ? $neco_panel['title'] : sprintf( __( 'タブ %d', 'wp-neco' ), $neco_i + 1 );
	$neco_tab_id   = $neco_base . '-tab-' . ( $neco_i + 1 );
	$neco_panel_id = $neco_base . '-panel-' . ( $neco_i + 1 );
	$neco_buttons .= sprintf(
		'<button type="button" class="neco-tabs__tab" role="tab" id="%1$s" aria-controls="%2$s" aria-selected="%3$s" tabindex="%4$s">%5$s</button>',
		esc_attr( $neco_tab_id ),
		esc_attr( $neco_panel_id ),
		$neco_first ? 'true' : 'false',
		$neco_first ? '0' : '-1',
		esc_html( $neco_title )
	);
	$neco_bodies .= sprintf(
		'<div class="neco-tabs__panel" role="tabpanel" id="%1$s" aria-labelledby="%2$s" tabindex="0"%3$s>%4$s</div>',
		esc_attr( $neco_panel_id ),
		esc_attr( $neco_tab_id ),
		$neco_first ? '' : ' hidden="until-found"',
		$neco_panel['html'] // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered blocks.
	);
}

printf(
	'<div %1$s data-neco-tabs><div class="neco-tabs__list" role="tablist"%2$s>%3$s</div>%4$s</div>',
	get_block_wrapper_attributes( array( 'class' => 'neco-tabs is-tabs-' . $neco_style . ' is-justify-' . $neco_justify ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	'' !== $neco_label ? ' aria-label="' . esc_attr( $neco_label ) . '"' : '',
	$neco_buttons, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	$neco_bodies // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
);
