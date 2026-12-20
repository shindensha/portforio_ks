<?php
/**
 * Search and SNS tags in <head>: description, OGP, Twitter card, canonical for lists (WordPress
 * already writes it for single pages), noindex (through `wp_robots`, so there is one robots tag),
 * the page's own search title, and the sitemap kept in step with noindex.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Seo;

use WPNeco\Core\Settings\Store;

defined( 'ABSPATH' ) || exit;

/**
 * Head tags.
 */
final class Head {

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_filter( 'wp_robots', array( self::class, 'robots' ), 20 );
		add_filter( 'wp_sitemaps_posts_query_args', array( self::class, 'sitemap_posts' ) );
		add_filter( 'wp_sitemaps_add_provider', array( self::class, 'sitemap_provider' ), 10, 2 );
		add_filter( 'wp_sitemaps_taxonomies', array( self::class, 'sitemap_taxonomies' ) );
		if ( '' !== Settings::other_plugin() ) {
			return;
		}
		add_filter( 'pre_get_document_title', array( self::class, 'title' ), 20 );
		add_action( 'wp_head', array( self::class, 'print' ), 3 );
	}

	/**
	 * The page's own search title (used as is).
	 *
	 * @param string $title Title from other filters.
	 */
	public static function title( $title ) {
		if ( is_singular() ) {
			$own = Settings::page( (int) get_queried_object_id() )['title'];
			if ( '' !== $own ) {
				return $own;
			}
		}
		return $title;
	}

	/**
	 * Robots: the page's noindex and the archive kinds chosen in the settings.
	 *
	 * @param array<string,mixed> $robots Directives.
	 * @return array<string,mixed>
	 */
	public static function robots( array $robots ): array {
		if ( self::is_noindex() ) {
			$robots['noindex'] = true;
			$robots['follow']  = true;
			unset( $robots['index'] );
		}
		return $robots;
	}

	/**
	 * Whether this view is kept out of search results by WP-NECO.
	 */
	public static function is_noindex(): bool {
		if ( is_singular() && ! is_attachment() ) {
			return Settings::page( (int) get_queried_object_id() )['noindex'];
		}
		if ( is_home() && ! is_front_page() && get_option( 'page_for_posts' ) && Settings::page( (int) get_option( 'page_for_posts' ) )['noindex'] ) {
			return true;
		}
		$kinds = Settings::get()['noindex'];
		return ( in_array( 'date', $kinds, true ) && is_date() )
			|| ( in_array( 'author', $kinds, true ) && is_author() )
			|| ( in_array( 'tag', $kinds, true ) && is_tag() )
			|| ( in_array( 'attachment', $kinds, true ) && is_attachment() )
			|| ( in_array( 'paged', $kinds, true ) && is_paged() && ! is_singular() );
	}

	/**
	 * Leave noindex pages out of the WordPress sitemap.
	 *
	 * @param array<string,mixed> $args Query args.
	 * @return array<string,mixed>
	 */
	public static function sitemap_posts( array $args ): array {
		$ids = self::noindex_ids();
		if ( $ids ) {
			$args['post__not_in'] = array_merge( isset( $args['post__not_in'] ) ? (array) $args['post__not_in'] : array(), $ids ); // phpcs:ignore WordPressVIPMinimum.Performance.WPQueryParams.PostNotIn_post__not_in -- sitemap pages are cached and bounded.
		}
		return $args;
	}

	/**
	 * Ids of the pages set to noindex (the flag inside the stored page settings).
	 *
	 * @return int[]
	 */
	public static function noindex_ids(): array {
		global $wpdb;
		$like = '%' . $wpdb->esc_like( 's:7:"noindex";b:1;' ) . '%';
		$ids  = $wpdb->get_col( $wpdb->prepare( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = %s AND meta_value LIKE %s", Store::PAGE_META, $like ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- sitemap requests only; the value is inside a serialized object.
		return array_values( array_unique( array_map( 'intval', (array) $ids ) ) );
	}

	/**
	 * Author archives kept out of search are also left out of the sitemap.
	 *
	 * @param mixed  $provider Provider.
	 * @param string $name     Provider name.
	 * @return mixed
	 */
	public static function sitemap_provider( $provider, $name ) {
		return 'users' === $name && in_array( 'author', Settings::get()['noindex'], true ) ? false : $provider;
	}

	/**
	 * Tag archives kept out of search are also left out of the sitemap.
	 *
	 * @param array<string,mixed> $taxonomies Taxonomies.
	 * @return array<string,mixed>
	 */
	public static function sitemap_taxonomies( array $taxonomies ): array {
		if ( in_array( 'tag', Settings::get()['noindex'], true ) ) {
			unset( $taxonomies['post_tag'] );
		}
		return $taxonomies;
	}

	/**
	 * Print the tags.
	 */
	public static function print(): void {
		if ( is_feed() || is_embed() || is_404() ) {
			return;
		}
		$tags = self::tags();
		if ( ! $tags ) {
			return;
		}
		echo "\n<!-- WP-NECO SEO -->\n";
		foreach ( $tags as $tag ) {
			if ( 'link' === $tag[0] ) {
				printf( '<link rel="%1$s" href="%2$s">' . "\n", esc_attr( $tag[1] ), esc_url( $tag[2] ) );
			} else {
				printf( '<meta %1$s="%2$s" content="%3$s">' . "\n", esc_attr( $tag[0] ), esc_attr( $tag[1] ), esc_attr( $tag[2] ) );
			}
		}
	}

	/**
	 * Tags for the current view as [attribute, name, value] (attribute "link" for <link>).
	 *
	 * @return array<int,array{0:string,1:string,2:string}>
	 */
	public static function tags(): array {
		$settings    = Settings::get();
		$tags        = array();
		$description = self::description();
		if ( $settings['meta'] && '' !== $description ) {
			$tags[] = array( 'name', 'description', $description );
		}
		$canonical = self::is_noindex() ? '' : self::list_canonical();
		if ( '' !== $canonical ) {
			$tags[] = array( 'link', 'canonical', $canonical );
		}
		if ( ! $settings['ogp'] ) {
			return $tags;
		}
		$post  = is_singular() ? get_queried_object() : null;
		$post  = $post instanceof \WP_Post ? $post : null;
		$title = self::og_title( $post );
		$url   = $post ? (string) wp_get_canonical_url( $post ) : ( '' !== $canonical ? $canonical : ( is_front_page() ? home_url( '/' ) : '' ) );
		$type  = $post && ! is_front_page() && 'page' !== $post->post_type ? 'article' : 'website';
		$tags[] = array( 'property', 'og:type', $type );
		$tags[] = array( 'property', 'og:title', $title );
		if ( '' !== $description ) {
			$tags[] = array( 'property', 'og:description', $description );
		}
		if ( '' !== $url ) {
			$tags[] = array( 'property', 'og:url', $url );
		}
		$tags[] = array( 'property', 'og:site_name', wp_strip_all_tags( get_bloginfo( 'name' ) ) );
		$tags[] = array( 'property', 'og:locale', str_replace( '-', '_', get_locale() ) );
		$image  = self::image( $post );
		if ( $image ) {
			$tags[] = array( 'property', 'og:image', $image['url'] );
			if ( $image['width'] && $image['height'] ) {
				$tags[] = array( 'property', 'og:image:width', (string) $image['width'] );
				$tags[] = array( 'property', 'og:image:height', (string) $image['height'] );
			}
			if ( '' !== $image['alt'] ) {
				$tags[] = array( 'property', 'og:image:alt', $image['alt'] );
			}
		}
		if ( 'article' === $type && $post ) {
			$tags[] = array( 'property', 'article:published_time', (string) get_post_time( 'c', true, $post ) );
			$tags[] = array( 'property', 'article:modified_time', (string) get_post_modified_time( 'c', true, $post ) );
		}
		$tags[] = array( 'name', 'twitter:card', $image ? $settings['twitterCard'] : 'summary' );
		if ( '' !== $settings['twitterSite'] ) {
			$tags[] = array( 'name', 'twitter:site', '@' . $settings['twitterSite'] );
		}
		return $tags;
	}

	/**
	 * Title shared on SNS: the page's own search title, else the page title, else the document title.
	 *
	 * @param \WP_Post|null $post Post.
	 */
	private static function og_title( ?\WP_Post $post ): string {
		if ( $post && ! is_front_page() ) {
			$own = Settings::page( (int) $post->ID )['title'];
			return '' !== $own ? $own : wp_strip_all_tags( get_the_title( $post ) );
		}
		if ( is_front_page() ) {
			return wp_strip_all_tags( get_bloginfo( 'name' ) );
		}
		return wp_strip_all_tags( wp_get_document_title() );
	}

	/**
	 * Description of the current view ('' when there is nothing to say).
	 */
	public static function description(): string {
		$settings = Settings::get();
		$text     = '';
		if ( is_singular() ) {
			$post = get_queried_object();
			if ( $post instanceof \WP_Post ) {
				$text = Settings::page( (int) $post->ID )['description'];
				if ( '' === $text && is_front_page() ) {
					$text = $settings['homeDescription'];
				}
				if ( '' === $text && ! post_password_required( $post ) ) {
					$text = self::summary( '' !== $post->post_excerpt ? $post->post_excerpt : $post->post_content );
				}
			}
		} elseif ( is_front_page() ) {
			$text = $settings['homeDescription'];
		} elseif ( is_home() ) {
			$page = (int) get_option( 'page_for_posts' );
			$text = $page ? Settings::page( $page )['description'] : '';
		} elseif ( is_category() || is_tag() || is_tax() ) {
			$text = self::summary( (string) term_description() );
		} elseif ( is_author() ) {
			$text = self::summary( (string) get_the_author_meta( 'description', (int) get_query_var( 'author' ) ) );
		} elseif ( is_post_type_archive() ) {
			$type = get_post_type_object( (string) get_query_var( 'post_type' ) );
			$text = $type ? self::summary( (string) $type->description ) : '';
		}
		if ( '' === $text && ( is_front_page() || is_home() ) ) {
			$text = wp_strip_all_tags( get_bloginfo( 'description' ) );
		}
		return trim( $text );
	}

	/**
	 * Plain text of the first ~120 characters (blocks, shortcodes and tags removed).
	 *
	 * @param string $content Content.
	 */
	public static function summary( string $content ): string {
		if ( function_exists( 'excerpt_remove_blocks' ) ) {
			$content = excerpt_remove_blocks( $content );
		}
		$content = wp_strip_all_tags( strip_shortcodes( $content ) );
		$content = trim( (string) preg_replace( '/\s+/u', ' ', html_entity_decode( $content, ENT_QUOTES, 'UTF-8' ) ) );
		$limit   = (int) apply_filters( 'neco_seo_description_length', 120 );
		return mb_strlen( $content ) > $limit ? rtrim( mb_substr( $content, 0, $limit ) ) . '…' : $content;
	}

	/**
	 * Canonical URL of a list view (single pages get theirs from WordPress).
	 */
	public static function list_canonical(): string {
		if ( is_singular() || is_search() || is_404() || is_date() ) {
			return '';
		}
		$paged = max( 1, (int) get_query_var( 'paged' ) );
		$url   = '';
		if ( is_front_page() ) {
			$url = home_url( '/' );
		} elseif ( is_home() ) {
			$page = (int) get_option( 'page_for_posts' );
			$url  = $page ? (string) get_permalink( $page ) : home_url( '/' );
		} elseif ( is_category() || is_tag() || is_tax() ) {
			$term = get_queried_object();
			$link = $term instanceof \WP_Term ? get_term_link( $term ) : '';
			$url  = is_string( $link ) ? $link : '';
		} elseif ( is_post_type_archive() ) {
			$link = get_post_type_archive_link( (string) get_query_var( 'post_type' ) );
			$url  = is_string( $link ) ? $link : '';
		} elseif ( is_author() ) {
			$url = (string) get_author_posts_url( (int) get_query_var( 'author' ) );
		}
		if ( '' !== $url && $paged > 1 ) {
			$url = (string) get_pagenum_link( $paged, false );
		}
		return $url;
	}

	/**
	 * SNS image: the page's own image, its featured image, then the site default, then the logo.
	 *
	 * @param \WP_Post|null $post Post.
	 * @return array{url:string,width:int,height:int,alt:string}|null
	 */
	public static function image( ?\WP_Post $post ): ?array {
		$ids = array();
		if ( $post ) {
			$ids[] = Settings::page( (int) $post->ID )['ogImage'];
			$ids[] = (int) get_post_thumbnail_id( $post );
		}
		$ids[] = Settings::get()['ogImage'];
		$ids[] = (int) get_theme_mod( 'custom_logo' );
		foreach ( $ids as $id ) {
			if ( ! $id ) {
				continue;
			}
			$src = wp_get_attachment_image_src( $id, 'full' );
			if ( $src && ! empty( $src[0] ) ) {
				return array(
					'url'    => (string) $src[0],
					'width'  => (int) ( $src[1] ?? 0 ),
					'height' => (int) ( $src[2] ?? 0 ),
					'alt'    => trim( wp_strip_all_tags( (string) get_post_meta( $id, '_wp_attachment_image_alt', true ) ) ),
				);
			}
		}
		return null;
	}
}
