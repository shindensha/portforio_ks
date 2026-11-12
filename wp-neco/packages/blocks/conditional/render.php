<?php
/**
 * WP-NECO 条件付き表示 — server render (design §7.3.1). Conditions checked on the server
 * (login state, roles, language, period, post type) remove the content from the page;
 * screen width is applied with CSS classes because the server cannot know it.
 *
 * Note for cached pages: login- and role-based conditions need a page cache that varies by
 * login state (most do); period conditions follow the cache lifetime.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 */

defined( 'ABSPATH' ) || exit;

$neco_login = (string) ( $attributes['login'] ?? 'any' );
if ( ( 'in' === $neco_login && ! is_user_logged_in() ) || ( 'out' === $neco_login && is_user_logged_in() ) ) {
	return;
}
$neco_roles = array_filter( array_map( 'sanitize_key', (array) ( $attributes['roles'] ?? array() ) ) );
if ( $neco_roles ) {
	$neco_user = wp_get_current_user();
	if ( ! $neco_user->exists() || ! array_intersect( $neco_roles, (array) $neco_user->roles ) ) {
		return;
	}
}
$neco_langs = array_filter( array_map( 'sanitize_key', (array) ( $attributes['languages'] ?? array() ) ) );
if ( $neco_langs && function_exists( 'pll_current_language' ) ) {
	$neco_current = (string) pll_current_language( 'slug' );
	if ( ! in_array( $neco_current, $neco_langs, true ) ) {
		return;
	}
}
$neco_now = time();
foreach ( array( 'from', 'until' ) as $neco_key ) {
	$neco_value = (string) ( $attributes[ $neco_key ] ?? '' );
	if ( '' === $neco_value ) {
		continue;
	}
	$neco_time = strtotime( get_gmt_from_date( $neco_value ) . ' UTC' );
	if ( false === $neco_time ) {
		continue;
	}
	if ( ( 'from' === $neco_key && $neco_now < $neco_time ) || ( 'until' === $neco_key && $neco_now > $neco_time ) ) {
		return;
	}
}
$neco_types = array_filter( array_map( 'sanitize_key', (array) ( $attributes['postTypes'] ?? array() ) ) );
if ( $neco_types && ! in_array( (string) get_post_type(), $neco_types, true ) ) {
	return;
}
$neco_devices = array_intersect( array( 'desktop', 'tablet', 'mobile' ), (array) ( $attributes['devices'] ?? array( 'desktop', 'tablet', 'mobile' ) ) );
if ( ! $neco_devices ) {
	return;
}
$neco_classes = array();
foreach ( array_diff( array( 'desktop', 'tablet', 'mobile' ), $neco_devices ) as $neco_hidden ) {
	$neco_classes[] = 'is-hidden-' . $neco_hidden;
}
printf(
	'<div %1$s>%2$s</div>',
	get_block_wrapper_attributes( array( 'class' => implode( ' ', $neco_classes ) ) ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	$content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered inner blocks.
);
