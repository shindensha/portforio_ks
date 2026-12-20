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
function esc_url_raw( $s, $protocols = null ) {
	$s = trim( (string) $s );
	if ( preg_match( '#^(https?:)?//|^/|^\#|^data:image/#i', $s ) ) {
		return $s;
	}
	if ( is_array( $protocols ) && preg_match( '#^([a-z]+):#i', $s, $m ) && in_array( strtolower( $m[1] ), $protocols, true ) ) {
		return $s;
	}
	return '';
}
function esc_url( $s, $protocols = null ) {
	return htmlspecialchars( esc_url_raw( $s, $protocols ), ENT_QUOTES );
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
