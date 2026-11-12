<?php
/**
 * WP-NECO 見出しデザイン (neco/heading) — server render.
 *
 * Output is a plain h2–h4 so table-of-contents and SEO tools read it as a heading. The text is
 * stored in the block attributes (dynamic block), so changing a design never breaks saved posts.
 * Entrance animations come from the Motion module (necoFx, effects heading.*).
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

$neco_designs = $block->block_type->attributes['design']['enum'] ?? array( 'left-line' );
$neco_design  = in_array( $attributes['design'] ?? '', $neco_designs, true ) ? $attributes['design'] : 'left-line';
$neco_level   = in_array( (int) ( $attributes['level'] ?? 2 ), array( 2, 3, 4 ), true ) ? (int) $attributes['level'] : 2;
$neco_text    = wp_kses_post( (string) ( $attributes['content'] ?? '' ) );

if ( '' === trim( wp_strip_all_tags( $neco_text ) ) ) {
	return;
}

$neco_counted  = in_array( $neco_design, array( 'ring-number', 'hexagon-number', 'big-number', 'step-label', 'tag-number', 'chapter' ), true );
$neco_defaults = array(
	'step-label' => 'STEP',
	'chapter'    => 'CHAPTER',
	'tag-number' => 'No.',
);

$neco_classes = array( 'is-design-' . $neco_design, 'is-level-' . $neco_level );
if ( $neco_counted ) {
	$neco_classes[] = 'is-counted';
}

$neco_color  = static function ( $value ): string {
	$value = is_string( $value ) ? trim( $value ) : '';
	if ( preg_match( '/^var:preset\|color\|([a-z0-9-]+)$/', $value, $match ) ) {
		return 'var(--wp--preset--color--' . $match[1] . ')';
	}
	$hex = sanitize_hex_color( $value );
	return is_string( $hex ) ? $hex : '';
};
$neco_style  = array();
$neco_accent = $neco_color( $attributes['accentColor'] ?? '' );
$neco_sub    = $neco_color( $attributes['subColor'] ?? '' );
if ( '' !== $neco_accent ) {
	$neco_style[] = '--neco-h-accent:' . $neco_accent;
}
if ( '' !== $neco_sub ) {
	$neco_style[] = '--neco-h-sub:' . $neco_sub;
}

$neco_extra = array(
	'class'            => implode( ' ', $neco_classes ),
	'data-level-label' => 'H' . $neco_level,
);
if ( $neco_style ) {
	$neco_extra['style'] = implode( ';', $neco_style );
}
if ( $neco_counted ) {
	$neco_number = trim( sanitize_text_field( (string) ( $attributes['number'] ?? '' ) ) );
	$neco_label  = trim( sanitize_text_field( (string) ( $attributes['numberLabel'] ?? '' ) ) );
	if ( '' === $neco_label ) {
		$neco_label = $neco_defaults[ $neco_design ] ?? '';
	}
	if ( '' !== $neco_number ) {
		$neco_extra['data-num'] = mb_substr( $neco_number, 0, 8 );
	}
	if ( '' !== $neco_label ) {
		$neco_extra['data-label'] = mb_substr( $neco_label, 0, 16 );
	}
}

printf(
	'<h%1$d %2$s><span class="neco-heading__text">%3$s</span></h%1$d>',
	(int) $neco_level,
	get_block_wrapper_attributes( $neco_extra ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	$neco_text // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_kses_post above.
);
