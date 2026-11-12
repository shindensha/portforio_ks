<?php
/**
 * F07: create and update a post-list page (design §7.8.4).
 *
 * - The page is created as a draft. Its id and the managed Query Loop's necoId are kept in
 *   neco_site.layout.postList.
 * - Running again opens the same page, shows what will change, and replaces only the managed
 *   Query Loop. Everything else on the page stays as the user edited it.
 * - When the page was deleted or the managed block removed, nothing changes until the user
 *   explicitly chooses to recreate or re-insert it.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

use WPNeco\Core\Security\Sanitizer;
use WPNeco\Core\Style\StableId;

defined( 'ABSPATH' ) || exit;

/**
 * F07: create and update a post-list page (design §7.8.4).
 */
final class PostList {

	public const ACTION = 'neco_post_list';
	public const PAGE   = 'wp-neco-post-list';

	public const ORDERS = array(
		'date-desc'     => array( 'date', 'desc' ),
		'date-asc'      => array( 'date', 'asc' ),
		'title-asc'     => array( 'title', 'asc' ),
		'modified-desc' => array( 'modified', 'desc' ),
	);

	/**
	 * Return the default post list options.
	 *
	 * @return array<string,mixed>
	 */
	public static function defaults(): array {
		return array(
			'title'         => __( '記事一覧', 'wp-neco' ),
			'columns'       => 3,
			// Tablet / mobile columns. 0 = automatic (columns shrink to fit the screen).
			'columnsTablet' => 0,
			'columnsMobile' => 0,
			'perPage'       => 9,
			'order'         => 'date-desc',
			'category'      => 0,
			'thumbnail'     => true,
			'terms'         => true,
			'date'          => true,
			'excerpt'       => true,
			'empty'         => __( '該当する記事はまだありません。', 'wp-neco' ),
		);
	}

	/**
	 * Validate post list options and apply defaults.
	 *
	 * @param mixed $raw Untrusted input value.
	 * @return array<string,mixed>
	 */
	public static function sanitize_options( $raw ): array {
		$raw      = is_array( $raw ) ? $raw : array();
		$defaults = self::defaults();
		$title    = isset( $raw['title'] ) ? Sanitizer::text( $raw['title'], array( 'maxLength' => 120 ) ) : null;
		$empty    = isset( $raw['empty'] ) ? Sanitizer::text( $raw['empty'], array( 'maxLength' => 200 ) ) : null;
		return array(
			'title'         => $title ? $title : $defaults['title'],
			'columns'       => (int) ( Sanitizer::number(
				$raw['columns'] ?? $defaults['columns'],
				array(
					'min'     => 1,
					'max'     => 4,
					'integer' => true,
				)
			) ?? 3 ),
			'columnsTablet' => (int) ( Sanitizer::number(
				$raw['columnsTablet'] ?? 0,
				array(
					'min'     => 0,
					'max'     => 4,
					'integer' => true,
				)
			) ?? 0 ),
			'columnsMobile' => (int) ( Sanitizer::number(
				$raw['columnsMobile'] ?? 0,
				array(
					'min'     => 0,
					'max'     => 2,
					'integer' => true,
				)
			) ?? 0 ),
			'perPage'       => (int) ( Sanitizer::number(
				$raw['perPage'] ?? $defaults['perPage'],
				array(
					'min'     => 1,
					'max'     => 50,
					'integer' => true,
				)
			) ?? 9 ),
			'order'         => Sanitizer::enum( $raw['order'] ?? '', array_keys( self::ORDERS ) ) ?? $defaults['order'],
			'category'      => max( 0, (int) ( $raw['category'] ?? 0 ) ),
			'thumbnail'     => ! empty( $raw['thumbnail'] ),
			'terms'         => ! empty( $raw['terms'] ),
			'date'          => ! empty( $raw['date'] ),
			'excerpt'       => ! empty( $raw['excerpt'] ),
			'empty'         => $empty ? $empty : $defaults['empty'],
		);
	}

