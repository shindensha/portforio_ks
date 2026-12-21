<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) for the public hotspot: every marker gets a
 * keyboard button, both for the saved markup with data-index (current) and without (old).
 * Run: php tests/php-standalone/hotspot.php
 */

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}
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
	function wp_strip_all_tags( $s ): string {
		return trim( strip_tags( (string) $s ) );
	}
	function wp_json_encode( $v, int $flags = 0 ) {
		return json_encode( $v, $flags );
	}
	/** Minimal stand-in: sets attributes on the first tag. */
	final class WP_HTML_Tag_Processor {
		private string $html;
		private array $set = array();
		public function __construct( string $html ) {
			$this->html = $html;
		}
		public function next_tag(): bool {
			return (bool) preg_match( '/<[a-z]/i', $this->html );
		}
		public function set_attribute( string $n, string $v ): void {
			$this->set[ $n ] = $v;
		}
		public function get_updated_html(): string {
			$attrs = '';
			foreach ( $this->set as $n => $v ) {
				$attrs .= ' ' . $n . '="' . htmlspecialchars( $v, ENT_QUOTES ) . '"';
			}
			return (string) preg_replace( '/^(\s*<[a-z0-9]+)/i', '$1' . $attrs, $this->html, 1 );
		}
	}
	require __DIR__ . '/../../plugin/src/Modules/Blocks/Interactive.php';

	// php hotspot.php --render in.html out.html: the public markup for the browser check.
	if ( isset( $argv[1] ) && '--render' === $argv[1] ) {
		file_put_contents( $argv[3], WPNeco\Modules\Blocks\Interactive::hotspot( (string) file_get_contents( $argv[2] ), array() ) );
		exit( 0 );
	}

	$spot = static function ( string $marker, string $title, string $text ): string {
		return '<div class="neco-hotspot__spot" style="left:20%;top:30%">' . $marker . '<span class="neco-hotspot__content"><strong class="neco-hotspot__title">' . $title . '</strong><span class="neco-hotspot__text">' . $text . '</span></span></div>';
	};
	$wrap = static function ( string $spots ): string {
		return '<figure class="wp-block-neco-hotspot"><img src="x.jpg" alt=""/>' . $spots . '</figure>';
	};
	$current = $wrap(
		$spot( '<span class="neco-hotspot__marker" data-label="1" data-index="0" aria-hidden="true"></span>', 'First', 'First explanation' ) .
		$spot( '<span class="neco-hotspot__marker" data-label="2" data-index="1" aria-hidden="true"></span>', 'Second &amp; more', 'Second explanation' )
	);
	$old = $wrap(
		$spot( '<span class="neco-hotspot__marker" data-label="A" aria-hidden="true"></span>', 'Old one', 'Old explanation' ) .
		$spot( '<span class="neco-hotspot__marker" data-label="B" aria-hidden="true"></span>', 'Old two', 'Old explanation 2' )
	);
	$reordered = $wrap( $spot( '<span aria-hidden="true" data-index="0" class="neco-hotspot__marker is-x" data-label="★"></span>', 'Star', 'Star text' ) );

	foreach ( array( 'current (data-index)' => array( $current, 2, array( '1', '2' ) ), 'old (no data-index)' => array( $old, 2, array( 'A', 'B' ) ), 'other attribute order' => array( $reordered, 1, array( '★' ) ) ) as $label => [ $html, $count, $labels ] ) {
		$out = WPNeco\Modules\Blocks\Interactive::hotspot( $html, array() );
		preg_match_all( '#<button type="button" class="neco-hotspot__button" aria-controls="([^"]+)"[^>]*aria-label="([^"]*)"[^>]*>([^<]*)</button>#', $out, $buttons, PREG_SET_ORDER );
		check( "$label: one button per marker", count( $buttons ) === $count, (string) count( $buttons ) . ' ' . $out );
		check( "$label: button text is the marker label", array_column( $buttons, 3 ) === $labels, json_encode( array_column( $buttons, 3 ), JSON_UNESCAPED_UNICODE ) );
		$ids_ok = true;
		foreach ( $buttons as $b ) {
			$ids_ok = $ids_ok && 1 === substr_count( $out, 'id="' . $b[1] . '"' );
		}
		check( "$label: each button controls its own explanation", $ids_ok );
		check( "$label: markers are kept for no-JS and hidden once ready", substr_count( $out, 'neco-hotspot__marker' ) === $count && substr_count( $out, 'data-wp-bind--hidden="context.ready"' ) === $count );
		check( "$label: explanations stay in the markup (readable without JS)", substr_count( $out, 'neco-hotspot__content' ) === $count );
		check( "$label: interactive store and keyboard handler on the wrapper", str_contains( $out, 'data-wp-interactive="neco/hotspot"' ) && str_contains( $out, 'data-wp-on--keydown="actions.keydown"' ) );
	}
	$out = WPNeco\Modules\Blocks\Interactive::hotspot( $current, array() );
	check( 'title with an entity becomes a readable button name', str_contains( $out, 'aria-label="2. Second &amp; more"' ), $out );
	check( 'data-index is kept on the marker', str_contains( $out, 'data-index="1"' ) );
	$twice = WPNeco\Modules\Blocks\Interactive::hotspot( $out, array() );
	check( 'running twice does not add buttons twice', 2 === substr_count( $twice, 'class="neco-hotspot__button"' ) );

	echo $failures ? "\n{$failures} failed\n" : "\nall hotspot checks passed\n";
	exit( $failures ? 1 : 0 );
}
