<?php
/**
 * Block and timeline presets (design §7.1.6, §9, §15.3).
 *
 * - Bundled presets: plugin/data/presets/*.json (read-only).
 * - User presets: private post type `neco_preset`, the preset JSON in post_content and the
 *   kind (block / timeline / site) in post meta. Site presets hold a Global Styles partial
 *   and need `edit_theme_options` too. Created by users with `neco_manage_presets`; authors
 *   can edit and delete their own, others need the capability too (map_meta_cap).
 * - REST: GET/POST neco/v1/presets, GET/PUT/DELETE neco/v1/presets/{id}.
 *
 * Applying a preset happens in the editor (Studio): it only changes layout, style and effect
 * attributes; the content of the block stays.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Studio;

use WPNeco\Core\Rest\BaseController;
use WP_Error;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Preset store and REST controller.
 */
final class Presets extends BaseController {

	public const POST_TYPE = 'neco_preset';
	public const CAP       = 'neco_manage_presets';
	public const PARTS     = array( 'layout', 'style', 'effects', 'timeline', 'structure' );
	public const KINDS     = array( 'block', 'timeline', 'site' );
	public const ROLES     = array( 'image', 'heading', 'body', 'button' );
	public const MAX_BYTES = 20000;

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_action( 'init', array( self::class, 'register_post_type' ) );
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
		add_filter( 'map_meta_cap', array( self::class, 'map_meta_cap' ), 10, 4 );
	}

	/**
	 * Private post type for user presets.
	 */
	public static function register_post_type(): void {
		register_post_type(
			self::POST_TYPE,
			array(
				'label'           => __( 'WP-NECO プリセット', 'wp-neco' ),
				'public'          => false,
				'show_ui'         => false,
				'show_in_rest'    => false,
				'rewrite'         => false,
				'query_var'       => false,
				'supports'        => array( 'title', 'author' ),
				'capability_type' => array( 'neco_preset', 'neco_presets' ),
				'map_meta_cap'    => true,
			)
		);
	}

	/**
	 * Presets: creating needs the preset capability; editing others' presets too.
	 *
	 * @param string[] $caps    Primitive capabilities.
	 * @param string   $cap     Capability checked.
	 * @param int      $user_id User id.
	 * @param mixed[]  $args    Arguments.
	 * @return string[]
	 */
	public static function map_meta_cap( array $caps, string $cap, int $user_id, array $args ): array {
		// WordPress resolves CPT meta-capability aliases before running this filter.
		$post = in_array( $cap, array( 'edit_post', 'delete_post', 'read_post' ), true ) && isset( $args[0] ) ? get_post( (int) $args[0] ) : null;
		if ( $post && self::POST_TYPE === $post->post_type ) {
			$aliases = array(
				'edit_post'   => 'edit_neco_preset',
				'delete_post' => 'delete_neco_preset',
				'read_post'   => 'read_neco_preset',
			);
			$cap     = $aliases[ $cap ] ?? $cap;
		}
		$own = array( 'edit_neco_preset', 'delete_neco_preset', 'read_neco_preset' );
		if ( in_array( $cap, $own, true ) ) {
			$post = isset( $args[0] ) ? get_post( (int) $args[0] ) : null;
			if ( ! $post || self::POST_TYPE !== $post->post_type ) {
				return array( 'do_not_allow' );
			}
			if ( 'read_neco_preset' === $cap ) {
				return array( 'edit_posts' );
			}
			return (int) $post->post_author === $user_id ? array( 'edit_posts' ) : array( self::CAP );
		}
		if ( in_array( $cap, array( 'edit_neco_presets', 'publish_neco_presets', 'edit_others_neco_presets', 'delete_neco_presets', 'delete_others_neco_presets', 'edit_published_neco_presets', 'delete_published_neco_presets', 'create_neco_presets' ), true ) ) {
			return array( self::CAP );
		}
		return $caps;
	}

	/**
	 * Bundled presets from plugin/data/presets/*.json.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function bundled(): array {
		static $cache = null;
		if ( null !== $cache ) {
			return $cache;
		}
		$cache = array();
		foreach ( (array) glob( NECO_DIR . 'data/presets/*.json' ) as $file ) {
			$data = json_decode( (string) file_get_contents( (string) $file ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
			foreach ( (array) ( $data['presets'] ?? array() ) as $preset ) {
				$clean = self::sanitize( $preset );
				if ( ! is_wp_error( $clean ) ) {
					$clean['source'] = 'bundled';
					$cache[]         = $clean;
				}
			}
		}
		return $cache;
	}

	/**
	 * Validate and clean a preset. Unknown keys are dropped.
	 *
	 * @param mixed $raw Raw preset.
	 * @return array<string,mixed>|WP_Error
	 */
	public static function sanitize( $raw ) {
		if ( ! is_array( $raw ) ) {
			return new WP_Error( 'neco_preset', __( 'プリセットの形式が正しくありません。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		if ( strlen( (string) wp_json_encode( $raw ) ) > ( 'site' === ( $raw['kind'] ?? '' ) ? 10 * self::MAX_BYTES : self::MAX_BYTES ) ) {
			return new WP_Error( 'neco_preset', __( 'プリセットが大きすぎます。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$name = sanitize_text_field( (string) ( $raw['name'] ?? '' ) );
		if ( '' === $name ) {
			return new WP_Error( 'neco_preset', __( 'プリセットの名前を入力してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$strings = static fn( $parts_list, int $max ) => array_values( array_slice( array_filter( array_map( static fn( $v ) => is_string( $v ) ? sanitize_text_field( $v ) : '', (array) $parts_list ), static fn( string $item ): bool => '' !== $item ), 0, $max ) );
		$targets = array_values( array_filter( (array) ( $raw['targets'] ?? array( '*' ) ), static fn( $t ) => is_string( $t ) && ( '*' === $t || preg_match( '#^[a-z0-9-]+/[a-z0-9-]+$#', $t ) ) ) );
		$parts   = array_values( array_intersect( self::PARTS, (array) ( $raw['parts'] ?? array() ) ) );
		$out     = array(
			'schema'      => 1,
			'id'          => preg_match( '/^[a-z0-9][a-z0-9._-]{1,80}$/', (string) ( $raw['id'] ?? '' ) ) ? (string) $raw['id'] : 'user.' . wp_generate_password( 8, false, false ),
			'name'        => mb_substr( $name, 0, 80 ),
			'category'    => $strings( $raw['category'] ?? array(), 5 ),
			'description' => mb_substr( sanitize_text_field( (string) ( $raw['description'] ?? '' ) ), 0, 200 ),
			'targets'     => $targets ? $targets : array( '*' ),
			'parts'       => $parts,
			'inherit'     => 'fixed' === ( $raw['inherit'] ?? '' ) ? 'fixed' : 'site',
			'kind'        => in_array( $raw['kind'] ?? 'block', self::KINDS, true ) ? (string) ( $raw['kind'] ?? 'block' ) : 'block',
		);
		foreach ( array( 'attrs', 'style' ) as $key ) {
			if ( isset( $raw[ $key ] ) && is_array( $raw[ $key ] ) ) {
				$out[ $key ] = self::clean_tree( $raw[ $key ], 0 );
			}
		}
		if ( isset( $raw['effects'] ) && is_array( $raw['effects'] ) ) {
			$out['effects'] = self::clean_effects( $raw['effects'] );
		}
		if ( isset( $raw['timeline'] ) && is_array( $raw['timeline'] ) ) {
			$out['timeline'] = self::clean_tree( $raw['timeline'], 0 );
		}
		if ( isset( $raw['structure'] ) && is_array( $raw['structure'] ) ) {
			$count            = 0;
			$out['structure'] = self::clean_structure( $raw['structure'], 0, $count );
			$out['roles']     = array_values( array_unique( self::roles_in( $out['structure'] ) ) );
		}
		if ( 'site' === $out['kind'] ) {
			$site           = is_array( $raw['site'] ?? null ) ? $raw['site'] : array();
			$out['site']    = array(
				'settings' => is_array( $site['settings'] ?? null ) ? self::clean_tree( $site['settings'], 0, 9 ) : array(),
				'styles'   => is_array( $site['styles'] ?? null ) ? self::clean_tree( $site['styles'], 0, 9 ) : array(),
			);
			$out['targets'] = array( '*' );
		}
		if ( isset( $raw['requires'] ) && is_array( $raw['requires'] ) ) {
			$out['requires'] = array(
				'modules' => $strings( $raw['requires']['modules'] ?? array(), 10 ),
				'blocks'  => $strings( $raw['requires']['blocks'] ?? array(), 10 ),
			);
		}
		return $out;
	}

	/**
	 * Attribute-like tree: safe keys, scalar values without markup, limited depth.
	 *
	 * @param array<mixed> $tree  Tree.
	 * @param int          $depth Depth.
	 * @param int          $max   Deepest level kept.
	 * @return array<mixed>
	 */
	private static function clean_tree( array $tree, int $depth, int $max = 5 ): array {
		$out = array();
		if ( $depth > $max ) {
			return $out;
		}
		foreach ( $tree as $key => $value ) {
			// Plain keys, or block names (Global Styles: styles.blocks["core/paragraph"]).
			if ( ! is_int( $key ) && ! preg_match( '/^[A-Za-z][A-Za-z0-9_-]{0,40}$/', (string) $key ) && ! preg_match( '#^[a-z0-9-]+/[a-z0-9-]+$#', (string) $key ) ) {
				continue;
			}
			if ( is_array( $value ) ) {
				$out[ $key ] = self::clean_tree( $value, $depth + 1, $max );
			} elseif ( is_bool( $value ) || is_int( $value ) || is_float( $value ) ) {
				$out[ $key ] = $value;
			} elseif ( is_string( $value ) && ! preg_match( '/[<>{};]|javascript:|expression\s*\(/i', $value ) ) {
				$out[ $key ] = mb_substr( $value, 0, 500 );
			}
		}
		return $out;
	}

	/**
	 * Structure of a structure preset: block names, settings without markup, roles, at most 4
	 * levels and 60 blocks.
	 *
	 * @param array<mixed> $nodes Nodes.
	 * @param int          $depth Depth.
	 * @param int          $count Blocks so far.
	 * @return array<int,array<string,mixed>>
	 */
	private static function clean_structure( array $nodes, int $depth, int &$count ): array {
		$out = array();
		if ( $depth > 4 ) {
			return $out;
		}
		foreach ( $nodes as $node ) {
			if ( ++$count > 60 || ! is_array( $node ) || ! is_string( $node['name'] ?? null ) || ! preg_match( '#^[a-z0-9-]+/[a-z0-9-]+$#', $node['name'] ) ) {
				continue;
			}
			$entry = array(
				'name'  => $node['name'],
				'attrs' => is_array( $node['attrs'] ?? null ) ? self::clean_tree( $node['attrs'], 0 ) : array(),
			);
			if ( in_array( $node['role'] ?? '', self::ROLES, true ) ) {
				$entry['role'] = $node['role'];
			}
			if ( ! empty( $node['inner'] ) && is_array( $node['inner'] ) ) {
				$entry['inner'] = self::clean_structure( $node['inner'], $depth + 1, $count );
			}
			$out[] = $entry;
		}
		return $out;
	}

	/**
	 * Roles used in a structure.
	 *
	 * @param array<int,array<string,mixed>> $nodes Nodes.
	 * @return string[]
	 */
	private static function roles_in( array $nodes ): array {
		$roles = array();
		foreach ( $nodes as $node ) {
			if ( isset( $node['role'] ) ) {
				$roles[] = (string) $node['role'];
			}
			if ( ! empty( $node['inner'] ) ) {
				$roles = array_merge( $roles, self::roles_in( $node['inner'] ) );
			}
		}
		return $roles;
	}

	/**
	 * Effects: anim / interact lists of { trigger, effect, params } and static looks.
	 *
	 * @param array<string,mixed> $raw Raw effects.
	 * @return array<string,mixed>
	 */
	private static function clean_effects( array $raw ): array {
		$out = array();
		foreach ( array( 'anim', 'interact' ) as $parts_list ) {
			foreach ( array_slice( (array) ( $raw[ $parts_list ] ?? array() ), 0, 8 ) as $item ) {
				if ( ! is_array( $item ) || ! is_string( $item['effect'] ?? null ) || ! preg_match( '/^[a-z]+\.[a-z0-9-]+$/', $item['effect'] ) ) {
					continue;
				}
				$entry = array(
					'trigger' => is_string( $item['trigger'] ?? null ) ? $item['trigger'] : 'inview',
					'effect'  => $item['effect'],
					'params'  => is_array( $item['params'] ?? null ) ? $item['params'] : array(),
				);
				// Timeline presets keep the timeline of the entrance (parts: timeline).
				if ( is_array( $item['timeline'] ?? null ) ) {
					$entry['timeline'] = $item['timeline'];
				}
				$out[ $parts_list ][] = self::clean_tree( $entry, 0 );
			}
		}
		if ( isset( $raw['static'] ) && is_array( $raw['static'] ) ) {
			$out['static'] = self::clean_tree( $raw['static'], 0 );
		}
		return $out;
	}

	/**
	 * A user preset as stored.
	 *
	 * @param \WP_Post $post Post.
	 * @return array<string,mixed>
	 */
	private static function from_post( \WP_Post $post ): array {
		$data = json_decode( (string) $post->post_content, true );
		$data = is_array( $data ) ? $data : array();
		return array_merge(
			$data,
			array(
				'id'       => 'user.' . $post->ID,
				'postId'   => $post->ID,
				'name'     => $post->post_title,
				'source'   => 'user',
				'author'   => (int) $post->post_author,
				'canEdit'  => current_user_can( 'edit_neco_preset', $post->ID ),
				'modified' => mysql_to_rfc3339( $post->post_modified_gmt ),
			)
		);
	}

	/**
	 * Register the REST routes.
	 */
	public function register_routes(): void {
		$id = array(
			'id' => array(
				'type'     => 'integer',
				'required' => true,
				'minimum'  => 1,
			),
		);
		$this->route( '/presets', WP_REST_Server::READABLE, array( $this, 'index' ), $this->require_cap( 'edit_posts' ) );
		$this->route(
			'/presets',
			WP_REST_Server::CREATABLE,
			array( $this, 'create' ),
			$this->require_cap( self::CAP ),
			array(
				'preset' => array(
					'type'     => 'object',
					'required' => true,
				),
			)
		);
		$this->route( '/presets/(?P<id>\d+)', WP_REST_Server::READABLE, array( $this, 'show' ), array( $this, 'can_read' ), $id );
		$this->route(
			'/presets/(?P<id>\d+)',
			WP_REST_Server::EDITABLE,
			array( $this, 'update' ),
			array( $this, 'can_edit' ),
			array(
				'preset' => array(
					'type'     => 'object',
					'required' => true,
				),
			)
		);
		$this->route( '/presets/(?P<id>\d+)', WP_REST_Server::DELETABLE, array( $this, 'delete' ), array( $this, 'can_edit' ), $id );
	}

	/**
	 * Permission: read one preset.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function can_read( WP_REST_Request $request ) {
		return current_user_can( 'read_neco_preset', (int) $request['id'] ) ? true : new WP_Error( 'neco_forbidden', __( 'この操作を行う権限がありません。', 'wp-neco' ), array( 'status' => rest_authorization_required_code() ) );
	}

	/**
	 * Permission: change one preset (author, or the preset capability).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function can_edit( WP_REST_Request $request ) {
		return current_user_can( 'edit_neco_preset', (int) $request['id'] ) ? true : new WP_Error( 'neco_forbidden', __( 'この操作を行う権限がありません。', 'wp-neco' ), array( 'status' => rest_authorization_required_code() ) );
	}

	/**
	 * All presets for the editor: bundled first, then user presets.
	 *
	 * @return array<string,mixed>
	 */
	public function index(): array {
		$posts = get_posts(
			array(
				'post_type'      => self::POST_TYPE,
				'post_status'    => 'publish',
				'posts_per_page' => 500, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- Bounded shared administration catalogue.
				'orderby'        => 'title',
				'order'          => 'ASC',
			)
		);
		return array(
			'canManage' => current_user_can( self::CAP ),
			'presets'   => array_merge( self::bundled(), array_map( array( self::class, 'from_post' ), $posts ) ),
		);
	}

	/**
	 * One user preset.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function show( WP_REST_Request $request ) {
		$post = get_post( (int) $request['id'] );
		return $post && self::POST_TYPE === $post->post_type ? self::from_post( $post ) : new WP_Error( 'neco_not_found', __( 'プリセットが見つかりません。', 'wp-neco' ), array( 'status' => 404 ) );
	}

	/**
	 * Save a new user preset.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function create( WP_REST_Request $request ) {
		$preset = self::sanitize( $request['preset'] );
		if ( is_wp_error( $preset ) ) {
			return $preset;
		}
		if ( 'site' === $preset['kind'] && ! current_user_can( 'edit_theme_options' ) ) {
			return new WP_Error( 'neco_forbidden', __( 'サイトのデザインを保存する権限がありません。', 'wp-neco' ), array( 'status' => rest_authorization_required_code() ) );
		}
		$id = wp_insert_post(
			array(
				'post_type'    => self::POST_TYPE,
				'post_status'  => 'publish',
				'post_title'   => $preset['name'],
				'post_content' => wp_slash( (string) wp_json_encode( $preset, JSON_UNESCAPED_UNICODE ) ),
				'post_author'  => get_current_user_id(),
			),
			true
		);
		if ( is_wp_error( $id ) ) {
			return $id;
		}
		update_post_meta( (int) $id, '_neco_preset_kind', $preset['kind'] );
		return self::from_post( get_post( (int) $id ) );
	}

	/**
	 * Replace a user preset.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function update( WP_REST_Request $request ) {
		$preset = self::sanitize( $request['preset'] );
		if ( is_wp_error( $preset ) ) {
			return $preset;
		}
		if ( 'site' === $preset['kind'] && ! current_user_can( 'edit_theme_options' ) ) {
			return new WP_Error( 'neco_forbidden', __( 'サイトのデザインを保存する権限がありません。', 'wp-neco' ), array( 'status' => rest_authorization_required_code() ) );
		}
		$result = wp_update_post(
			array(
				'ID'           => (int) $request['id'],
				'post_title'   => $preset['name'],
				'post_content' => wp_slash( (string) wp_json_encode( $preset, JSON_UNESCAPED_UNICODE ) ),
			),
			true
		);
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		update_post_meta( (int) $request['id'], '_neco_preset_kind', $preset['kind'] );
		return self::from_post( get_post( (int) $request['id'] ) );
	}

	/**
	 * Delete a user preset.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>
	 */
	public function delete( WP_REST_Request $request ): array {
		wp_delete_post( (int) $request['id'], true );
		return array( 'deleted' => true );
	}
}