	/**
	 * Return the stored post list management state.
	 *
	 * @return array{pageId:int,necoId:string,options:array<string,mixed>}
	 */
	public static function state(): array {
		$site  = get_option( 'neco_site', array() );
		$state = is_array( $site ) && isset( $site['layout']['postList'] ) && is_array( $site['layout']['postList'] ) ? $site['layout']['postList'] : array();
		return array(
			'pageId'  => isset( $state['pageId'] ) ? (int) $state['pageId'] : 0,
			'necoId'  => isset( $state['necoId'] ) ? (string) ( Sanitizer::id( $state['necoId'] ) ?? '' ) : '',
			'options' => self::sanitize_options( $state['options'] ?? self::defaults() ),
		);
	}

	/**
	 * Persist the post list management state.
	 *
	 * @param array{pageId:int,necoId:string,options:array<string,mixed>} $state Stored state.
	 */
	private static function save_state( array $state ): void {
		$site                       = get_option( 'neco_site', array() );
		$site                       = is_array( $site ) ? $site : array();
		$site['layout']             = isset( $site['layout'] ) && is_array( $site['layout'] ) ? $site['layout'] : array();
		$site['layout']['postList'] = $state;
		$site['schema']             = 1;
		update_option( 'neco_site', $site, true );
	}

	/* ------------------------------------------------------------------ Markup */

	/**
	 * The managed Query Loop as a parsed block.
	 *
	 * @param array<string,mixed> $options Sanitized options.
	 * @param string              $neco_id Stable block identifier.
	 * @param bool                $inherit True for post archives (home.html / archive.html): the loop shows the main query (order and count are applied to the main query by PostListArchive).
	 * @return array<string,mixed>
	 */
	public static function build_block( array $options, string $neco_id, bool $inherit = false ): array {
		[ $order_by, $order ] = self::ORDERS[ $options['order'] ];

		$query = array(
			'perPage'  => $options['perPage'],
			'pages'    => 0,
			'offset'   => 0,
			'postType' => 'post',
			'order'    => $order,
			'orderBy'  => $order_by,
			'inherit'  => $inherit,
		);
		if ( ! $inherit && $options['category'] > 0 ) {
			$query['taxQuery'] = array( 'category' => array( $options['category'] ) );
		}

		$card_inner = array();
		if ( $options['thumbnail'] ) {
			$card_inner[] = self::block(
				'core/post-featured-image',
				array(
					'isLink'      => true,
					'aspectRatio' => '16/9',
				)
			);
		}
		$body = array();
		if ( $options['date'] ) {
			$body[] = self::block( 'core/post-date' );
		}
		$body[] = self::block(
			'core/post-title',
			array(
				'level'    => 2,
				'isLink'   => true,
				'fontSize' => 'l',
			)
		);
		if ( $options['terms'] ) {
			$body[] = self::block( 'core/post-terms', array( 'term' => 'category' ) );
		}
		if ( $options['excerpt'] ) {
			$body[] = self::block(
				'core/post-excerpt',
				array(
					'excerptLength' => 40,
					'fontSize'      => 's',
				)
			);
		}
		$card_inner[] = self::container(
			'core/group',
			array(
				'className' => 'neco-post-card__body',
				'layout'    => array(
					'type'        => 'flex',
					'orientation' => 'vertical',
				),
			),
			'<div class="wp-block-group neco-post-card__body">',
			'</div>',
			$body
		);

		$card     = self::container(
			'core/group',
			array(
				'className' => 'neco-post-card',
				'layout'    => array(
					'type'           => 'flex',
					'orientation'    => 'vertical',
					'justifyContent' => 'stretch',
				),
			),
			'<div class="wp-block-group neco-post-card">',
			'</div>',
			$card_inner
		);
		$template = self::container(
			'core/post-template',
			array_filter(
				array(
					'className' => self::grid_classes( $options ),
					'layout'    => array(
						'type'               => 'grid',
						'columnCount'        => $options['columns'],
						'minimumColumnWidth' => '16rem',
					),
				)
			),
			'',
			'',
			array( $card )
		);

		$empty_paragraph = self::container( 'core/paragraph', array(), '<p>' . esc_html( $options['empty'] ) . '</p>', '', array() );
		$no_results      = self::container( 'core/query-no-results', array(), '', '', array( $empty_paragraph ) );
		$pagination      = self::container(
			'core/query-pagination',
			array(
				'paginationArrow' => 'arrow',
				'layout'          => array(
					'type'           => 'flex',
					'justifyContent' => 'center',
				),
			),
			'',
			'',
			array( self::block( 'core/query-pagination-previous' ), self::block( 'core/query-pagination-numbers' ), self::block( 'core/query-pagination-next' ) )
		);

		return self::container(
			'core/query',
			array(
				'query'    => $query,
				'align'    => 'wide',
				'necoId'   => $neco_id,
				'metadata' => array( 'name' => __( 'WP-NECO 記事一覧', 'wp-neco' ) ),
			),
			'<div class="wp-block-query alignwide">',
			'</div>',
			array( $template, $no_results, $pagination )
		);
	}

