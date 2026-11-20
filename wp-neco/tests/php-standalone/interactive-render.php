<?php
/**
 * Renders saved block markup through WPNeco\Modules\Blocks\Interactive (plain PHP, no
 * WordPress) for the browser checks of the public pages.
 * Run: php tests/php-standalone/interactive-render.php <method> <in.html> <out.html>
 */

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	function wp_unique_id( string $prefix = '' ): string {
		static $n = 0;
		return $prefix . ( ++$n );
	}
	function esc_attr( $s ): string {
		return htmlspecialchars( (string) $s, ENT_QUOTES );
	}
	function esc_html( $s ): string {
		return htmlspecialchars( (string) $s, ENT_QUOTES );
	}
	function esc_attr__( $s ): string {
		return esc_attr( $s );
	}
	function __( $s ) {
		return $s;
	}
	function wp_strip_all_tags( $s ): string {
		return trim( strip_tags( (string) $s ) );
	}
	function wp_json_encode( $v, int $flags = 0 ) {
		return json_encode( $v, $flags );
	}
	/** Minimal stand-in: the first tag, or the first tag with a class; attributes on it. */
	final class WP_HTML_Tag_Processor {
		private string $html;
		private int $at  = -1;
		private int $len = 0;
		public function __construct( string $html ) {
			$this->html = $html;
		}
		public function next_tag( $query = null ): bool {
			$class = is_array( $query ) ? ( $query['class_name'] ?? '' ) : '';
			$re    = '' === $class ? '/<[a-z][a-z0-9-]*\b[^>]*>/i' : '/<[a-z][a-z0-9-]*\b[^>]*\bclass="[^"]*\b' . preg_quote( $class, '/' ) . '\b[^"]*"[^>]*>/i';
			if ( ! preg_match( $re, $this->html, $m, PREG_OFFSET_CAPTURE ) ) {
				return false;
			}
			$this->at  = $m[0][1];
			$this->len = strlen( $m[0][0] );
			return true;
		}
		private function tag(): string {
			return substr( $this->html, $this->at, $this->len );
		}
		public function get_attribute( string $name ) {
			return preg_match( '/\s' . preg_quote( $name, '/' ) . '="([^"]*)"/', $this->tag(), $m ) ? html_entity_decode( $m[1], ENT_QUOTES ) : null;
		}
		public function set_attribute( string $name, string $value ): void {
			$tag = $this->tag();
			$val = htmlspecialchars( $value, ENT_QUOTES );
			$new = preg_match( '/\s' . preg_quote( $name, '/' ) . '="/', $tag )
				? preg_replace( '/(\s' . preg_quote( $name, '/' ) . '=")[^"]*/', '${1}' . $val, $tag, 1 )
				: preg_replace( '/^(<[a-z0-9-]+)/i', '$1 ' . $name . '="' . $val . '"', $tag, 1 );
			$this->html = substr( $this->html, 0, $this->at ) . $new . substr( $this->html, $this->at + $this->len );
			$this->len  = strlen( $new );
		}
		public function get_updated_html(): string {
			return $this->html;
		}
	}
	require __DIR__ . '/../../plugin/src/Modules/Blocks/Interactive.php';
	[ , $method, $in, $out ] = $argv;
	$html = (string) file_get_contents( $in );
	file_put_contents( $out, WPNeco\Modules\Blocks\Interactive::$method( $html, array() ) );
}
