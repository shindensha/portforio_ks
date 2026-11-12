<?php
/**
 * F07 method ②: change how the post archives look (design §7.8.4).
 *
 * The blog home (home.html) and the archives (archive.html) keep their theme layout. Only the
 * post Query Loop inside them is replaced with a managed one built from the same options as
 * the page method. The change is saved as a customized template (wp_template), the same way
 * the site editor saves it, so "テーマの既定に戻す" simply deletes that customization.
 *
 * - The first run turns the theme template into a customized template with a managed Query
 *   Loop (its necoId is kept in neco_site.layout.postList.archive).
 * - Running again replaces only the managed Query Loop. Everything else the user edited in
 *   the site editor stays.
 * - A template the user already customized in the site editor, or one where the managed loop
 *   was removed, is not touched until the user explicitly chooses to replace its loop.
 * - Number of posts and order apply to the main query of those archive views.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

use WPNeco\Core\Security\Sanitizer;
use WPNeco\Core\Style\StableId;

defined( 'ABSPATH' ) || exit;

/**
 * F07 method ②: change how the post archives look (design §7.8.4).
 */
final class PostListArchive {

	/** Template slug => label. */
	public const TEMPLATES = array(
		'home'    => 'ブログのトップ（home）',
		'archive' => 'カテゴリー・タグ・日付などのアーカイブ（archive）',
	);

	/* ------------------------------------------------------------------ State */

	/**
	 * Return the stored post list management state.
	 *
	 * @return array{templates:array<string,string>,options:array<string,mixed>}
	 */
	public static function state(): array {
		$site      = get_option( 'neco_site', array() );
		$state     = is_array( $site ) && isset( $site['layout']['postList']['archive'] ) && is_array( $site['layout']['postList']['archive'] ) ? $site['layout']['postList']['archive'] : array();
		$templates = array();
		foreach ( (array) ( $state['templates'] ?? array() ) as $slug => $neco_id ) {
			$neco_id = Sanitizer::id( $neco_id );
			if ( isset( self::TEMPLATES[ $slug ] ) && null !== $neco_id ) {
				$templates[ $slug ] = $neco_id;
			}
		}
		return array(
			'templates' => $templates,
			'options'   => PostList::sanitize_options( $state['options'] ?? PostList::defaults() ),
		);
	}

	/**
	 * Persist the post list management state.
	 *
	 * @param array{templates:array<string,string>,options:array<string,mixed>} $state Stored state.
	 */
	private static function save_state( array $state ): void {
		$site                                  = get_option( 'neco_site', array() );
		$site                                  = is_array( $site ) ? $site : array();
		$site['layout']                        = isset( $site['layout'] ) && is_array( $site['layout'] ) ? $site['layout'] : array();
		$site['layout']['postList']            = isset( $site['layout']['postList'] ) && is_array( $site['layout']['postList'] ) ? $site['layout']['postList'] : array();
		$site['layout']['postList']['archive'] = $state;
		$site['schema']                        = 1;
		update_option( 'neco_site', $site, true );
	}

	/* ------------------------------------------------------------------ Templates */

	/**
	 * Build the theme-scoped template identifier.
	 *
	 * @param string $slug Registered slug.
	 */
	private static function template_id( string $slug ): string {
		return get_stylesheet() . '//' . $slug;
	}

	/**
	 * The user's customized template post, if any.
	 *
	 * @param string $slug Registered slug.
	 */
	private static function custom_post( string $slug ): ?\WP_Post {
		$template = get_block_template( self::template_id( $slug ), 'wp_template' );
		if ( ! $template || 'custom' !== $template->source || empty( $template->wp_id ) ) {
			return null;
		}
		$post = get_post( (int) $template->wp_id );
		return $post instanceof \WP_Post ? $post : null;
	}

	/**
	 * Markup of the theme's own template file (before any customization).
	 *
	 * @param string $slug Registered slug.
	 */
	private static function theme_content( string $slug ): string {
		$file = get_block_theme_folders()['wp_template'] ?? 'templates';
		foreach ( array( get_stylesheet_directory(), get_template_directory() ) as $dir ) {
			$path = $dir . '/' . $file . '/' . $slug . '.html';
			if ( is_readable( $path ) ) {
				return (string) file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local theme file.
			}
		}
		// Themes without home.html fall back to index.html, like the template hierarchy.
		return 'home' === $slug ? self::theme_content( 'index' ) : '';
	}

