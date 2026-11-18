<?php
/**
 * Studio module — 編集体験 (design §7.1).
 *
 * M1: settings search (sidebar + command palette), settings related to the selected block,
 * a simple CSS inspector, drag adjustment, the three-row quick inserter, and
 * "🐾 この要素を調べる" on public pages (§7.1.2).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Studio;

use WPNeco\Core\Module as BaseModule;
use WPNeco\Core\Settings\Context;

defined( 'ABSPATH' ) || exit;

/**
 * Studio module — 編集体験 (design §7.1).
 */
final class Module extends BaseModule {

	public const EDITOR_HANDLE = 'neco-studio-editor';

	/** Default fixed blocks of the quick inserter's top row. */
	public const DEFAULT_FIXED = array( 'core/paragraph', 'core/heading', 'core/image', 'core/list' );

	/**
	 * Attach the module’s runtime hooks.
	 */
	public function boot(): void {
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		add_action( 'admin_bar_menu', array( $this, 'admin_bar' ), 90 );
		add_action( 'init', array( self::class, 'register_guide_meta' ) );
		add_action( 'init', array( self::class, 'register_lessons_meta' ) );
		add_action( 'wp_enqueue_scripts', array( $this, 'enqueue_pick' ) );
		( new Presets() )->hooks();
		( new DesignStudio( $this->plugin ) )->hooks();
		( new SiteBuilder() )->hooks();
		( new PartsStyle() )->hooks();
		if ( is_admin() ) {
			( new SettingsScreen() )->hooks();
		}
	}

	/**
	 * Where "この要素を調べる" can send the user from the current public page, or null when the
	 * user cannot edit anything shown here.
	 *
	 * @return array{postEditUrl:string,templateUrl:string,partUrl:string}|null
	 */
	private function pick_targets(): ?array {
		if ( is_admin() || ! is_admin_bar_showing() || ! is_user_logged_in() ) {
			return null;
		}
		$post_id   = is_singular() ? (int) get_queried_object_id() : 0;
		$can_post  = $post_id > 0 && current_user_can( 'edit_post', $post_id );
		$can_theme = current_user_can( 'edit_theme_options' );
		if ( ! $can_post && ! $can_theme ) {
			return null;
		}
		global $_wp_current_template_id;
		$editor = admin_url( 'site-editor.php' );
		return array(
			'postEditUrl' => $can_post ? (string) get_edit_post_link( $post_id, 'raw' ) : '',
			'templateUrl' => $can_theme && is_string( $_wp_current_template_id ) && '' !== $_wp_current_template_id
				? add_query_arg(
					array(
						'p'      => '/wp_template/' . $_wp_current_template_id,
						'canvas' => 'edit',
					),
					$editor
				)
				: '',
			// "{part}" is replaced with the part slug (header / footer) by the script.
			'partUrl'     => $can_theme ? add_query_arg(
				array(
					'p'      => '/wp_template_part/' . get_stylesheet() . '//{part}',
					'canvas' => 'edit',
				),
				$editor
			) : '',
		);
	}

	/**
	 * Add the Studio entry to the administration toolbar.
	 *
	 * @param \WP_Admin_Bar $bar WordPress admin bar.
	 */
	public function admin_bar( $bar ): void {
		if ( ! $this->pick_targets() ) {
			return;
		}
		$bar->add_node(
			array(
				'id'    => 'neco-inspect',
				'title' => '🐾 ' . esc_html__( 'この要素を調べる', 'wp-neco' ),
				'href'  => '#',
				'meta'  => array(
					'class' => 'neco-inspect-toggle',
					'title' => __( 'ページ上の要素をクリックすると、その要素を編集する画面を開きます。', 'wp-neco' ),
				),
			)
		);
	}

	/**
	 * Small front-end script for the pick mode; only for users who can edit the page.
	 */
	public function enqueue_pick(): void {
		$targets = $this->pick_targets();
		if ( ! $targets ) {
			return;
		}
		wp_enqueue_script(
			'neco-studio-pick',
			$this->url() . 'assets/pick.js',
			array(),
			NECO_VERSION,
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);
		wp_enqueue_style( 'neco-studio-pick', $this->url() . 'assets/pick.css', array(), NECO_VERSION );
		wp_add_inline_script(
			'neco-studio-pick',
			'window.necoPick = ' . wp_json_encode(
				$targets + array(
					'hint'    => __( '調べる要素をクリックしてください（Esc で終了）', 'wp-neco' ),
					'nothing' => __( 'この要素を編集できる画面が見つかりません。', 'wp-neco' ),
				),
				JSON_HEX_TAG | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
			) . ';',
			'before'
		);
	}

	/**
	 * Return the four configured quick inserter block names.
	 *
	 * @return string[]
	 */
	public static function fixed_blocks(): array {
		$site  = get_option( 'neco_site', array() );
		$saved = is_array( $site ) ? ( $site['studio']['quickInserter']['fixed'] ?? null ) : null;
		if ( ! is_array( $saved ) ) {
			return self::DEFAULT_FIXED;
		}
		return array_values(
			array_slice(
				array_filter( $saved, static fn( $name ) => is_string( $name ) && preg_match( '#^[a-z0-9-]+/[a-z0-9-]+(?:/[a-z0-9-]+)?$#', $name ) ),
				0,
				4
			)
		);
	}

