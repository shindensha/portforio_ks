<?php
/**
 * Automatic ad insertion (design §7.9). Off by default. When enabled the defaults are "one
 * before the first H2, at most 3, at least 5 paragraphs apart". Ads are inserted virtually: at
 * `the_content` priority 8 (before do_blocks) the top-level blocks of the main query's single
 * post get `<!-- wp:neco/ad-slot {"adId":N,"auto":true} /-->` between them. Saved content is
 * never changed. Feeds, REST, excerpts and (unless allowed) previews are skipped; posts with a
 * manual ad slot are skipped by default.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Ads;

defined( 'ABSPATH' ) || exit;

/**
 * Rule-based insertion.
 */
final class AutoInsert {

	public const OPTION    = 'neco_ads_auto';
	public const POSITIONS = array( 'first-paragraph', 'before-toc', 'first-h2', 'each-h2', 'nth-h2', 'end' );

	/**
	 * Attach the content filter.
	 */
	public static function hooks(): void {
		add_filter( 'the_content', array( self::class, 'filter' ), 8 );
	}

	/**
	 * Rules with defaults.
	 *
	 * @return array{enabled:bool,ads:int[],postTypes:string[],categories:int[],excludeCategories:int[],tags:int[],exclude:int[],position:string,nth:int,max:int,gap:int,skipManual:bool,preview:bool}
	 */
	public static function rules(): array {
		$raw = get_option( self::OPTION, array() );
		return self::clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Clean rules (also used when settings are restored from a backup).
	 *
	 * @param array<string,mixed> $raw Raw rules.
	 * @return array{enabled:bool,ads:int[],postTypes:string[],categories:int[],excludeCategories:int[],tags:int[],exclude:int[],position:string,nth:int,max:int,gap:int,skipManual:bool,preview:bool}
	 */
	public static function clean( array $raw ): array {
		$ids = static fn( $v ): array => array_values( array_filter( array_map( 'absint', (array) $v ) ) );
		return array(
			'enabled'           => ! empty( $raw['enabled'] ),
			'ads'               => $ids( $raw['ads'] ?? array() ),
			'postTypes'         => array_values( array_filter( array_map( 'sanitize_key', (array) ( $raw['postTypes'] ?? array( 'post' ) ) ) ) ),
			'categories'        => $ids( $raw['categories'] ?? array() ),
			'excludeCategories' => $ids( $raw['excludeCategories'] ?? array() ),
			'tags'              => $ids( $raw['tags'] ?? array() ),
			'exclude'           => $ids( $raw['exclude'] ?? array() ),
			'position'          => in_array( $raw['position'] ?? 'first-h2', self::POSITIONS, true ) ? (string) ( $raw['position'] ?? 'first-h2' ) : 'first-h2',
			'nth'               => max( 1, min( 20, (int) ( $raw['nth'] ?? 2 ) ) ),
			'max'               => max( 1, min( 10, (int) ( $raw['max'] ?? 3 ) ) ),
			'gap'               => max( 0, min( 50, (int) ( $raw['gap'] ?? 5 ) ) ),
			'skipManual'        => ! isset( $raw['skipManual'] ) || ! empty( $raw['skipManual'] ),
			'preview'           => ! empty( $raw['preview'] ),
		);
	}

	/**
	 * Whether this request and post qualify for automatic ads.
	 *
	 * @param array<string,mixed> $rules Rules.
	 */
	private static function applies( array $rules ): bool {
		if ( ! $rules['enabled'] || ! $rules['ads'] || is_admin() || is_feed() || wp_is_serving_rest_request() || wp_doing_ajax() ) {
			return false;
		}
		if ( ! is_singular() || ! in_the_loop() || ! is_main_query() || doing_filter( 'get_the_excerpt' ) || doing_filter( 'wp_trim_excerpt' ) ) {
			return false;
		}
		if ( is_preview() && ! $rules['preview'] ) {
			return false;
		}
		$post = get_post();
		if ( ! $post || ! in_array( $post->post_type, $rules['postTypes'], true ) || in_array( (int) $post->ID, $rules['exclude'], true ) ) {
			return false;
		}
		if ( post_password_required( $post ) ) {
			return false;
		}
		$cats = wp_get_post_categories( $post->ID );
		if ( $rules['categories'] && ! array_intersect( $rules['categories'], $cats ) ) {
			return false;
		}
		if ( $rules['excludeCategories'] && array_intersect( $rules['excludeCategories'], $cats ) ) {
			return false;
		}
		if ( $rules['tags'] && ! array_intersect( $rules['tags'], wp_get_post_tags( $post->ID, array( 'fields' => 'ids' ) ) ) ) {
			return false;
		}
		return true;
	}

	/**
	 * Insert ad slots into the top-level blocks.
	 *
	 * @param string $content Content (before do_blocks).
	 */
	public static function filter( string $content ): string {
		$rules = self::rules();
		if ( ! self::applies( $rules ) || ! has_blocks( $content ) ) {
			return $content;
		}
		if ( $rules['skipManual'] && false !== strpos( $content, '<!-- wp:neco/ad-slot' ) ) {
			return $content;
		}
		$enabled = array_values(
			array_filter(
				$rules['ads'],
				static function ( int $id ): bool {
					$ad = Ads::get( $id );
					return $ad && $ad['enabled'];
				}
			)
		);
		if ( ! $enabled ) {
			return $content;
		}
		$blocks = parse_blocks( $content );
		$spots  = self::spots( $blocks, $rules );
		if ( ! $spots ) {
			return $content;
		}
		$out   = array();
		$count = 0;
		foreach ( $blocks as $index => $block ) {
			if ( isset( $spots[ $index ] ) ) {
				$out[] = self::slot( $enabled[ $count % count( $enabled ) ] );
				++$count;
			}
			$out[] = $block;
		}
		if ( isset( $spots[ count( $blocks ) ] ) ) {
			$out[] = self::slot( $enabled[ $count % count( $enabled ) ] );
		}
		return serialize_blocks( $out );
	}

	/**
	 * Positions (index of the block the ad goes before) following the rules.
	 *
	 * @param array<int,array<string,mixed>> $blocks Top-level blocks.
	 * @param array<string,mixed>            $rules  Rules.
	 * @return array<int,true>
	 */
	public static function spots( array $blocks, array $rules ): array {
		$candidates = array();
		$h2         = 0;
		foreach ( $blocks as $index => $block ) {
			$name  = (string) ( $block['blockName'] ?? '' );
			$is_h2 = in_array( $name, array( 'core/heading', 'neco/heading' ), true ) && 2 === (int) ( $block['attrs']['level'] ?? 2 );
			if ( $is_h2 ) {
				++$h2;
			}
			switch ( $rules['position'] ) {
				case 'first-paragraph':
					if ( 'core/paragraph' === $name ) {
						$candidates[] = $index + 1;
					}
					break;
				case 'first-h2':
				case 'each-h2':
					if ( $is_h2 ) {
						$candidates[] = $index;
					}
					break;
				case 'nth-h2':
					if ( $is_h2 && $h2 === $rules['nth'] ) {
						$candidates[] = $index;
					}
					break;
				case 'before-toc':
					// Before the 目次 block, or else before the first heading (where the
					// automatic 目次 goes).
					if ( 'neco/toc' === $name ) {
						array_unshift( $candidates, $index );
					} elseif ( in_array( $name, array( 'core/heading', 'neco/heading' ), true ) ) {
						$candidates[] = $index;
					}
					break;
			}
		}
		if ( 'end' === $rules['position'] ) {
			$candidates = array( count( $blocks ) );
		}
		if ( in_array( $rules['position'], array( 'first-paragraph', 'first-h2', 'before-toc' ), true ) ) {
			$candidates = array_slice( $candidates, 0, 1 );
		}
		// Keep at least `gap` paragraphs between ads, and at most `max` ads.
		$spots = array();
		$last  = null;
		foreach ( $candidates as $position ) {
			if ( count( $spots ) >= $rules['max'] ) {
				break;
			}
			if ( null !== $last ) {
				$paragraphs = 0;
				for ( $i = $last; $i < $position; $i++ ) {
					if ( 'core/paragraph' === ( $blocks[ $i ]['blockName'] ?? '' ) ) {
						++$paragraphs;
					}
				}
				if ( $paragraphs < $rules['gap'] ) {
					continue;
				}
			}
			$spots[ $position ] = true;
			$last               = $position;
		}
		return $spots;
	}

	/**
	 * A virtual ad-slot block.
	 *
	 * @param int $ad Ad id.
	 * @return array<string,mixed>
	 */
	private static function slot( int $ad ): array {
		return array(
			'blockName'    => 'neco/ad-slot',
			'attrs'        => array(
				'adId' => $ad,
				'auto' => true,
			),
			'innerBlocks'  => array(),
			'innerHTML'    => '',
			'innerContent' => array(),
		);
	}
}