	/**
	 * Status of one archive template.
	 *
	 * @param string $slug Registered slug.
	 * @return string theme | ok | customized | missing-block | no-loop
	 *   theme:         not customized yet; the first run customizes it.
	 *   ok:            customized by WP-NECO and the managed loop is there.
	 *   customized:    the user customized it in the site editor (WP-NECO never managed it).
	 *   missing-block: WP-NECO managed it, but the managed loop was removed.
	 *   no-loop:       the template has no post loop to replace.
	 */
	public static function status( string $slug ): string {
		$state = self::state();
		$post  = self::custom_post( $slug );
		if ( ! $post ) {
			return null === self::find_inherit( parse_blocks( self::theme_content( $slug ) ) ) ? 'no-loop' : 'theme';
		}
		$blocks = parse_blocks( $post->post_content );
		if ( isset( $state['templates'][ $slug ] ) && null !== PostList::find_managed( $blocks, $state['templates'][ $slug ] ) ) {
			return 'ok';
		}
		if ( null === self::find_inherit( $blocks ) ) {
			return 'no-loop';
		}
		return isset( $state['templates'][ $slug ] ) ? 'missing-block' : 'customized';
	}

	/**
	 * First Query Loop that shows the main query (inherit), with its path.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @param array                          $path Path to the requested value.
	 * @return int[]|null Index path to the block.
	 */
	public static function find_inherit( array $blocks, array $path = array() ): ?array {
		foreach ( $blocks as $index => $block ) {
			if ( 'core/query' === ( $block['blockName'] ?? '' ) && ! empty( $block['attrs']['query']['inherit'] ) ) {
				return array_merge( $path, array( $index ) );
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$found = self::find_inherit( $block['innerBlocks'], array_merge( $path, array( $index ) ) );
				if ( null !== $found ) {
					return $found;
				}
			}
		}
		return null;
	}

	/**
	 * Replace a block at the supplied path in a block tree.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @param int[]                          $path Path to the requested value.
	 * @param array<string,mixed>            $replacement Replacement.
	 * @return array<int,array<string,mixed>>
	 */
	private static function replace_at( array $blocks, array $path, array $replacement ): array {
		$index = array_shift( $path );
		if ( ! $path ) {
			$blocks[ $index ] = $replacement;
			return $blocks;
		}
		$blocks[ $index ]['innerBlocks'] = self::replace_at( $blocks[ $index ]['innerBlocks'], $path, $replacement );
		return $blocks;
	}

	/* ------------------------------------------------------------------ Operations */

	/**
	 * What applying would do to each template (for the confirmation screen).
	 *
	 * @param string[] $slugs Slugs.
	 * @param bool     $replace_customized Replace customized.
	 * @return array<string,string> slug => create | update | replace | skip-customized | skip-missing | skip-no-loop
	 */
	public static function plan( array $slugs, bool $replace_customized ): array {
		$out = array();
		foreach ( array_intersect( array_keys( self::TEMPLATES ), $slugs ) as $slug ) {
			switch ( self::status( $slug ) ) {
				case 'theme':
					$out[ $slug ] = 'create';
					break;
				case 'ok':
					$out[ $slug ] = 'update';
					break;
				case 'customized':
					$out[ $slug ] = $replace_customized ? 'replace' : 'skip-customized';
					break;
				case 'missing-block':
					$out[ $slug ] = $replace_customized ? 'replace' : 'skip-missing';
					break;
				default:
					$out[ $slug ] = 'skip-no-loop';
			}
		}
		return $out;
	}

