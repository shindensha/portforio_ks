<?php
/**
 * "ページ内の画像の効果": one setting for every image of a page (hover zoom, lightbox, entrance).
 *
 * Stored in the page settings (`_neco_page` → `images`). When the page content renders, each image
 * block gets the chosen effects as if they were set on it; an effect set on the image itself wins
 * (one effect per kind). In a gallery the lightbox goes on the gallery, so its images can be paged
 * through; images that link to another page keep their link (no lightbox). An image with the class
 * `neco-no-page-fx` is left out. Only the page's own content is affected (not the header / footer).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Motion;

use WPNeco\Core\Settings\PageMeta;

defined( 'ABSPATH' ) || exit;

/**
 * "ページ内の画像の効果": page-wide effects for image blocks.
 */
final class PageImages {

	public const SKIP_CLASS = 'neco-no-page-fx';

	/**
	 * Post whose content is rendering (0 outside the content).
	 *
	 * @var int
	 */
	private static int $post = 0;

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		// do_blocks runs on the_content at priority 9.
		add_filter( 'the_content', array( self::class, 'enter' ), 8 );
		add_filter( 'the_content', array( self::class, 'leave' ), 10 );
		add_filter( 'render_block_data', array( self::class, 'mark_children' ), 10, 3 );
	}

	/**
	 * The post's content starts rendering.
	 *
	 * @param mixed $content Content.
	 * @return mixed
	 */
	public static function enter( $content ) {
		self::$post = (int) get_the_ID();
		return $content;
	}

	/**
	 * The post's content has rendered.
	 *
	 * @param mixed $content Content.
	 * @return mixed
	 */
	public static function leave( $content ) {
		self::$post = 0;
		return $content;
	}

	/**
	 * Images inside a gallery are marked, so the lightbox goes on the gallery instead.
	 *
	 * @param array<string,mixed> $parsed Parsed block.
	 * @param array<string,mixed> $source Source block.
	 * @param mixed               $parent Parent block (WP_Block) or null.
	 * @return array<string,mixed>
	 */
	public static function mark_children( $parsed, $source = array(), $parent = null ): array {
		$parsed = (array) $parsed;
		if ( is_object( $parent ) && isset( $parent->name ) && 'core/gallery' === $parent->name ) {
			$parsed['necoInGallery'] = true;
		}
		return $parsed;
	}

	/**
	 * Page setting of the post whose content is rendering, or null.
	 *
	 * @return array{hover:string,click:string,reveal:string}|null
	 */
	public static function current(): ?array {
		if ( self::$post <= 0 ) {
			return null;
		}
		$page = get_post_meta( self::$post, PageMeta::KEY, true );
		return is_array( $page ) ? self::settings( $page['images'] ?? null ) : null;
	}

	/**
	 * Clean setting, or null when nothing is chosen.
	 *
	 * @param mixed $raw Stored value.
	 * @return array{hover:string,click:string,reveal:string}|null
	 */
	public static function settings( $raw ): ?array {
		if ( ! is_array( $raw ) ) {
			return null;
		}
		$out = array();
		foreach ( PageMeta::IMAGES as $key => $options ) {
			$value       = isset( $raw[ $key ] ) && is_string( $raw[ $key ] ) ? $raw[ $key ] : '';
			$out[ $key ] = in_array( $value, $options, true ) ? $value : '';
		}
		return '' === implode( '', $out ) ? null : $out;
	}

	/**
	 * The block's necoFx with the page effects added (its own effects first, so they win).
	 * Null when the page setting does not apply to this block.
	 *
	 * @param array<string,mixed>                          $block    Parsed block.
	 * @param string                                       $html     Rendered block.
	 * @param array{hover:string,click:string,reveal:string} $settings Page setting.
	 * @return array<string,mixed>|null
	 */
	public static function apply( array $block, string $html, array $settings ): ?array {
		$name  = (string) ( $block['blockName'] ?? '' );
		$attrs = isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array();
		if ( ! in_array( $name, array( 'core/image', 'core/gallery' ), true ) ) {
			return null;
		}
		if ( str_contains( ' ' . (string) ( $attrs['className'] ?? '' ) . ' ', ' ' . self::SKIP_CLASS . ' ' ) ) {
			return null;
		}
		$own  = isset( $attrs[ Renderer::ATTRIBUTE ] ) && is_array( $attrs[ Renderer::ATTRIBUTE ] ) ? $attrs[ Renderer::ATTRIBUTE ] : array();
		$anim = array();
		$act  = array();
		if ( 'core/image' === $name ) {
			if ( '' !== $settings['reveal'] ) {
				$anim[] = array(
					'id'      => 'prv',
					'effect'  => 'reveal.' . $settings['reveal'],
					'trigger' => 'inview',
					'params'  => array(),
				);
			}
			if ( '' !== $settings['hover'] ) {
				$act[] = array(
					'id'      => 'phv',
					'effect'  => 'hover.' . $settings['hover'],
					'trigger' => 'hover',
					'params'  => array(),
				);
			}
		}
		if ( 'lightbox' === $settings['click'] && self::can_lightbox( $name, $attrs, $html, ! empty( $block['necoInGallery'] ) ) ) {
			$anim[] = array(
				'id'      => 'pck',
				'effect'  => 'click.lightbox',
				'trigger' => 'click',
				'params'  => array(),
			);
		}
		if ( ! $anim && ! $act ) {
			return null;
		}
		$own['v']        = $own['v'] ?? 1;
		$own['anim']     = array_merge( isset( $own['anim'] ) && is_array( $own['anim'] ) ? array_values( $own['anim'] ) : array(), $anim );
		$own['interact'] = array_merge( isset( $own['interact'] ) && is_array( $own['interact'] ) ? array_values( $own['interact'] ) : array(), $act );
		return $own;
	}

	/**
	 * Lightbox only where clicking does not already do something else.
	 *
	 * @param string              $name       Block name.
	 * @param array<string,mixed> $attrs      Block attributes.
	 * @param string              $html       Rendered block.
	 * @param bool                $in_gallery Image inside a gallery.
	 */
	private static function can_lightbox( string $name, array $attrs, string $html, bool $in_gallery ): bool {
		if ( 'core/gallery' === $name ) {
			return 'attachment' !== ( $attrs['linkTo'] ?? '' ) && ! self::links_elsewhere( $html );
		}
		if ( $in_gallery || ! empty( $attrs['lightbox']['enabled'] ) ) {
			return false; // The gallery has it / WordPress's own "クリックで拡大".
		}
		return ! self::links_elsewhere( $html );
	}

	/**
	 * Whether an image of the block links to something other than an image file.
	 *
	 * @param string $html Rendered block.
	 */
	private static function links_elsewhere( string $html ): bool {
		if ( ! preg_match_all( '/<a\b[^>]*\bhref\s*=\s*(["\'])(.*?)\1/i', $html, $links ) ) {
			return false;
		}
		foreach ( $links[2] as $href ) {
			if ( ! preg_match( '/\.(jpe?g|png|gif|webp|avif)(\?|#|$)/i', html_entity_decode( $href ) ) ) {
				return true;
			}
		}
		return false;
	}
}
