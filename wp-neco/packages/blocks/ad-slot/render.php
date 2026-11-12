<?php
/**
 * WP-NECO 広告枠 — server render (design §7.9). Disabled or deleted ads output nothing, so
 * changes reach public pages immediately.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 */

use WPNeco\Modules\Ads\Ads;

defined( 'ABSPATH' ) || exit;

if ( ! class_exists( Ads::class ) || is_feed() ) {
	return;
}
$neco_html = Ads::markup( (int) ( $attributes['adId'] ?? 0 ), ! empty( $attributes['auto'] ) );
if ( '' === $neco_html ) {
	return;
}
$neco_align = (string) ( $attributes['align'] ?? '' );
echo '<div class="wp-block-neco-ad-slot' . ( '' !== $neco_align ? ' align' . esc_attr( $neco_align ) : '' ) . '">' . $neco_html . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- ad code is registered by users with unfiltered_html (Ads::markup()).
