<?php
/**
 * Minimal stand-ins for the WordPress helpers used by the stand-alone checks.
 */

function __( $s ) {
	return $s;
}
function esc_html__( $s ) {
	return $s;
}
function sanitize_text_field( $s ) {
	return trim( preg_replace( '/[\r\n\t ]+/', ' ', strip_tags( (string) $s ) ) );
}
function sanitize_textarea_field( $s ) {
	return trim( strip_tags( (string) $s ) );
}
function esc_url_raw( $s ) {
	$s = trim( (string) $s );
	return preg_match( '#^(https?:)?//|^/|^data:image/#i', $s ) ? $s : '';
}
function esc_url( $s ) {
	return htmlspecialchars( esc_url_raw( $s ), ENT_QUOTES );
}
function esc_attr( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES );
}
function esc_html( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES );
}
function absint( $s ) {
	return abs( (int) $s );
}
function wp_json_encode( $v ) {
	return json_encode( $v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
}
function esc_attr__( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES );
}
