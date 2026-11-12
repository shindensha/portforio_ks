<?php
/**
 * Internal links in a translation point to the translation of the linked page (design §7.5.6
 * step 4, I18N-03). Links to pages without a translation yet are kept and remembered; they are
 * rewritten when that translation is created.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

use WPNeco\Core\I18n\Languages;

defined( 'ABSPATH' ) || exit;

/**
 * Rewrites internal links of translated content.
 */
final class LinkResolver {

	public const PENDING_META = '_neco_tr_pending_links';
	public const BASE_META    = '_neco_tr_link_base';

	/**
	 * Content with internal links resolved for a language; the unresolved target post ids.
	 *
	 * Handles `href` in the HTML (absolute, protocol-relative, root-relative and relative URLs)
	 * and URL attributes of blocks (keys such as `url`, `href`, `link`, `buttonUrl`, including
	 * inside arrays). Relative URLs are read against `$base` (the source page's permalink).
	 * A root-relative or relative link stays root-relative after rewriting.
	 *
	 * @param string $content Content.
	 * @param string $lang    Target language slug.
	 * @param string $base    URL that relative links are relative to ("" = the site's home).
	 * @return array{0:string,1:int[]}
	 */
	public static function resolve( string $content, string $lang, string $base = '' ): array {
		$base    = '' !== $base ? $base : trailingslashit( home_url() );
		$pending = array();
		$rewrite = static function ( string $url ) use ( $lang, $base, &$pending ): ?string {
			return self::rewrite_url( $url, $lang, $base, $pending );
		};

		// Block attributes.
		if ( false !== strpos( $content, '<!-- wp:' ) ) {
			$blocks  = parse_blocks( $content );
			$changed = false;
			$blocks  = self::walk_blocks( $blocks, $rewrite, $changed );
			if ( $changed ) {
				$content = serialize_blocks( $blocks );
			}
		}

		// Parse real attributes, including whitespace and unquoted values; skip block comments.
		$html = new \WP_HTML_Tag_Processor( $content );
		while ( $html->next_tag() ) {
			$url    = $html->get_attribute( 'href' );
			$target = is_string( $url ) ? $rewrite( $url ) : null;
			if ( null !== $target ) {
				$html->set_attribute( 'href', $target );
			}
		}
		return array( $html->get_updated_html(), array_values( array_unique( $pending ) ) );
	}

	/**
	 * Rewrite URL attributes of blocks and their inner blocks.
	 *
	 * @param array<int,array<string,mixed>> $blocks  Parsed blocks.
	 * @param callable                       $rewrite URL rewriter.
	 * @param bool                           $changed Set when something changed.
	 * @return array<int,array<string,mixed>>
	 */
	private static function walk_blocks( array $blocks, callable $rewrite, bool &$changed ): array {
		foreach ( $blocks as $i => $block ) {
			if ( ! empty( $block['attrs'] ) && is_array( $block['attrs'] ) ) {
				$blocks[ $i ]['attrs'] = self::walk_attrs( $block['attrs'], $rewrite, $changed, false );
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$blocks[ $i ]['innerBlocks'] = self::walk_blocks( $block['innerBlocks'], $rewrite, $changed );
			}
		}
		return $blocks;
	}

	/**
	 * Rewrite string values whose key names a link.
	 *
	 * @param array<mixed> $attrs   Attributes (or a nested array).
	 * @param callable     $rewrite URL rewriter.
	 * @param bool         $changed Set when something changed.
	 * @param bool         $is_link Whether the parent key names a link (for lists of URLs).
	 * @return array<mixed>
	 */
	private static function walk_attrs( array $attrs, callable $rewrite, bool &$changed, bool $is_link ): array {
		foreach ( $attrs as $key => $value ) {
			$link = is_string( $key ) ? self::is_link_key( $key ) : $is_link;
			if ( is_array( $value ) ) {
				$attrs[ $key ] = self::walk_attrs( $value, $rewrite, $changed, $link );
			} elseif ( is_string( $value ) && $link && '' !== $value ) {
				$target = $rewrite( $value );
				if ( null !== $target && $target !== $value ) {
					$attrs[ $key ] = $target;
					$changed       = true;
				}
			}
		}
		return $attrs;
	}

	/**
	 * Whether an attribute key holds a link to a page (not an image or media file).
	 *
	 * @param string $key Attribute key.
	 */
	public static function is_link_key( string $key ): bool {
		if ( preg_match( '/(src|image|img|media|poster|video|audio|icon|thumbnail|background|font)/i', $key ) ) {
			return false;
		}
		return (bool) preg_match( '/(^|[a-z])(url|href|link|permalink)s?$/i', $key ) || in_array( strtolower( $key ), array( 'url', 'href', 'link' ), true );
	}

