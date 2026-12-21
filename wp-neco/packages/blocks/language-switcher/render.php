<?php
/**
 * WP-NECO 言語切替 — server render (design §7.5.9). Data comes from the language adapter
 * (Polylang). Without Polylang nothing is shown on public pages.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 */

use WPNeco\Core\I18n\Languages;

defined( 'ABSPATH' ) || exit;

$neco_languages = Languages::for_current_page( ! empty( $attributes['hideUntranslated'] ) );
if ( ! empty( $attributes['hideCurrent'] ) ) {
	$neco_languages = array_values( array_filter( $neco_languages, static fn( $l ) => ! $l['current'] ) );
}
// One language only (or Polylang not set up): nothing to switch to.
if ( count( $neco_languages ) < ( ! empty( $attributes['hideCurrent'] ) ? 1 : 2 ) ) {
	if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
		echo '<p class="neco-language-switcher__notice">' . esc_html__( '言語切替には Polylang で2つ以上の言語が必要です。言語を追加すると、ここに表示されます（公開ページでは、それまで何も表示しません）。', 'wp-neco' ) . '</p>';
	}
	return;
}
$neco_by_slug = 'slug' === ( $attributes['label'] ?? 'name' );
$neco_label   = static function ( array $language ) use ( $neco_by_slug ): string {
	return $neco_by_slug ? strtoupper( $language['slug'] ) : $language['name'];
};
$neco_wrapper = get_block_wrapper_attributes(
	array( 'class' => 'is-' . ( 'vertical' === ( $attributes['orientation'] ?? '' ) ? 'vertical' : 'horizontal' ) )
);

if ( 'dropdown' === ( $attributes['display'] ?? 'list' ) ) {
	$neco_current = null;
	foreach ( $neco_languages as $neco_language ) {
		if ( $neco_language['current'] ) {
			$neco_current = $neco_language;
		}
	}
	echo '<nav ' . $neco_wrapper . ' aria-label="' . esc_attr__( '言語', 'wp-neco' ) . '"><details class="neco-language-switcher__dropdown"><summary>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	echo esc_html( $neco_current ? $neco_label( $neco_current ) : __( '言語', 'wp-neco' ) );
	echo '</summary><ul class="neco-language-switcher__list">';
} else {
	echo '<nav ' . $neco_wrapper . ' aria-label="' . esc_attr__( '言語', 'wp-neco' ) . '"><ul class="neco-language-switcher__list">'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
}
foreach ( $neco_languages as $neco_language ) {
	printf(
		'<li class="neco-language-switcher__item%1$s"><a href="%2$s" hreflang="%3$s" lang="%3$s"%4$s>%5$s</a></li>',
		$neco_language['current'] ? ' is-current' : ( $neco_language['translated'] ? '' : ' is-untranslated' ),
		esc_url( $neco_language['url'] ),
		esc_attr( str_replace( '_', '-', $neco_language['locale'] ? $neco_language['locale'] : $neco_language['slug'] ) ),
		$neco_language['current'] ? ' aria-current="true"' : '',
		esc_html( $neco_label( $neco_language ) )
	);
}
echo 'dropdown' === ( $attributes['display'] ?? 'list' ) ? '</ul></details></nav>' : '</ul></nav>';