	/**
	 * Classes for fixed tablet / mobile column counts (assets/post-list.css). "" when automatic.
	 *
	 * @param array<string,mixed> $options Sanitized options.
	 */
	public static function grid_classes( array $options ): string {
		$classes = array();
		if ( $options['columnsTablet'] > 0 ) {
			$classes[] = 'neco-cols-t-' . $options['columnsTablet'];
		}
		if ( $options['columnsMobile'] > 0 ) {
			$classes[] = 'neco-cols-m-' . $options['columnsMobile'];
		}
		return $classes ? 'neco-post-grid ' . implode( ' ', $classes ) : '';
	}

	/**
	 * Build a parsed block without inner blocks.
	 *
	 * @param string              $name Registered name.
	 * @param array<string,mixed> $attrs Block attributes.
	 * @return array<string,mixed>
	 */
	private static function block( string $name, array $attrs = array() ): array {
		return array(
			'blockName'    => $name,
			'attrs'        => $attrs,
			'innerBlocks'  => array(),
			'innerHTML'    => '',
			'innerContent' => array(),
		);
	}

	/**
	 * Build a parsed container block and its inner content.
	 *
	 * @param string                         $name Registered name.
	 * @param array<string,mixed>            $attrs Block attributes.
	 * @param string                         $open Open.
	 * @param string                         $close Close.
	 * @param array<int,array<string,mixed>> $inner Inner.
	 * @return array<string,mixed>
	 */
	private static function container( string $name, array $attrs, string $open, string $close, array $inner ): array {
		$content = array( $open );
		foreach ( $inner as $index => $child ) {
			$content[] = $index > 0 ? "\n\n" : '';
			$content[] = null;
		}
		$content[] = $close;
		$content   = array_values( array_filter( $content, static fn( $part ) => null === $part || '' !== $part ) );
		return array(
			'blockName'    => $name,
			'attrs'        => $attrs,
			'innerBlocks'  => $inner,
			'innerHTML'    => $open . $close,
			'innerContent' => $content,
		);
	}

	/**
	 * Replace the matching managed block in a block tree.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @param string                         $neco_id Stable block identifier.
	 * @param array                          $replacement Replacement.
	 * @return array{0:array<int,array<string,mixed>>,1:bool} Blocks with the managed block replaced, whether it was found.
	 */
	public static function replace_managed( array $blocks, string $neco_id, array $replacement ): array {
		$found = false;
		foreach ( $blocks as $index => $block ) {
			if ( StableId::from_attrs( $block['attrs'] ?? array() ) === $neco_id && 'core/query' === $block['blockName'] ) {
				$blocks[ $index ] = $replacement;
				$found            = true;
				continue;
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				[ $inner, $inner_found ] = self::replace_managed( $block['innerBlocks'], $neco_id, $replacement );
				if ( $inner_found ) {
					$blocks[ $index ]['innerBlocks'] = $inner;
					$found                           = true;
				}
			}
		}
		return array( $blocks, $found );
	}

