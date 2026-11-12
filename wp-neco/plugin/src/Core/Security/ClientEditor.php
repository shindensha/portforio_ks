<?php
/**
 * 「納品先編集者」ロール（D-19, design §10.2）.
 *
 * The client of a site can change the text and images of the posts the producer opened for
 * them, and nothing else:
 * - Only posts with `_neco_client_editable` (set by users who can edit others' posts and are
 *   not client editors themselves) can be edited. No creating, deleting or publishing.
 * - In the editor every block is in content-only mode (UI). On the server, every save path
 *   that goes through wp_insert_post (editor / REST, autosave, revision restore, quick edit)
 *   is compared with the stored post: the block tree, block names and non-content attributes
 *   must stay the same, and the markup may differ only in text, inline formatting, links and
 *   images. Status, slug, template, parent, order and page settings stay as stored.
 * - No styles, effects, custom CSS, templates or synced patterns (those capabilities are not
 *   given, and wp_block / wp_template saves are refused).
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Security;

use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Client editor role and its content-only save guard.
 */
final class ClientEditor {

	public const ROLE = 'neco_client_editor';
	public const META = '_neco_client_editable';

	/** Attributes that hold content, by block name ("*" applies to every block). */
	private const CONTENT_ATTRIBUTES = array(
		'*'                   => array( 'content', 'text', 'caption', 'alt', 'citation', 'value', 'label' ),
		'core/image'          => array( 'url', 'id', 'alt', 'caption', 'title', 'href' ),
		'core/cover'          => array( 'url', 'id', 'alt' ),
		'core/media-text'     => array( 'mediaUrl', 'mediaId', 'mediaAlt', 'mediaLink', 'href' ),
		'core/button'         => array( 'text', 'url', 'title' ),
		'core/file'           => array( 'href', 'id', 'fileName', 'textLinkHref' ),
		'core/video'          => array( 'src', 'id', 'caption', 'poster' ),
		'core/audio'          => array( 'src', 'id', 'caption' ),
		'neco/hero-slide'     => array( 'mediaId', 'mediaUrl', 'mobileMediaId', 'mobileMediaUrl' ),
		'neco/shaped-cover'   => array( 'heading', 'body', 'buttonText', 'buttonUrl', 'backgroundId', 'backgroundUrl', 'backgroundAlt', 'foregroundId', 'foregroundUrl', 'foregroundAlt' ),
		'neco/image-text-box' => array( 'imageId', 'imageUrl', 'imageAlt', 'heading', 'body' ),
		'neco/heading'        => array( 'content', 'label' ),
		'neco/card'           => array( 'mediaId', 'mediaUrl', 'mediaAlt', 'url' ),
		'neco/table'          => array( 'data', 'caption' ),
	);

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_filter( 'map_meta_cap', array( $this, 'map_meta_cap' ), 20, 4 );
		add_filter( 'wp_insert_post_data', array( $this, 'guard' ), 99, 4 );
		add_filter( 'wp_insert_post_empty_content', array( $this, 'refuse_new' ), 10, 2 );
		add_filter( 'block_editor_settings_all', array( $this, 'editor_settings' ), 99 );
		add_action( 'init', array( $this, 'register_meta' ) );
		add_action( 'admin_menu', array( $this, 'menu' ) );
	}

	/**
	 * Capabilities of the role. Editing others' (and published) posts is needed to open the
	 * producer's posts; map_meta_cap limits it to the posts opened for the client.
	 *
	 * @return array<string,bool>
	 */
	public static function capabilities(): array {
		return array(
			'read'                 => true,
			'upload_files'         => true,
			// Core fetches the post type's edit context before saving an existing post.
			'edit_posts'           => true,
			'edit_pages'           => true,
			'edit_others_posts'    => true,
			'edit_published_posts' => true,
			'edit_others_pages'    => true,
			'edit_published_pages' => true,
			'edit_private_posts'   => true,
			'edit_private_pages'   => true,
		);
	}

	/**
	 * Create or update the role (activation and capability-set upgrades).
	 */
	public static function install(): void {
		$role = get_role( self::ROLE );
		if ( ! $role ) {
			add_role( self::ROLE, __( '納品先編集者', 'wp-neco' ), self::capabilities() );
			return;
		}
		foreach ( self::capabilities() as $cap => $grant ) {
			if ( ! $role->has_cap( $cap ) ) {
				$role->add_cap( $cap, $grant );
			}
		}
	}

	/**
	 * Whether a user is limited by this role (administrators who also hold it are not).
	 *
	 * @param int $user_id User id; 0 for the current user.
	 */
	public static function is_client( int $user_id = 0 ): bool {
		$user = $user_id ? get_userdata( $user_id ) : wp_get_current_user();
		if ( ! $user || ! $user->exists() ) {
			return false;
		}
		// This is also called from map_meta_cap: checking user_can() here would recurse.
		return in_array( self::ROLE, (array) $user->roles, true ) && empty( $user->allcaps['edit_theme_options'] );
	}

	/**
	 * Whether a post is open to client editors.
	 *
	 * @param int $post_id Post id.
	 */
	public static function is_open( int $post_id ): bool {
		return (bool) get_post_meta( $post_id, self::META, true );
	}

	/**
	 * Limit the role to the posts opened for it.
	 *
	 * @param string[] $caps    Primitive capabilities required.
	 * @param string   $cap     Capability being checked.
	 * @param int      $user_id User id.
	 * @param mixed[]  $args    Arguments (post id first).
	 * @return string[]
	 */
	public function map_meta_cap( array $caps, string $cap, int $user_id, array $args ): array {
		if ( ! self::is_client( $user_id ) ) {
			return $caps;
		}
		switch ( $cap ) {
			case 'edit_post':
			case 'edit_page':
				$post = isset( $args[0] ) ? get_post( (int) $args[0] ) : null;
				if ( ! $post ) {
					return $caps;
				}
				if ( 'revision' === $post->post_type ) {
					$post = get_post( (int) $post->post_parent );
				}
				if ( ! $post || ! in_array( $post->post_type, array( 'post', 'page' ), true ) || ! self::is_open( $post->ID ) ) {
					return array( 'do_not_allow' );
				}
				return $caps;
			case 'edit_post_meta':
			case 'add_post_meta':
			case 'delete_post_meta':
				// Page settings, effects and other meta stay as the producer set them. Footnotes are content.
				return isset( $args[1] ) && 'footnotes' === $args[1] ? $caps : array( 'do_not_allow' );
			case 'delete_post':
			case 'delete_page':
			case 'publish_post':
			case 'unfiltered_html':
			case 'edit_theme_options':
			case 'neco_edit_effects':
			case 'neco_edit_custom_css':
			case 'neco_manage_presets':
				return array( 'do_not_allow' );
		}
		return $caps;
	}

	/**
	 * The open flag: shown in REST, writable only by producers (not by the client).
	 */
	public function register_meta(): void {
		foreach ( array( 'post', 'page' ) as $type ) {
			add_filter( 'rest_pre_insert_' . $type, array( $this, 'prepare_rest_save' ), 20, 2 );
			register_post_meta(
				$type,
				self::META,
				array(
					'type'          => 'boolean',
					'single'        => true,
					'default'       => false,
					'show_in_rest'  => true,
					'auth_callback' => static function ( $allowed, $meta_key, $post_id ) {
						unset( $allowed, $meta_key );
						return ! self::is_client() && current_user_can( 'edit_others_posts' ) && current_user_can( 'edit_post', (int) $post_id );
					},
				)
			);
		}
	}

	/**
	 * Preserve unchanged protected metadata when the editor submits the whole meta object.
	 *
	 * @param \stdClass|WP_Error $prepared Prepared post.
	 * @param \WP_REST_Request   $request REST request.
	 * @return \stdClass|WP_Error
	 */
	public function prepare_rest_save( $prepared, \WP_REST_Request $request ) {
		if ( self::is_client() && empty( $request['id'] ) ) {
			return self::error( __( '納品先編集者は新しいページを作成できません。', 'wp-neco' ) );
		}
		$meta = $request->get_param( 'meta' );
		if ( ! is_array( $meta ) ) {
			return $prepared;
		}
		foreach ( $meta as $key => $value ) {
			$flag = self::META === $key;
			if ( ! $flag && ( ! self::is_client() || 'footnotes' === $key ) ) {
				continue;
			}
			$old  = get_post_meta( (int) $request['id'], $key, true );
			$same = $flag ? (bool) $old === (bool) $value : ( is_array( $value ) || is_object( $value ) ? self::canonical( (array) $old ) === self::canonical( (array) $value ) : (string) $old === (string) $value );
			if ( $same ) {
				unset( $meta[ $key ] );
			} elseif ( self::is_client() || ! current_user_can( 'edit_others_posts' ) ) {
				return self::error( __( 'このページの編集権限や設定は変更できません。', 'wp-neco' ) );
			}
		}
		$request->set_param( 'meta', $meta );
		return $prepared;
	}

	/**
	 * Clients never create posts (empty or not).
	 *
	 * @param bool                $maybe_empty Whether WordPress considers the post empty.
	 * @param array<string,mixed> $postarr     Post data.
	 */
	public function refuse_new( $maybe_empty, array $postarr ): bool {
		if ( self::is_client() && empty( $postarr['ID'] ) && 'revision' !== ( $postarr['post_type'] ?? '' ) ) {
			return true; // Treated as empty: nothing is inserted.
		}
		return (bool) $maybe_empty;
	}

	/**
	 * Server-side guard for every save that goes through wp_insert_post.
	 *
	 * @param array<string,mixed> $data                Slashed post data about to be saved.
	 * @param array<string,mixed> $postarr             Sanitized post data passed in.
	 * @param array<string,mixed> $unsanitized_postarr Unsanitized post data.
	 * @param bool                $update              Whether this updates an existing post.
	 * @return array<string,mixed>
	 */
	public function guard( array $data, array $postarr, array $unsanitized_postarr = array(), bool $update = false ): array {
		unset( $unsanitized_postarr );
		if ( ! self::is_client() ) {
			return $data;
		}
		$is_revision = 'revision' === ( $data['post_type'] ?? '' );
		$stored_id   = $is_revision ? (int) ( $data['post_parent'] ?? 0 ) : (int) ( $postarr['ID'] ?? 0 );
		$stored      = $stored_id ? get_post( $stored_id ) : null;
		if ( ! $stored || ( ! $update && ! $is_revision ) || ! in_array( $stored->post_type, array( 'post', 'page' ), true ) || ! self::is_open( $stored->ID ) ) {
			self::refuse( __( 'このページは納品先編集者の編集対象ではありません。', 'wp-neco' ) );
		}

		$problem = self::compare( (string) $stored->post_content, wp_unslash( (string) ( $data['post_content'] ?? '' ) ) );
		if ( null !== $problem ) {
			self::refuse( $problem );
		}

		if ( ! $is_revision ) {
			// Everything but the title, excerpt and content stays as stored.
			foreach ( array( 'post_status', 'post_name', 'post_parent', 'menu_order', 'post_password', 'comment_status', 'ping_status', 'post_author', 'post_date', 'post_date_gmt', 'post_type' ) as $field ) {
				$data[ $field ] = wp_slash( $stored->$field );
			}
		}
		return $data;
	}

	/**
	 * Stops the save with a message (REST callers receive it as an error response).
	 *
	 * @param string $message Reason.
	 */
	private static function refuse( string $message ): void {
		if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
			wp_send_json(
				array(
					'code'    => 'neco_client_editor',
					'message' => $message,
					'data'    => array( 'status' => 403 ),
				),
				403
			);
		}
		wp_die( esc_html( $message ), esc_html__( '保存できません', 'wp-neco' ), array( 'response' => 403 ) );
	}

	/**
	 * Why the new content may not be saved by a client, or null when only content changed.
	 *
	 * @param string $before Stored post content.
	 * @param string $after  New post content.
	 */
	public static function compare( string $before, string $after ): ?string {
		$a = self::significant( parse_blocks( $before ) );
		$b = self::significant( parse_blocks( $after ) );
		return self::compare_lists( $a, $b, '' );
	}

	/**
	 * Parsed blocks without the empty whitespace "blocks" between them.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @return array<int,array<string,mixed>>
	 */
	private static function significant( array $blocks ): array {
		return array_values(
			array_filter(
				$blocks,
				static fn( $block ) => null !== ( $block['blockName'] ?? null ) || '' !== trim( (string) ( $block['innerHTML'] ?? '' ) )
			)
		);
	}

	/**
	 * Compare two block lists.
	 *
	 * @param array<int,array<string,mixed>> $a    Stored blocks.
	 * @param array<int,array<string,mixed>> $b    New blocks.
	 * @param string                         $path Position, for messages.
	 */
	private static function compare_lists( array $a, array $b, string $path ): ?string {
		if ( count( $a ) !== count( $b ) ) {
			return __( 'ブロックの追加・削除はできません。文章と画像だけを変更してください。', 'wp-neco' );
		}
		foreach ( $a as $index => $block ) {
			$other = $b[ $index ];
			$where = '' === $path ? (string) ( $index + 1 ) : $path . '-' . ( $index + 1 );
			$name  = (string) ( $block['blockName'] ?? '' );
			if ( (string) ( $other['blockName'] ?? '' ) !== $name ) {
				/* translators: %s: block position */
				return sprintf( __( 'ブロックの種類・並び順は変更できません（%s 番目）。', 'wp-neco' ), $where );
			}
			$allowed = array_merge( self::CONTENT_ATTRIBUTES['*'], self::CONTENT_ATTRIBUTES[ $name ] ?? array() );
			/**
			 * Attributes of a block that a client editor may change.
			 *
			 * @param string[] $allowed Attribute names.
			 * @param string   $name    Block name.
			 */
			$allowed = (array) apply_filters( 'neco_client_editable_attributes', $allowed, $name );
			if ( 'neco/table' === $name ) {
				$allowed   = array_diff( $allowed, array( 'data' ) );
				$allowed[] = 'data.cells[*][*].text';
			}
			$attrs_a = ContentStructure::attributes( (array) ( $block['attrs'] ?? array() ), $allowed );
			$attrs_b = ContentStructure::attributes( (array) ( $other['attrs'] ?? array() ), $allowed );
			if ( self::canonical( $attrs_a ) !== self::canonical( $attrs_b ) ) {
				/* translators: %s: block position */
				return sprintf( __( '見た目・効果・配置の設定は変更できません（%s 番目のブロック）。', 'wp-neco' ), $where );
			}
			if ( self::skeleton( (string) ( $block['innerHTML'] ?? '' ) ) !== self::skeleton( (string) ( $other['innerHTML'] ?? '' ) ) ) {
				/* translators: %s: block position */
				return sprintf( __( 'ブロックの構造や見た目は変更できません（%s 番目のブロック）。', 'wp-neco' ), $where );
			}
			$inner = self::compare_lists( self::significant( (array) ( $block['innerBlocks'] ?? array() ) ), self::significant( (array) ( $other['innerBlocks'] ?? array() ) ), $where );
			if ( null !== $inner ) {
				return $inner;
			}
		}
		return null;
	}

	/**
	 * Attributes with keys sorted recursively, for comparison.
	 *
	 * @param mixed $value Value.
	 * @return mixed
	 */
	private static function canonical( $value ) {
		if ( ! is_array( $value ) ) {
			return $value;
		}
		ksort( $value );
		return array_map( array( self::class, 'canonical' ), $value );
	}

	/**
	 * Markup without text, inline formatting and content attributes: what must not change.
	 *
	 * @param string $html Block markup.
	 */
	public static function skeleton( string $html ): string {
		return ContentStructure::html( $html, true );
	}

	/**
	 * In the editor, every block is content-only for clients, and the code editor is off.
	 *
	 * @param array<string,mixed> $settings Editor settings.
	 * @return array<string,mixed>
	 */
	public function editor_settings( array $settings ): array {
		if ( self::is_client() ) {
			$settings['templateLock']                = 'contentOnly';
			$settings['codeEditingEnabled']          = false;
			$settings['canLockBlocks']               = false;
			$settings['__experimentalBlockPatterns'] = array();
		}
		return $settings;
	}

	/**
	 * Clients see the list of pages opened for them.
	 */
	public function menu(): void {
		if ( ! self::is_client() ) {
			return;
		}
		add_menu_page( __( '編集できるページ', 'wp-neco' ), __( '編集できるページ', 'wp-neco' ), 'read', 'neco-client-pages', array( $this, 'render_list' ), 'dashicons-edit-page', 3 );
	}

	/**
	 * List of the posts opened for client editors.
	 */
	public function render_list(): void {
		$posts = get_posts(
			array(
				'post_type'      => array( 'post', 'page' ),
				'post_status'    => array( 'publish', 'draft', 'pending', 'private', 'future' ),
				'posts_per_page' => 200, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- Bounded administration list of explicitly editable pages.
				'meta_key'       => self::META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- small list for one role.
				'meta_value'     => '1', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
				'orderby'        => 'modified',
			)
		);
		echo '<div class="wrap"><h1>' . esc_html__( '編集できるページ', 'wp-neco' ) . '</h1>';
		echo '<p>' . esc_html__( '制作者が編集を許可したページです。文章と画像を変更できます。ブロックの追加・削除や見た目の変更はできません。', 'wp-neco' ) . '</p>';
		if ( ! $posts ) {
			echo '<p>' . esc_html__( '編集できるページはまだありません。', 'wp-neco' ) . '</p></div>';
			return;
		}
		echo '<table class="widefat striped"><thead><tr><th>' . esc_html__( 'タイトル', 'wp-neco' ) . '</th><th>' . esc_html__( '状態', 'wp-neco' ) . '</th><th>' . esc_html__( '更新日', 'wp-neco' ) . '</th></tr></thead><tbody>';
		foreach ( $posts as $post ) {
			printf(
				'<tr><td><a href="%1$s">%2$s</a></td><td>%3$s</td><td>%4$s</td></tr>',
				esc_url( (string) get_edit_post_link( $post->ID ) ),
				esc_html( get_the_title( $post ) ? get_the_title( $post ) : __( '（無題）', 'wp-neco' ) ),
				esc_html( (string) ( get_post_status_object( $post->post_status )->label ?? $post->post_status ) ),
				esc_html( get_the_modified_date( '', $post ) )
			);
		}
		echo '</tbody></table></div>';
	}

	/**
	 * Error returned for refused saves outside wp_die (kept for callers that check).
	 *
	 * @param string $message Reason.
	 */
	public static function error( string $message ): WP_Error {
		return new WP_Error( 'neco_client_editor', $message, array( 'status' => 403 ) );
	}
}
