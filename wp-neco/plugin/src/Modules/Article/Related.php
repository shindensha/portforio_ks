<?php
/**
 * 関連記事: posts that share categories and tags with a post, most shared first, then newest.
 * Shown after the content (「自動で入れる」) and by the 投稿カード block (「表示する投稿 → 関連記事」).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

defined( 'ABSPATH' ) || exit;

/**
 * Related posts.
 */
final class Related {

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_filter( 'the_content', array( self::class, 'append' ), 30 );
	}

	/**
	 * Related post ids.
	 *
	 * @param int    $post_id Post.
	 * @param int    $count   How many.
	 * @param string $by      both | category | tag.
	 * @param bool   $fill    Fill up with the latest posts when too few are related.
	 * @return int[]
	 */
	public static function ids( int $post_id, int $count, string $by = 'both', bool $fill = true ): array {
		$post = get_post( $post_id );
		if ( ! $post instanceof \WP_Post || $count < 1 ) {
			return array();
		}
		$cache_key = $post_id . ':' . $count . ':' . $by . ':' . (int) $fill;
		$cached    = wp_cache_get( $cache_key, 'neco_related' );
		if ( is_array( $cached ) ) {
			return $cached;
		}
		$taxonomies = array();
		if ( 'tag' !== $by ) {
			$taxonomies[] = 'category';
		}
		if ( 'category' !== $by ) {
			$taxonomies[] = 'post_tag';
		}
		$taxonomies = array_values( array_filter( $taxonomies, static fn( string $tax ): bool => is_object_in_taxonomy( $post->post_type, $tax ) ) );
		$taxonomies = (array) apply_filters( 'neco_related_taxonomies', $taxonomies, $post );

		$tax_query = array( 'relation' => 'OR' );
		foreach ( $taxonomies as $tax ) {
			$terms = wp_get_post_terms( $post_id, $tax, array( 'fields' => 'ids' ) );
			if ( is_array( $terms ) && $terms ) {
				// Leave out 「未分類」 (the default category) when the post has other categories.
				$default = (int) get_option( 'default_category' );
				if ( 'category' === $tax && count( $terms ) > 1 ) {
					$terms = array_values( array_diff( $terms, array( $default ) ) );
				}
				$tax_query[] = array(
					'taxonomy' => $tax,
					'field'    => 'term_id',
					'terms'    => array_map( 'intval', $terms ),
				);
			}
		}

		$found = array();
		if ( count( $tax_query ) > 1 ) {
			$candidates = get_posts(
				array(
					'post_type'           => $post->post_type,
					'post_status'         => 'publish',
					'posts_per_page'      => min( 100, $count * 8 ),
					'post__not_in'        => array( $post_id ),
					'tax_query'           => $tax_query, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query
					'orderby'             => 'date',
					'order'               => 'DESC',
					'ignore_sticky_posts' => true,
					'no_found_rows'       => true,
					'suppress_filters'    => false,
				)
			);
			$score = array();
			foreach ( $candidates as $index => $candidate ) {
				$shared = 0;
				foreach ( $tax_query as $key => $clause ) {
					if ( 'relation' === $key ) {
						continue;
					}
					// get_the_terms() reads the term cache that get_posts() filled (no query per post).
					$terms   = get_the_terms( $candidate, $clause['taxonomy'] );
					$shared += is_array( $terms ) ? count( array_intersect( array_map( static fn( $term ): int => (int) $term->term_id, $terms ), $clause['terms'] ) ) : 0;
				}
				// More shared terms first; among equals, newer first (the query order).
				$score[ $candidate->ID ] = array( $shared, -$index );
			}
			uasort( $score, static fn( array $a, array $b ): int => $b <=> $a );
			$found = array_slice( array_map( 'intval', array_keys( $score ) ), 0, $count );
		}

		if ( $fill && count( $found ) < $count ) {
			$latest = get_posts(
				array(
					'post_type'           => $post->post_type,
					'post_status'         => 'publish',
					'posts_per_page'      => $count - count( $found ),
					'post__not_in'        => array_merge( array( $post_id ), $found ),
					'orderby'             => 'date',
					'order'               => 'DESC',
					'fields'              => 'ids',
					'ignore_sticky_posts' => true,
					'no_found_rows'       => true,
				)
			);
			$found = array_merge( $found, array_map( 'intval', $latest ) );
		}
		$found = array_values( array_map( 'intval', (array) apply_filters( 'neco_related_ids', $found, $post_id, $count ) ) );
		wp_cache_set( $cache_key, $found, 'neco_related', HOUR_IN_SECONDS );
		return $found;
	}

	/**
	 * Markup of the related posts section (empty when nothing to show).
	 *
	 * @param int                 $post_id Post.
	 * @param array<string,mixed> $s       Related settings.
	 */
	public static function section( int $post_id, array $s ): string {
		if ( ! \WP_Block_Type_Registry::get_instance()->is_registered( 'neco/post-cards' ) ) {
			return '';
		}
		if ( ! self::ids( $post_id, (int) $s['count'], (string) $s['by'], (bool) $s['fill'] ) ) {
			return '';
		}
		$cards = render_block(
			array(
				'blockName'    => 'neco/post-cards',
				'attrs'        => array(
					'source'        => 'related',
					'relatedBy'     => $s['by'],
					'relatedFill'   => $s['fill'],
					'count'         => $s['count'],
					'columns'       => $s['columns'],
					'columnsMobile' => $s['columnsMobile'],
					'showDate'      => $s['showDate'],
					'showCategory'  => false,
					'showExcerpt'   => $s['showExcerpt'],
					'excerptLength' => 50,
					'headingLevel'  => 3,
					'emptyText'     => '',
				),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			)
		);
		if ( '' === trim( $cards ) || str_contains( $cards, 'neco-post-cards__empty' ) ) {
			return '';
		}
		$title = '' !== $s['title'] ? '<h2 class="neco-related__title">' . esc_html( $s['title'] ) . '</h2>' : '';
		return '<section class="neco-related" aria-label="' . esc_attr( '' !== $s['title'] ? $s['title'] : __( '関連記事', 'wp-neco' ) ) . '">' . $title . $cards . '</section>';
	}

	/**
	 * Add the section after the content of a single post.
	 *
	 * @param string $content Content.
	 */
	public static function append( $content ): string {
		$content = (string) $content;
		$s       = Settings::get()['related'];
		if ( ! $s['auto'] || ! Settings::main_content( $s['postTypes'] ) ) {
			return $content;
		}
		$id = (int) get_the_ID();
		if ( Settings::page_off( $id, 'noRelated' ) ) {
			return $content;
		}
		static $busy = false;
		if ( $busy ) {
			return $content;
		}
		$busy    = true;
		$section = self::section( $id, $s );
		$busy    = false;
		return $content . $section;
	}
}
