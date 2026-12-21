<?php
/**
 * Structured data (JSON-LD): the site (WebSite), who runs it (Organization or Person, with the
 * logo), the page (BlogPosting / Article / WebPage) and breadcrumbs. The breadcrumbs are written
 * only when the page has no WP-NECO パンくず block that already writes them.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Seo;

defined( 'ABSPATH' ) || exit;

/**
 * JSON-LD.
 */
final class Schema {

	/** Set when the breadcrumbs block wrote its own BreadcrumbList on this page. */
	private static bool $breadcrumbs_written = false;

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_action( 'neco_breadcrumbs_structured_data', array( self::class, 'mark_breadcrumbs' ) );
		if ( '' !== Settings::other_plugin() ) {
			return;
		}
		add_action( 'wp_head', array( self::class, 'print_graph' ), 4 );
		add_action( 'wp_footer', array( self::class, 'print_breadcrumbs' ), 20 );
	}

	/**
	 * The breadcrumbs block wrote its structured data.
	 */
	public static function mark_breadcrumbs(): void {
		self::$breadcrumbs_written = true;
	}

	/**
	 * Print a JSON-LD script.
	 *
	 * @param array<string,mixed> $data Data.
	 */
	private static function script( array $data ): void {
		echo '<script type="application/ld+json">' . wp_json_encode( $data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG ) . "</script>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON with tags hex-escaped.
	}

	/**
	 * Print the site / page graph.
	 */
	public static function print_graph(): void {
		if ( ! Settings::get()['schema'] || is_feed() || is_embed() || is_404() ) {
			return;
		}
		self::script( self::graph() );
	}

	/**
	 * Print the breadcrumbs when the block did not.
	 */
	public static function print_breadcrumbs(): void {
		$settings = Settings::get();
		if ( ! $settings['schema'] || ! $settings['breadcrumbs'] || self::$breadcrumbs_written || is_feed() || is_embed() ) {
			return;
		}
		$items = self::breadcrumb_items();
		if ( count( $items ) < 2 ) {
			return;
		}
		$list = array();
		foreach ( $items as $index => $item ) {
			$entry = array(
				'@type'    => 'ListItem',
				'position' => $index + 1,
				'name'     => $item[0],
			);
			if ( '' !== $item[1] ) {
				$entry['item'] = $item[1];
			}
			$list[] = $entry;
		}
		self::script(
			array(
				'@context'        => 'https://schema.org',
				'@type'           => 'BreadcrumbList',
				'itemListElement' => $list,
			)
		);
	}

	/**
	 * The graph for the current view.
	 *
	 * @return array<string,mixed>
	 */
	public static function graph(): array {
		$settings = Settings::get();
		$home     = home_url( '/' );
		$name     = wp_strip_all_tags( get_bloginfo( 'name' ) );
		$owner_id = $home . '#' . ( 'Person' === $settings['orgType'] ? 'person' : 'organization' );
		$owner    = array(
			'@type' => $settings['orgType'],
			'@id'   => $owner_id,
			'name'  => '' !== $settings['orgName'] ? $settings['orgName'] : $name,
			'url'   => $home,
		);
		$logo_id  = $settings['logo'] ? $settings['logo'] : (int) get_theme_mod( 'custom_logo' );
		$logo     = $logo_id ? wp_get_attachment_image_src( $logo_id, 'full' ) : false;
		if ( $logo && ! empty( $logo[0] ) ) {
			$image = array(
				'@type' => 'ImageObject',
				'url'   => (string) $logo[0],
			);
			if ( ! empty( $logo[1] ) && ! empty( $logo[2] ) ) {
				$image['width']  = (int) $logo[1];
				$image['height'] = (int) $logo[2];
			}
			$owner[ 'Person' === $settings['orgType'] ? 'image' : 'logo' ] = $image;
		}
		$language = str_replace( '_', '-', get_locale() );
		$graph    = array(
			array(
				'@type'      => 'WebSite',
				'@id'        => $home . '#website',
				'url'        => $home,
				'name'       => $name,
				'inLanguage' => $language,
				'publisher'  => array( '@id' => $owner_id ),
			),
			$owner,
		);
		$post = is_singular() ? get_queried_object() : null;
		if ( $post instanceof \WP_Post && ! post_password_required( $post ) ) {
			$graph[] = self::page_node( $post, $owner_id, $language );
		}
		return array(
			'@context' => 'https://schema.org',
			'@graph'   => $graph,
		);
	}

	/**
	 * The page node: BlogPosting for posts, Article for other post types, WebPage for pages.
	 *
	 * @param \WP_Post $post     Post.
	 * @param string   $owner_id Publisher node id.
	 * @param string   $language Language.
	 * @return array<string,mixed>
	 */
	private static function page_node( \WP_Post $post, string $owner_id, string $language ): array {
		$url   = (string) wp_get_canonical_url( $post );
		$type  = 'page' === $post->post_type || is_front_page() ? 'WebPage' : ( 'post' === $post->post_type ? 'BlogPosting' : 'Article' );
		$own   = Settings::page( (int) $post->ID );
		$title = '' !== $own['title'] ? $own['title'] : wp_strip_all_tags( get_the_title( $post ) );
		$node  = array(
			'@type'         => $type,
			'@id'           => $url . '#' . ( 'WebPage' === $type ? 'webpage' : 'article' ),
			'url'           => $url,
			'inLanguage'    => $language,
			'datePublished' => (string) get_post_time( 'c', true, $post ),
			'dateModified'  => (string) get_post_modified_time( 'c', true, $post ),
			'isPartOf'      => array( '@id' => home_url( '/' ) . '#website' ),
		);
		$node[ 'WebPage' === $type ? 'name' : 'headline' ] = $title;
		$description = Head::description();
		if ( '' !== $description ) {
			$node['description'] = $description;
		}
		$image = Head::image( $post );
		if ( $image ) {
			$node['image'] = $image['url'];
		}
		if ( 'WebPage' !== $type ) {
			$node['mainEntityOfPage'] = $url;
			$node['publisher']        = array( '@id' => $owner_id );
			$author                   = (int) $post->post_author;
			if ( $author ) {
				$node['author'] = array(
					'@type' => 'Person',
					'name'  => wp_strip_all_tags( (string) get_the_author_meta( 'display_name', $author ) ),
					'url'   => (string) get_author_posts_url( $author ),
				);
			}
		}
		return $node;
	}

	/**
	 * Breadcrumb trail as [name, url] (same order as the WP-NECO パンくず block). Empty for the
	 * front page, search and 404.
	 *
	 * @return array<int,array{0:string,1:string}>
	 */
	public static function breadcrumb_items(): array {
		if ( is_front_page() || is_search() || is_404() ) {
			return array();
		}
		$items = array( array( __( 'ホーム', 'wp-neco' ), home_url( '/' ) ) );
		$chain = static function ( \WP_Term $term ) use ( &$items ): void {
			foreach ( array_reverse( get_ancestors( $term->term_id, $term->taxonomy, 'taxonomy' ) ) as $id ) {
				$ancestor = get_term( $id, $term->taxonomy );
				if ( $ancestor instanceof \WP_Term ) {
					$link    = get_term_link( $ancestor );
					$items[] = array( $ancestor->name, is_string( $link ) ? $link : '' );
				}
			}
		};
		if ( is_singular() ) {
			$post = get_queried_object();
			if ( ! $post instanceof \WP_Post ) {
				return array();
			}
			if ( is_post_type_hierarchical( $post->post_type ) ) {
				foreach ( array_reverse( get_post_ancestors( $post ) ) as $id ) {
					$items[] = array( wp_strip_all_tags( get_the_title( $id ) ), (string) get_permalink( $id ) );
				}
			} elseif ( 'post' === $post->post_type ) {
				$categories = get_the_category( $post->ID );
				if ( $categories ) {
					$chain( $categories[0] );
					$link    = get_term_link( $categories[0] );
					$items[] = array( $categories[0]->name, is_string( $link ) ? $link : '' );
				}
			} else {
				$type = get_post_type_object( $post->post_type );
				if ( $type && $type->has_archive ) {
					$items[] = array( (string) $type->labels->name, (string) get_post_type_archive_link( $post->post_type ) );
				}
			}
			$items[] = array( wp_strip_all_tags( get_the_title( $post ) ), (string) get_permalink( $post ) );
		} elseif ( is_category() || is_tag() || is_tax() ) {
			$term = get_queried_object();
			if ( $term instanceof \WP_Term ) {
				$chain( $term );
				$items[] = array( $term->name, '' );
			}
		} elseif ( is_home() ) {
			$items[] = array( wp_strip_all_tags( single_post_title( '', false ) ), '' );
		} elseif ( is_post_type_archive() ) {
			$items[] = array( wp_strip_all_tags( post_type_archive_title( '', false ) ), '' );
		} else {
			return array();
		}
		return array_values(
			array_filter(
				$items,
				static fn( array $item ): bool => '' !== trim( $item[0] )
			)
		);
	}
}