	/**
	 * Apply the options to the chosen archive templates.
	 *
	 * @param array<string,mixed> $options Configuration options.
	 * @param string[]            $slugs Slugs.
	 * @param bool                $replace_customized Explicit choice to replace the post loop of a template the user customized (or whose managed loop was removed).
	 * @return array<string,string>|\WP_Error slug => what was done (see plan()).
	 */
	public static function apply( array $options, array $slugs, bool $replace_customized = false ) {
		if ( ! current_user_can( 'edit_theme_options' ) ) {
			return new \WP_Error( 'neco_forbidden', __( 'テンプレートを編集する権限がありません。', 'wp-neco' ) );
		}
		$options = PostList::sanitize_options( $options );
		$state   = self::state();
		$plan    = self::plan( $slugs, $replace_customized );
		if ( ! $plan ) {
			return new \WP_Error( 'neco_post_list_templates', __( '変更するテンプレートを選んでください。', 'wp-neco' ) );
		}

		foreach ( $plan as $slug => $action ) {
			if ( 0 === strpos( $action, 'skip' ) ) {
				continue;
			}
			$post = self::custom_post( $slug );
			if ( 'update' === $action && $post ) {
				$neco_id    = $state['templates'][ $slug ];
				[ $blocks ] = PostList::replace_managed( parse_blocks( $post->post_content ), $neco_id, PostList::build_block( $options, $neco_id, true ) );
			} else {
				$neco_id = StableId::generate();
				$blocks  = parse_blocks( $post ? $post->post_content : self::theme_content( $slug ) );
				$path    = self::find_inherit( $blocks );
				if ( null === $path ) {
					$plan[ $slug ] = 'skip-no-loop';
					continue;
				}
				$blocks = self::replace_at( $blocks, $path, PostList::build_block( $options, $neco_id, true ) );
			}
			$result = self::save_template( $slug, serialize_blocks( $blocks ), $post );
			if ( is_wp_error( $result ) ) {
				return $result;
			}
			$state['templates'][ $slug ] = $neco_id;
		}
		$state['options'] = $options;
		self::save_state( $state );
		return $plan;
	}

	/**
	 * Persist managed template block content.
	 *
	 * @param string        $slug Registered slug.
	 * @param string        $content Block content.
	 * @param \WP_Post|null $post Post being processed.
	 * @return true|\WP_Error
	 */
	private static function save_template( string $slug, string $content, ?\WP_Post $post ) {
		if ( $post ) {
			$result = wp_update_post(
				array(
					'ID'           => $post->ID,
					'post_content' => wp_slash( $content ),
				),
				true
			);
			return is_wp_error( $result ) ? $result : true;
		}
		$theme_template = get_block_template( self::template_id( $slug ), 'wp_template' );
		$result         = wp_insert_post(
			wp_slash(
				array(
					'post_type'    => 'wp_template',
					'post_status'  => 'publish',
					'post_name'    => $slug,
					'post_title'   => $theme_template && $theme_template->title ? $theme_template->title : $slug,
					'post_excerpt' => $theme_template && $theme_template->description ? $theme_template->description : '',
					'post_content' => $content,
					'tax_input'    => array( 'wp_theme' => array( get_stylesheet() ) ),
				)
			),
			true
		);
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		// tax_input needs the capability to assign terms; set it directly as well.
		wp_set_object_terms( (int) $result, get_stylesheet(), 'wp_theme' );
		return true;
	}

	/**
	 * Back to the theme's template: deletes the customization, but only one WP-NECO manages.
	 *
	 * @param string $slug Registered slug.
	 * @return true|\WP_Error
	 */
	public static function reset( string $slug ) {
		if ( ! current_user_can( 'edit_theme_options' ) ) {
			return new \WP_Error( 'neco_forbidden', __( 'テンプレートを編集する権限がありません。', 'wp-neco' ) );
		}
		$state = self::state();
		if ( ! isset( self::TEMPLATES[ $slug ], $state['templates'][ $slug ] ) ) {
			return new \WP_Error( 'neco_post_list_state', __( 'WP-NECO が管理しているテンプレートではありません。', 'wp-neco' ) );
		}
		$post = self::custom_post( $slug );
		if ( $post && 'ok' === self::status( $slug ) ) {
			wp_delete_post( $post->ID, true );
		}
		unset( $state['templates'][ $slug ] );
		self::save_state( $state );
		return true;
	}

	/* ------------------------------------------------------------------ Main query */

	/**
	 * Number of posts and order for the archive views WP-NECO manages.
	 *
	 * @param \WP_Query $query Search query.
	 */
	public static function pre_get_posts( \WP_Query $query ): void {
		if ( is_admin() || ! $query->is_main_query() || $query->is_feed() || $query->is_search() ) {
			return;
		}
		if ( $query->is_home() ) {
			$slug = 'home';
		} elseif ( $query->is_archive() && ! $query->is_post_type_archive() ) {
			$slug = 'archive';
		} else {
			return;
		}
		$state = self::state();
		if ( ! isset( $state['templates'][ $slug ] ) || 'ok' !== self::status( $slug ) ) {
			return;
		}
		[ $order_by, $order ] = PostList::ORDERS[ $state['options']['order'] ];
		$query->set( 'posts_per_page', $state['options']['perPage'] );
		$query->set( 'orderby', $order_by );
		$query->set( 'order', strtoupper( $order ) );
	}
}
