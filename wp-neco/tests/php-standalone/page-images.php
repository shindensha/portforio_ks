<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) of 「ページ内の画像の効果」: the stored page setting,
 * which effects each image / gallery gets (own effects win, galleries get the lightbox, links
 * kept), and the real motion renderer only inside the page content.
 * With an output path it also writes a public-like page for the browser check:
 * php tests/php-standalone/page-images.php [out.html]
 */

namespace WPNeco\Core\Assets {
	/** Stand-in: records the features a page uses. */
	class AssetManager {
		/** @var string[] */
		public array $used = array();
		public function use( string $feature ): void {
			$this->used[] = $feature;
		}
	}
}

namespace WPNeco\Core\Settings {
	/** Stand-in for the settings store (only the meta key). */
	final class Store {
		public const PAGE_META = '_neco_page';
		public const SCHEMA    = 1;
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	require __DIR__ . '/wp-stubs.php';
	$failures = 0;
	function check( string $name, bool $ok, string $detail = '' ): void {
		global $failures;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
		if ( ! $ok ) {
			++$failures;
		}
	}
	function trailingslashit( $s ) {
		return rtrim( (string) $s, '/\\' ) . '/';
	}
	function apply_filters( $hook, $value ) {
		return $value;
	}
	function add_filter( ...$args ) {}
	function add_action( ...$args ) {}
	function _wp_to_kebab_case( $s ) {
		return strtolower( (string) preg_replace( '/(?<=[a-z0-9])(?=[A-Z0-9])|[^A-Za-z0-9]+/', '-', (string) $s ) );
	}
	function get_the_ID() {
		return $GLOBALS['neco_post'];
	}
	function get_post_meta( $id, $key, $single ) {
		return $GLOBALS['neco_meta'][ $id ][ $key ] ?? '';
	}
	/** Minimal stand-in: the first tag; classes and attributes on it. */
	final class WP_HTML_Tag_Processor {
		private string $html;
		private int $at  = -1;
		private int $len = 0;
		public function __construct( string $html ) {
			$this->html = $html;
		}
		public function next_tag( $query = null ): bool {
			if ( ! preg_match( '/<[a-z][a-z0-9-]*\b[^>]*>/i', $this->html, $m, PREG_OFFSET_CAPTURE ) ) {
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
		public function add_class( string $class ): void {
			$current = (string) $this->get_attribute( 'class' );
			if ( ! in_array( $class, preg_split( '/\s+/', $current ), true ) ) {
				$this->set_attribute( 'class', trim( $current . ' ' . $class ) );
			}
		}
		public function get_updated_html(): string {
			return $this->html;
		}
	}
	$root = realpath( __DIR__ . '/../..' );
	require $root . '/plugin/src/Core/Security/Sanitizer.php';
	require $root . '/plugin/src/Core/Settings/PageMeta.php';
	require $root . '/plugin/src/Modules/Motion/EffectRegistry.php';
	require $root . '/plugin/src/Modules/Motion/Fx.php';
	require $root . '/plugin/src/Modules/Motion/Renderer.php';
	require $root . '/plugin/src/Modules/Motion/PageImages.php';

	use WPNeco\Core\Settings\PageMeta;
	use WPNeco\Modules\Motion\PageImages;
	use WPNeco\Modules\Motion\Renderer;
	use WPNeco\Modules\Motion\Fx;
	use WPNeco\Modules\Motion\EffectRegistry;

	// Stored setting.
	$clean = PageMeta::sanitize( array( 'images' => array( 'hover' => 'zoom', 'click' => 'lightbox', 'reveal' => 'evil' ), 'display' => array( 'header' => 'hide' ) ) );
	check( 'meta: known choices kept, unknown dropped, other settings untouched', array( 'hover' => 'zoom', 'click' => 'lightbox' ) === ( $clean['images'] ?? null ) && 'hide' === ( $clean['display']['header'] ?? '' ), wp_json_encode( $clean ) );
	$clean = PageMeta::sanitize( array( 'images' => array( 'hover' => '', 'click' => '', 'reveal' => '' ) ) );
	check( 'meta: all "なし" → nothing stored', ! isset( $clean['images'] ), wp_json_encode( $clean ) );
	check( 'settings: nothing chosen → off', null === PageImages::settings( array( 'hover' => '' ) ) && null === PageImages::settings( 'x' ) );

	$all   = PageImages::settings( array( 'hover' => 'zoom', 'click' => 'lightbox', 'reveal' => 'fade-up' ) );
	$img   = '<figure class="wp-block-image size-large"><img src="a.jpg" alt="海"/></figure>';
	$block = static fn( $name, $attrs = array(), $extra = array() ) => array_merge( array( 'blockName' => $name, 'attrs' => $attrs ), $extra );
	$ids   = static function ( $fx ) {
		$out = array();
		foreach ( array( 'anim', 'interact' ) as $list ) {
			foreach ( $fx[ $list ] ?? array() as $item ) {
				$out[] = $item['effect'];
			}
		}
		sort( $out );
		return implode( ',', $out );
	};

	$fx = PageImages::apply( $block( 'core/image' ), $img, $all );
	check( 'image: hover zoom, entrance and lightbox', 'click.lightbox,hover.zoom,reveal.fade-up' === $ids( $fx ), $ids( $fx ) );
	$own = array( 'v' => 1, 'interact' => array( array( 'id' => 'hv', 'effect' => 'hover.lift', 'trigger' => 'hover' ) ) );
	$fx  = PageImages::apply( $block( 'core/image', array( 'necoFx' => $own ) ), $img, $all );
	check( 'image with its own hover effect: its own comes first (it wins)', 'hover.lift' === $fx['interact'][0]['effect'] && 'hover.zoom' === $fx['interact'][1]['effect'], wp_json_encode( $fx ) );
	$fxr = new Fx( new EffectRegistry( $root . '/plugin/data/effects' ) );
	$groups = $fxr->normalize( $fx, 'core/image' );
	check( 'image with its own hover effect: after normalizing, own hover + page entrance + lightbox', 'hover.lift' === ( $groups['hover']['effect']['id'] ?? '' ) && isset( $groups['reveal'], $groups['click'] ), wp_json_encode( array_keys( $groups ) ) );
	$fx = PageImages::apply( $block( 'core/image', array(), array( 'necoInGallery' => true ) ), $img, $all );
	check( 'image in a gallery: no lightbox of its own (the gallery has it)', 'hover.zoom,reveal.fade-up' === $ids( $fx ), $ids( $fx ) );
	$gallery = '<figure class="wp-block-gallery has-nested-images">' . $img . $img . '</figure>';
	$fx      = PageImages::apply( $block( 'core/gallery', array( 'linkTo' => 'none' ) ), $gallery, $all );
	check( 'gallery: the lightbox only (hover / entrance stay on its images)', 'click.lightbox' === $ids( $fx ), $ids( $fx ) );
	check( 'gallery linking to attachment pages: no lightbox', null === PageImages::apply( $block( 'core/gallery', array( 'linkTo' => 'attachment' ) ), $gallery, $all ) );
	$linked = '<figure class="wp-block-image"><a href="/contact/"><img src="a.jpg" alt=""/></a></figure>';
	$fx     = PageImages::apply( $block( 'core/image', array( 'linkDestination' => 'custom' ) ), $linked, $all );
	check( 'image linking to a page: keeps the link (no lightbox), still zooms', 'hover.zoom,reveal.fade-up' === $ids( $fx ), $ids( $fx ) );
	$media = '<figure class="wp-block-image"><a href="/wp-content/uploads/a-large.jpg"><img src="a.jpg" alt=""/></a></figure>';
	check( 'image linking to its own file: lightbox', str_contains( $ids( PageImages::apply( $block( 'core/image' ), $media, $all ) ), 'click.lightbox' ) );
	check( 'image with WordPress\'s own "クリックで拡大": no second lightbox', ! str_contains( $ids( PageImages::apply( $block( 'core/image', array( 'lightbox' => array( 'enabled' => true ) ) ), $img, $all ) ), 'click.lightbox' ) );
	check( 'image with the class neco-no-page-fx: left out', null === PageImages::apply( $block( 'core/image', array( 'className' => 'is-style-rounded neco-no-page-fx' ) ), $img, $all ) );
	check( 'other blocks: not touched', null === PageImages::apply( $block( 'core/paragraph' ), '<p>a</p>', $all ) && null === PageImages::apply( $block( 'core/cover' ), '<div class="wp-block-cover"><img src="a.jpg"></div>', $all ) );
	$child = PageImages::mark_children( array( 'blockName' => 'core/image' ), array(), (object) array( 'name' => 'core/gallery' ) );
	check( 'images inside a gallery are marked when rendering', ! empty( $child['necoInGallery'] ) && empty( PageImages::mark_children( array( 'blockName' => 'core/image' ), array(), (object) array( 'name' => 'core/group' ) )['necoInGallery'] ) );

	// The real renderer: only inside the page's content.
	$GLOBALS['neco_post'] = 7;
	$GLOBALS['neco_meta'] = array( 7 => array( '_neco_page' => array( 'images' => array( 'hover' => 'zoom', 'click' => 'lightbox' ) ) ) );
	$assets   = new WPNeco\Core\Assets\AssetManager();
	$renderer = new Renderer( $fxr, $assets );
	check( 'outside the content (header, footer): unchanged', $img === $renderer->render( $img, $block( 'core/image' ) ) );
	PageImages::enter( '' );
	$out = $renderer->render( $img, $block( 'core/image' ) );
	check( 'in the content: zoom and lightbox classes, their CSS / runtime used', str_contains( $out, 'neco-hv-zoom' ) && str_contains( $out, 'neco-ck-lightbox' ) && in_array( 'motion:interact', $assets->used, true ), $out . ' ' . implode( ',', $assets->used ) );
	$GLOBALS['neco_meta'][7]['_neco_page'] = array();
	check( 'page without the setting: unchanged', $img === $renderer->render( $img, $block( 'core/image' ) ) );
	PageImages::leave( '' );

	// Public-like page for the browser check.
	if ( isset( $argv[1] ) ) {
		$GLOBALS['neco_meta'][7]['_neco_page'] = array( 'images' => array( 'hover' => 'zoom', 'click' => 'lightbox' ) );
		PageImages::enter( '' );
		$svg = static fn( $color, $label ) => 'data:image/svg+xml,' . rawurlencode( '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="' . $color . '"/><text x="300" y="210" font-size="60" text-anchor="middle" fill="#fff">' . $label . '</text></svg>' );
		$image = static fn( $id, $color, $label, $inner = '' ) => '<figure class="wp-block-image size-large" id="' . $id . '">' . ( '' !== $inner ? $inner : '<img src="' . $svg( $color, $label ) . '" alt="' . $label . '" width="600" height="400"/>' ) . '<figcaption class="wp-element-caption">' . $label . 'の説明</figcaption></figure>';
		$single  = $renderer->render( $image( 'single', '#0a7', '一枚目' ), $block( 'core/image' ) );
		$linked  = $renderer->render( $image( 'linked', '#a50', 'リンク', '<a href="https://example.test/contact/"><img src="' . $svg( '#a50', 'リンク' ) . '" alt="リンク" width="600" height="400"/></a>' ), $block( 'core/image', array( 'linkDestination' => 'custom' ) ) );
		$skipped = $renderer->render( $image( 'skipped', '#555', '対象外' ), $block( 'core/image', array( 'className' => 'neco-no-page-fx' ) ) );
		$inner   = '';
		foreach ( array( array( '#36c', 'A' ), array( '#c36', 'B' ), array( '#6a3', 'C' ) ) as $i => $c ) {
			$inner .= $renderer->render( $image( 'g' . $i, $c[0], $c[1] ), $block( 'core/image', array(), array( 'necoInGallery' => true ) ) );
		}
		$gallery = $renderer->render( '<figure class="wp-block-gallery has-nested-images columns-3 is-layout-flex" id="gallery">' . $inner . '</figure>', $block( 'core/gallery', array( 'linkTo' => 'none' ) ) );
		PageImages::leave( '' );
		$css = '';
		foreach ( array( 'node_modules/@wordpress/block-library/build-style/style.css', 'plugin/modules/motion/assets/core.css', 'plugin/modules/motion/assets/interact.css', 'packages/blocks/shared/lightbox.css' ) as $f ) {
			$css .= file_get_contents( $root . '/' . $f ) . "\n"; // phpcs:ignore
		}
		$runtime = file_get_contents( $root . '/plugin/build/motion-runtime.js' ); // phpcs:ignore
		$html    = '<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>body{margin:0;font-family:sans-serif}main{max-width:900px;margin:0 auto;padding:20px}img{max-width:100%;height:auto}' . $css . '</style></head><body><main>'
			. $single . $linked . $skipped . $gallery . '</main><script type="module">' . $runtime . '</script></body></html>';
		file_put_contents( $argv[1], $html ); // phpcs:ignore
	}

	echo $failures ? "\n$failures FAILED\n" : "\nall page image checks passed\n";
	exit( $failures ? 1 : 0 );
}