	/**
	 * Find the matching managed block in a block tree.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @param string                         $neco_id Stable block identifier.
	 * @return array<string,mixed>|null
	 */
	public static function find_managed( array $blocks, string $neco_id ): ?array {
		foreach ( $blocks as $block ) {
			if ( 'core/query' === $block['blockName'] && StableId::from_attrs( $block['attrs'] ?? array() ) === $neco_id ) {
				return $block;
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$found = self::find_managed( $block['innerBlocks'], $neco_id );
				if ( $found ) {
					return $found;
				}
			}
		}
		return null;
	}

	/* ------------------------------------------------------------------ Operations */

	/**
	 * Page status for the admin screen.
	 *
	 * @return array{status:string,page:\WP_Post|null}
	 *         status: none | ok | trashed | missing-page | missing-block
	 */
	public static function status(): array {
		$state = self::state();
		if ( $state['pageId'] <= 0 ) {
			return array(
				'status' => 'none',
				'page'   => null,
			);
		}
		$page = get_post( $state['pageId'] );
		if ( ! $page || 'page' !== $page->post_type ) {
			return array(
				'status' => 'missing-page',
				'page'   => null,
			);
		}
		if ( 'trash' === $page->post_status ) {
			return array(
				'status' => 'trashed',
				'page'   => $page,
			);
		}
		if ( null === self::find_managed( parse_blocks( $page->post_content ), $state['necoId'] ) ) {
			return array(
				'status' => 'missing-block',
				'page'   => $page,
			);
		}
		return array(
			'status' => 'ok',
			'page'   => $page,
		);
	}

	/**
	 * Create a new draft page with the managed Query Loop.
	 *
	 * @param array<string,mixed> $options Configuration options.
	 * @return int|\WP_Error Page id.
	 */
	public static function create( array $options ) {
		$options = self::sanitize_options( $options );
		$neco_id = StableId::generate();
		$page_id = wp_insert_post(
			array(
				'post_type'    => 'page',
				'post_status'  => 'draft',
				'post_title'   => $options['title'],
				'post_content' => serialize_blocks( array( self::build_block( $options, $neco_id ) ) ),
			),
			true
		);
		if ( is_wp_error( $page_id ) ) {
			return $page_id;
		}
		self::save_state(
			array(
				'pageId'  => (int) $page_id,
				'necoId'  => $neco_id,
				'options' => $options,
			)
		);
		return (int) $page_id;
	}

	/**
	 * Replace only the managed Query Loop on the existing page.
	 *
	 * @param array<string,mixed> $options Configuration options.
	 * @return true|\WP_Error
	 */
	public static function apply( array $options ) {
		$options = self::sanitize_options( $options );
		$state   = self::state();
		$status  = self::status();
		if ( 'ok' !== $status['status'] || ! $status['page'] ) {
			return new \WP_Error( 'neco_post_list_state', __( '管理対象の記事一覧が見つかりません。再作成または再配置を選んでください。', 'wp-neco' ) );
		}
		if ( ! current_user_can( 'edit_post', $status['page']->ID ) ) {
			return new \WP_Error( 'neco_forbidden', __( 'このページを編集する権限がありません。', 'wp-neco' ) );
		}
		[ $blocks ] = self::replace_managed( parse_blocks( $status['page']->post_content ), $state['necoId'], self::build_block( $options, $state['necoId'] ) );
		$result     = wp_update_post(
			array(
				'ID'           => $status['page']->ID,
				'post_content' => wp_slash( serialize_blocks( $blocks ) ),
			),
			true
		);
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$state['options'] = $options;
		self::save_state( $state );
		return true;
	}

