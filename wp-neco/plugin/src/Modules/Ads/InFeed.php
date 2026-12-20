<?php
/**
 * 一覧の中の広告: on the blog home, category / tag / date archives and search results, an ad is
 * placed after every n posts of the page's post list (the Query Loop that shows the page's posts).
 * The PC ad and the smartphone ad can differ; each is shown only on its own screen width.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Ads;

defined( 'ABSPATH' ) || exit;

/**
 * Ads between the posts of list pages.
 */
final class InFeed {

	public const OPTION = 'neco_ads_infeed';
	public const VIEWS  = array( 'home', 'archive', 'search' );

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_filter( 'render_block_core/post-template', array( self::class, 'filter' ), 10, 3 );
		add_action( 'wp_enqueue_scripts', array( self::class, 'style' ) );
	}

	/**
	 * Settings with defaults.
	 *
	 * @return array{enabled:bool,adPc:int,adMobile:int,every:int,max:int,views:string[],fullRow:bool}
	 */
	public static function settings(): array {
		$raw = get_option( self::OPTION, array() );
		return self::clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Clean settings.
	 *
	 * @param array<string,mixed> $raw Raw.
	 * @return array{enabled:bool,adPc:int,adMobile:int,every:int,max:int,views:string[],fullRow:bool}
	 */
	public static function clean( array $raw ): array {
		return array(
			'enabled'  => ! empty( $raw['enabled'] ),
			'adPc'     => max( 0, (int) ( $raw['adPc'] ?? 0 ) ),
			'adMobile' => max( 0, (int) ( $raw['adMobile'] ?? 0 ) ),
			'every'    => max( 1, min( 20, (int) ( $raw['every'] ?? 4 ) ) ),
			'max'      => max( 1, min( 10, (int) ( $raw['max'] ?? 2 ) ) ),
			'views'    => isset( $raw['views'] ) ? array_values( array_intersect( self::VIEWS, array_map( 'strval', (array) $raw['views'] ) ) ) : self::VIEWS,
			'fullRow'  => array_key_exists( 'fullRow', $raw ) ? (bool) $raw['fullRow'] : true,
		);
	}

	/**
	 * Whether the current page is a list view the ads are on for.
	 *
	 * @param string[] $views Views.
	 */
	public static function view_applies( array $views ): bool {
		if ( is_admin() || is_feed() || is_embed() || is_singular() || is_404() ) {
			return false;
		}
		if ( is_search() ) {
			return in_array( 'search', $views, true );
		}
		if ( is_home() ) {
			return in_array( 'home', $views, true );
		}
		if ( is_archive() ) {
			return in_array( 'archive', $views, true );
		}
		return false;
	}

	/**
	 * The ad markup for one spot. The PC ad shows on wide screens (782px and up) and the
	 * smartphone ad on narrow ones; the same ad chosen for both shows on every width.
	 *
	 * @param array{adPc:int,adMobile:int,fullRow:bool} $s Settings.
	 */
	public static function item( array $s ): string {
		$classes = array( 'neco-infeed' );
		if ( $s['adPc'] && $s['adPc'] === $s['adMobile'] ) {
			$inner     = Ads::markup( $s['adPc'], true );
			$classes[] = 'has-pc has-mobile';
		} else {
			$pc     = $s['adPc'] ? Ads::markup( $s['adPc'], true ) : '';
			$mobile = $s['adMobile'] ? Ads::markup( $s['adMobile'], true ) : '';
			$inner  = '';
			if ( '' !== $pc ) {
				$inner    .= '<div class="neco-infeed__pc">' . $pc . '</div>';
				$classes[] = 'has-pc';
			}
			if ( '' !== $mobile ) {
				$inner    .= '<div class="neco-infeed__mobile">' . $mobile . '</div>';
				$classes[] = 'has-mobile';
			}
		}
		if ( '' === $inner ) {
			return '';
		}
		if ( $s['fullRow'] ) {
			$classes[] = 'is-full-row';
		}
		return '<li class="' . esc_attr( implode( ' ', $classes ) ) . '">' . $inner . '</li>';
	}

	/**
	 * Insert the ads into the post list of the page's main query.
	 *
	 * @param string         $html     Block output.
	 * @param array          $block    Parsed block.
	 * @param \WP_Block|null $instance Block instance.
	 */
	public static function filter( $html, $block = array(), $instance = null ): string {
		$html = (string) $html;
		$s    = self::settings();
		if ( ! $s['enabled'] || ( ! $s['adPc'] && ! $s['adMobile'] ) || ! self::view_applies( $s['views'] ) ) {
			return $html;
		}
		$context = $instance instanceof \WP_Block ? $instance->context : array();
		if ( empty( $context['query']['inherit'] ) ) {
			return $html;
		}
		return self::insert( $html, $s );
	}

	/**
	 * Put an ad item after every n posts (between posts only, up to the maximum).
	 *
	 * @param string              $html List markup.
	 * @param array<string,mixed> $s    Settings.
	 */
	public static function insert( string $html, array $s ): string {
		$parts = preg_split( '/(?=<li\s+class="wp-block-post[\s"])/', $html );
		if ( ! is_array( $parts ) || count( $parts ) < 3 ) {
			return $html;
		}
		$item = null;
		$out  = $parts[0];
		$done = 0;
		$last = count( $parts ) - 1;
		for ( $i = 1; $i <= $last; $i++ ) {
			$out .= $parts[ $i ];
			if ( $i < $last && 0 === $i % $s['every'] && $done < $s['max'] ) {
				$item = $item ?? self::item( $s );
				if ( '' === $item ) {
					return $html;
				}
				// The ad goes right after the n-th post's closing </li>, before the next post.
				$out .= $item;
				++$done;
			}
		}
		return $out;
	}

	/**
	 * The ad stylesheet on list pages (device switching, full row).
	 */
	public static function style(): void {
		$s = self::settings();
		if ( ! $s['enabled'] || ! self::view_applies( $s['views'] ) ) {
			return;
		}
		$handle = function_exists( 'generate_block_asset_handle' ) ? generate_block_asset_handle( 'neco/ad-slot', 'style' ) : '';
		if ( '' !== $handle && wp_style_is( $handle, 'registered' ) ) {
			wp_enqueue_style( $handle );
		}
	}
}