	/**
	 * Enqueue the block editor assets.
	 */
	public function enqueue_editor(): void {
		$asset_file = NECO_DIR . 'build/studio-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( self::EDITOR_HANDLE, NECO_URL . 'build/studio-editor.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		if ( is_readable( NECO_DIR . 'build/studio-editor.css' ) ) {
			wp_enqueue_style( self::EDITOR_HANDLE, NECO_URL . 'build/studio-editor.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
		}
		wp_set_script_translations( self::EDITOR_HANDLE, 'wp-neco', NECO_DIR . 'languages' );

		$registry = $this->plugin->registry();
		$resolver = $this->plugin->resolver();
		$site     = array();
		foreach ( $registry->all() as $id => $definition ) {
			if ( in_array( 'site', $definition['scopes'], true ) ) {
				$resolved    = $resolver->resolve( $id, new Context() );
				$site[ $id ] = $resolved ? array(
					'value' => $resolved['value'],
					'layer' => $resolved['layer'],
				) : null;
			}
		}

		$data = array(
			'settings'        => array_values( $registry->all() ),
			'site'            => $site,
			'canManageSite'   => current_user_can( 'neco_manage_settings' ),
			'canEditDesign'   => current_user_can( 'neco_edit_site_design' ),
			'theme'           => get_stylesheet(),
			'siteEditorUrl'   => admin_url( 'site-editor.php' ),
			'designStudioUrl' => current_user_can( 'neco_edit_site_design' ) ? admin_url( 'admin.php?page=' . DesignStudio::PAGE ) : '',
			'guides'          => self::guides(),
			'quickInserter'   => array(
				'enabled' => (bool) ( $site['studio.quickInserter.enabled']['value'] ?? true ),
				'fixed'   => self::fixed_blocks(),
				'presets' => (bool) ( $site['studio.quickInserter.presets']['value'] ?? false ),
			),
		);
		wp_add_inline_script( self::EDITOR_HANDLE, 'window.necoStudio = ' . wp_json_encode( $data, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE ) . ';', 'before' );
	}

	/**
	 * Per-user guide state (tour seen, cat shown, finished tasks), editable by the user only.
	 */
	public static function register_guide_meta(): void {
		register_meta(
			'user',
			'neco_guide',
			array(
				'type'              => 'object',
				'single'            => true,
				'default'           => array(),
				'sanitize_callback' => static function ( $value ): array {
					$value = is_array( $value ) ? $value : array();
					return array(
						'tour'  => sanitize_key( (string) ( $value['tour'] ?? '' ) ),
						'cat'   => ! isset( $value['cat'] ) || ! empty( $value['cat'] ),
						'tasks' => array_values( array_slice( array_filter( array_map( 'sanitize_key', (array) ( $value['tasks'] ?? array() ) ) ), 0, 100 ) ),
					);
				},
				'auth_callback'     => static fn( $allowed, $key, $user_id ): bool => get_current_user_id() === (int) $user_id,
				'show_in_rest'      => array(
					'schema' => array(
						'type'       => 'object',
						'properties' => array(
							'tour'  => array( 'type' => 'string' ),
							'cat'   => array( 'type' => 'boolean' ),
							'tasks' => array(
								'type'  => 'array',
								'items' => array( 'type' => 'string' ),
							),
						),
					),
				),
			)
		);
	}

	/**
	 * Lesson progress per user (presentation release §4): lesson id → seen / used.
	 */
	public static function register_lessons_meta(): void {
		$ids = array( 'group', 'order', 'action', 'device' );
		register_meta(
			'user',
			'neco_lessons',
			array(
				'type'              => 'object',
				'single'            => true,
				'default'           => array(),
				'sanitize_callback' => static function ( $value ) use ( $ids ): array {
					$out = array();
					foreach ( $ids as $id ) {
						$state = is_array( $value ) ? (string) ( $value[ $id ] ?? '' ) : '';
						if ( in_array( $state, array( 'seen', 'used' ), true ) ) {
							$out[ $id ] = $state;
						}
					}
					return $out;
				},
				'auth_callback'     => static fn( $allowed, $key, $user_id ): bool => get_current_user_id() === (int) $user_id,
				'show_in_rest'      => array(
					'schema' => array(
						'type'                 => 'object',
						'properties'           => array_fill_keys(
							$ids,
							array(
								'type' => 'string',
								'enum' => array( 'seen', 'used' ),
							)
						),
						'additionalProperties' => false,
					),
				),
			)
		);
	}

	/**
	 * Guide data (design §7.1.9): data/guides/*.json and the user's progress.
	 *
	 * @return array<string,mixed>
	 */
	public static function guides(): array {
		$read  = static function ( string $name ): array {
			$file = NECO_DIR . 'data/guides/' . $name . '.json';
			$data = is_readable( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
			return is_array( $data ) ? $data : array();
		};
		$state = get_user_meta( get_current_user_id(), 'neco_guide', true );
		return array(
			'tour'  => $read( 'tour' ),
			'tasks' => $read( 'blocks' )['tasks'] ?? array(),
			'help'  => (object) ( $read( 'help' )['settings'] ?? array() ),
			'state' => is_array( $state ) ? $state : (object) array(),
		);
	}
}