	/**
	 * Append a fresh managed Query Loop to the existing page (after the user removed it).
	 *
	 * @param array<string,mixed> $options Configuration options.
	 * @return true|\WP_Error
	 */
	public static function reinsert( array $options ) {
		$options = self::sanitize_options( $options );
		$status  = self::status();
		if ( 'missing-block' !== $status['status'] || ! $status['page'] ) {
			return new \WP_Error( 'neco_post_list_state', __( '再配置できる状態ではありません。', 'wp-neco' ) );
		}
		if ( ! current_user_can( 'edit_post', $status['page']->ID ) ) {
			return new \WP_Error( 'neco_forbidden', __( 'このページを編集する権限がありません。', 'wp-neco' ) );
		}
		$neco_id = StableId::generate();
		$content = rtrim( $status['page']->post_content ) . "\n\n" . serialize_blocks( array( self::build_block( $options, $neco_id ) ) );
		$result  = wp_update_post(
			array(
				'ID'           => $status['page']->ID,
				'post_content' => wp_slash( $content ),
			),
			true
		);
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		self::save_state(
			array(
				'pageId'  => $status['page']->ID,
				'necoId'  => $neco_id,
				'options' => $options,
			)
		);
		return true;
	}

	/**
	 * Differences between the stored options and new ones, for the confirmation screen.
	 *
	 * @param array<string,mixed> $current Current.
	 * @param array<string,mixed> $next Next.
	 * @param string[]            $skip Option keys left out (e.g. category for archives).
	 * @return array<int,array{label:string,from:string,to:string}>
	 */
	public static function diff( array $current, array $next, array $skip = array() ): array {
		$labels = array(
			'columns'       => __( '列数', 'wp-neco' ),
			'columnsTablet' => __( '列数（タブレット）', 'wp-neco' ),
			'columnsMobile' => __( '列数（スマホ）', 'wp-neco' ),
			'perPage'       => __( '1ページの件数', 'wp-neco' ),
			'order'         => __( '並び順', 'wp-neco' ),
			'category'      => __( 'カテゴリー', 'wp-neco' ),
			'thumbnail'     => __( 'アイキャッチ画像', 'wp-neco' ),
			'terms'         => __( 'カテゴリー表示', 'wp-neco' ),
			'date'          => __( '日付', 'wp-neco' ),
			'excerpt'       => __( '抜粋', 'wp-neco' ),
			'empty'         => __( '0件のときの文', 'wp-neco' ),
		);
		$format = static function ( string $key, $value ): string {
			if ( is_bool( $value ) ) {
				return $value ? __( '表示', 'wp-neco' ) : __( '非表示', 'wp-neco' );
			}
			if ( 'category' === $key ) {
				$term = $value ? get_term( (int) $value, 'category' ) : null;
				return $term && ! is_wp_error( $term ) ? $term->name : __( 'すべて', 'wp-neco' );
			}
			if ( 'order' === $key ) {
				return self::order_labels()[ $value ] ?? (string) $value;
			}
			if ( in_array( $key, array( 'columnsTablet', 'columnsMobile' ), true ) && 0 === (int) $value ) {
				return __( '自動', 'wp-neco' );
			}
			return (string) $value;
		};
		$out    = array();
		foreach ( array_diff_key( $labels, array_flip( $skip ) ) as $key => $label ) {
			if ( ( $current[ $key ] ?? null ) !== ( $next[ $key ] ?? null ) ) {
				$out[] = array(
					'label' => $label,
					'from'  => $format( $key, $current[ $key ] ?? '' ),
					'to'    => $format( $key, $next[ $key ] ?? '' ),
				);
			}
		}
		return $out;
	}

	/**
	 * Return the translated post order labels.
	 *
	 * @return array<string,string>
	 */
	public static function order_labels(): array {
		return array(
			'date-desc'     => __( '新しい順', 'wp-neco' ),
			'date-asc'      => __( '古い順', 'wp-neco' ),
			'title-asc'     => __( 'タイトル順', 'wp-neco' ),
			'modified-desc' => __( '更新日の新しい順', 'wp-neco' ),
		);
	}
}