	/**
	 * The translated URL, or null when the URL is not an internal link to a translatable post
	 * (or no translation exists yet; then the post id is added to `$pending`).
	 *
	 * @param string $url     URL as written.
	 * @param string $lang    Target language.
	 * @param string $base    Base for relative URLs.
	 * @param int[]  $pending Unresolved post ids.
	 */
	private static function rewrite_url( string $url, string $lang, string $base, array &$pending ): ?string {
		$url = trim( $url );
		if ( '' === $url || '#' === $url[0] || preg_match( '#^(mailto|tel|sms|javascript|data):#i', $url ) ) {
			return null;
		}
		$absolute = self::absolute( $url, $base );
		if ( null === $absolute ) {
			return null;
		}
		$host = strtolower( (string) wp_parse_url( $absolute, PHP_URL_HOST ) );
		if ( strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) ) !== $host ) {
			return null;
		}
		$post = url_to_postid( $absolute );
		if ( ! $post ) {
			return null;
		}
		$translations = Languages::translations( $post );
		if ( empty( $translations[ $lang ] ) ) {
			$pending[] = $post;
			return null;
		}
		if ( (int) $translations[ $lang ] === $post ) {
			return null;
		}
		$fragment = (string) wp_parse_url( $absolute, PHP_URL_FRAGMENT );
		$target   = (string) get_permalink( $translations[ $lang ] );
		$query    = array();
		parse_str( (string) wp_parse_url( $absolute, PHP_URL_QUERY ), $query );
		foreach ( array( 'p', 'page_id', 'attachment_id', 'name', 'pagename', 'post_type', 'lang', 'preview', 'preview_id', 'preview_nonce' ) as $key ) {
			unset( $query[ $key ] );
		}
		$target = ( $query ? add_query_arg( $query, $target ) : $target ) . ( '' !== $fragment ? '#' . $fragment : '' );
		// Keep the form the author used: root-relative or relative links stay root-relative.
		if ( ! preg_match( '#^([a-z][a-z0-9+.-]*:)?//#i', $url ) ) {
			$target = wp_make_link_relative( $target );
		}
		return $target;
	}

	/**
	 * Absolute http(s) URL for a URL written in the content, or null for other schemes.
	 *
	 * @param string $url  URL.
	 * @param string $base Base URL.
	 */
	public static function absolute( string $url, string $base ): ?string {
		if ( preg_match( '#^https?://#i', $url ) ) {
			return $url;
		}
		if ( 0 === strpos( $url, '//' ) ) {
			return ( is_ssl() ? 'https:' : 'http:' ) . $url;
		}
		if ( preg_match( '#^[a-z][a-z0-9+.-]*:#i', $url ) ) {
			return null;
		}
		$target = \WpOrg\Requests\Iri::absolutize( $base, $url );
		return $target ? (string) $target : null;
	}

	/**
	 * A translation was created or updated: posts of the same language that link to its source
	 * get their links rewritten.
	 *
	 * @param int $post_id Saved translation.
	 */
	public static function settle( int $post_id ): void {
		$lang = Languages::of_post( $post_id );
		if ( '' === $lang ) {
			return;
		}
		$sources = array_values( array_diff( Languages::translations( $post_id ), array( $post_id ) ) );
		if ( ! $sources ) {
			return;
		}
		// Collect stable IDs before saves remove their pending meta (offsets would shift).
		$waiting = array();
		$page    = 1;
		do {
			$batch = get_posts(
				array(
					'post_type'      => 'any',
					'post_status'    => 'any',
					'posts_per_page' => 100,
					'paged'          => $page++,
					'orderby'        => 'ID',
					'order'          => 'ASC',
					'meta_key'       => self::PENDING_META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- small set of drafts.
				'fields'             => 'ids',
				)
			);
			array_push( $waiting, ...$batch );
			$batch_count = count( $batch );
		} while ( 100 === $batch_count );
		foreach ( $waiting as $id ) {
			$targets = array_map( 'intval', (array) get_post_meta( $id, self::PENDING_META, true ) );
			if ( ! array_intersect( $targets, $sources ) || Languages::of_post( $id ) !== $lang ) {
				continue;
			}
			$base               = (string) get_post_meta( $id, self::BASE_META, true );
			[ $content, $left ] = self::resolve( (string) get_post_field( 'post_content', $id ), $lang, $base );
			remove_action( 'save_post', array( Module::class, 'on_save' ), 20 );
			wp_update_post(
				array(
					'ID'           => $id,
					'post_content' => wp_slash( $content ),
				)
			);
			add_action( 'save_post', array( Module::class, 'on_save' ), 20, 2 );
			if ( $left ) {
				update_post_meta( $id, self::PENDING_META, $left );
			} else {
				delete_post_meta( $id, self::PENDING_META );
				delete_post_meta( $id, self::BASE_META );
			}
		}
	}
}
