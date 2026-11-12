<?php
/**
 * Code module — CSSツール (design §7.1.8, D-21).
 *
 * - Page CSS: post meta `_neco_page_css`, edited in the document sidebar
 *   ("このページのCSS"). The last 20 versions are kept in `_neco_page_css_history`.
 * - Element CSS: block attribute `necoCss`, edited in the block's advanced settings
 *   ("このブロックのCSS"). "&" means the block itself.
 * - Both need `neco_edit_custom_css` (administrators by default). Saves by other users can
 *   not add or change element CSS (the stored value is kept), and the meta is not writable.
 * - The CSS is checked when saved (CustomCss) and again when printed.
 * - Editor helpers (CodeMirror from WordPress, flex / gradient generators, colour picker,
 *   number wheel, class / id list, writing values from the inspector) are in the editor script.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Code;

use WPNeco\Core\Module as BaseModule;
use WPNeco\Core\Style\StableId;

defined( 'ABSPATH' ) || exit;

/**
 * Code module — CSSツール.
 */
final class Module extends BaseModule {

	public const CAP          = 'neco_edit_custom_css';
	public const META         = '_neco_page_css';
	public const HISTORY_META = '_neco_page_css_history';
	public const HISTORY_MAX  = 20;
	public const HANDLE       = 'neco-code-editor';

	/**
	 * Collected element CSS for the current request.
	 *
	 * @var array<string,string> necoId => scoped CSS.
	 */
	private array $element_css = array();

	/**
	 * Register the module’s features.
	 */
	public function register(): void {
		add_action( 'init', array( $this, 'register_meta' ) );
		add_filter( 'register_block_type_args', array( self::class, 'add_attribute' ), 10, 1 );
	}

	/**
	 * Attach the module’s runtime hooks.
	 */
	public function boot(): void {
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		add_filter( 'wp_insert_post_data', array( $this, 'guard_element_css' ), 20, 2 );
		add_filter( 'render_block', array( $this, 'collect_element_css' ), 11, 2 );
		add_action( 'wp_head', array( $this, 'print_head' ), 99 );
		add_action( 'wp_footer', array( $this, 'print_footer' ), 5 );
		add_action( 'updated_post_meta', array( $this, 'record_history' ), 10, 4 );
		add_action( 'added_post_meta', array( $this, 'record_history' ), 10, 4 );
		add_filter( 'update_post_metadata', array( $this, 'refuse_invalid' ), 10, 4 );
		if ( is_admin() ) {
			add_action( 'admin_menu', array( $this, 'menu' ), 20 );
			add_action( 'admin_post_neco_code_settings', array( $this, 'save_settings' ) );
		}
		add_filter( 'add_post_metadata', array( $this, 'refuse_invalid' ), 10, 4 );
	}

	/**
	 * Hosts allowed in url() besides the site itself (setting "code.allowedHosts").
	 *
	 * @return string[]
	 */
	public static function allowed_hosts(): array {
		$site  = get_option( 'neco_site', array() );
		$hosts = is_array( $site ) ? ( $site['code']['allowedHosts'] ?? array() ) : array();
		return array_values( array_filter( array_map( 'strval', (array) $hosts ), static fn( $host ) => (bool) preg_match( '/^[a-z0-9.-]+$/i', $host ) ) );
	}

	/**
	 * Every block accepts element CSS (kept when the module is off; printed only while on).
	 *
	 * @param array<string,mixed> $args Block type arguments.
	 * @return array<string,mixed>
	 */
	public static function add_attribute( array $args ): array {
		if ( ! isset( $args['attributes'] ) || ! is_array( $args['attributes'] ) ) {
			$args['attributes'] = array();
		}
		if ( ! isset( $args['attributes']['necoCss'] ) ) {
			$args['attributes']['necoCss'] = array( 'type' => 'string' );
		}
		return $args;
	}

	/**
	 * Page CSS and its history as post meta.
	 */
	public function register_meta(): void {
		$auth = static function ( $allowed, $meta_key, $post_id ): bool {
			unset( $allowed, $meta_key );
			return current_user_can( self::CAP ) && current_user_can( 'edit_post', (int) $post_id );
		};
		foreach ( get_post_types( array( 'show_in_rest' => true ) ) as $type ) {
			if ( ! post_type_supports( $type, 'editor' ) ) {
				continue;
			}
			add_filter( 'rest_pre_insert_' . $type, array( $this, 'prepare_rest_save' ), 10, 2 );
			register_post_meta(
				$type,
				self::META,
				array(
					'type'              => 'string',
					'single'            => true,
					'default'           => '',
					'show_in_rest'      => true,
					'auth_callback'     => $auth,
					'sanitize_callback' => array( self::class, 'sanitize_page_css' ),
				)
			);
			register_post_meta(
				$type,
				self::HISTORY_META,
				array(
					'type'          => 'array',
					'single'        => true,
					'default'       => array(),
					'auth_callback' => static fn() => false, // Written by record_history() only.
					'show_in_rest'  => array(
						'schema' => array(
							'type'  => 'array',
							'items' => array(
								'type'       => 'object',
								'properties' => array(
									'time' => array( 'type' => 'integer' ),
									'user' => array( 'type' => 'string' ),
									'css'  => array( 'type' => 'string' ),
								),
							),
						),
					),
				)
			);
		}
	}

	/**
	 * Omit unchanged read-only meta from editor round trips; refuse actual changes.
	 *
	 * @param \stdClass|\WP_Error $prepared Prepared post.
	 * @param \WP_REST_Request    $request REST request.
	 * @return \stdClass|\WP_Error
	 */
	public function prepare_rest_save( $prepared, \WP_REST_Request $request ) {
		$meta = $request->get_param( 'meta' );
		if ( ! is_array( $meta ) ) {
			return $prepared;
		}
		$readonly = array( self::HISTORY_META );
		if ( ! current_user_can( self::CAP ) ) {
			$readonly[] = self::META;
		}
		foreach ( $readonly as $key ) {
			if ( ! array_key_exists( $key, $meta ) ) {
				continue;
			}
			$old  = get_post_meta( (int) $request['id'], $key, true );
			$same = self::HISTORY_META === $key ? (array) $old === (array) $meta[ $key ] : (string) $old === (string) $meta[ $key ];
			if ( ! $same ) {
				return new \WP_Error( 'neco_readonly_meta', __( '読み取り専用の CSS 設定・履歴は変更できません。', 'wp-neco' ), array( 'status' => 403 ) );
			}
			unset( $meta[ $key ] );
		}
		$request->set_param( 'meta', $meta );
		return $prepared;
	}

	/**
	 * Normalize line endings of the page CSS.
	 *
	 * @param mixed $value New value.
	 */
	public static function sanitize_page_css( $value ): string {
		return is_string( $value ) ? str_replace( "\r\n", "\n", $value ) : '';
	}

	/**
	 * Page CSS that fails the checks is not saved: the update is refused and the previous
	 * value stays (the editor shows the reasons before saving).
	 *
	 * @param null|bool $check    Short-circuit value.
	 * @param int       $post_id  Post id.
	 * @param string    $meta_key Meta key.
	 * @param mixed     $value    New value.
	 * @return null|bool
	 */
	public function refuse_invalid( $check, $post_id, $meta_key, $value ) {
		unset( $post_id );
		if ( self::META !== $meta_key || ! is_string( $value ) || '' === trim( $value ) ) {
			return $check;
		}
		return CustomCss::problems( $value, self::allowed_hosts() ) ? false : $check;
	}

	/**
	 * Keep the last versions of the page CSS.
	 *
	 * @param int    $meta_id  Meta id.
	 * @param int    $post_id  Post id.
	 * @param string $meta_key Meta key.
	 * @param mixed  $value    Saved value.
	 */
	public function record_history( $meta_id, $post_id, $meta_key, $value ): void {
		unset( $meta_id );
		if ( self::META !== $meta_key ) {
			return;
		}
		$history = get_post_meta( (int) $post_id, self::HISTORY_META, true );
		$history = is_array( $history ) ? $history : array();
		$last    = end( $history );
		if ( is_array( $last ) && ( $last['css'] ?? null ) === $value ) {
			return;
		}
		$user      = wp_get_current_user();
		$history[] = array(
			'time' => time(),
			'user' => $user && $user->exists() ? $user->display_name : '',
			'css'  => (string) $value,
		);
		update_post_meta( (int) $post_id, self::HISTORY_META, array_slice( $history, -self::HISTORY_MAX ) );
	}

	/**
	 * Saves by users without the CSS capability keep the stored element CSS; CSS that fails
	 * the checks is not saved either.
	 *
	 * @param array<string,mixed> $data    Slashed post data.
	 * @param array<string,mixed> $postarr Post data passed in.
	 * @return array<string,mixed>
	 */
	public function guard_element_css( array $data, array $postarr ): array {
		$content = wp_unslash( (string) ( $data['post_content'] ?? '' ) );
		if ( false === strpos( $content, '"necoCss"' ) && empty( $postarr['ID'] ) ) {
			return $data;
		}
		$stored_id = 'revision' === ( $data['post_type'] ?? '' ) ? (int) ( $data['post_parent'] ?? 0 ) : (int) ( $postarr['ID'] ?? 0 );
		$stored    = $stored_id ? get_post( $stored_id ) : null;
		$previous  = $stored ? self::css_by_id( parse_blocks( (string) $stored->post_content ) ) : array();
		$can       = current_user_can( self::CAP );
		if ( false === strpos( $content, '"necoCss"' ) && ( $can || ! $previous ) ) {
			return $data;
		}
		$changed = false;
		$blocks  = self::filter_blocks( parse_blocks( $content ), $previous, $can, $changed );
		if ( $changed ) {
			$data['post_content'] = wp_slash( serialize_blocks( $blocks ) );
		}
		return $data;
	}

	/**
	 * Element CSS of stored blocks, by necoId.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @return array<string,string>
	 */
	private static function css_by_id( array $blocks ): array {
		$out = array();
		foreach ( $blocks as $block ) {
			$id = StableId::from_attrs( $block['attrs'] ?? array() );
			if ( '' !== $id && isset( $block['attrs']['necoCss'] ) && is_string( $block['attrs']['necoCss'] ) ) {
				$out[ $id ] = $block['attrs']['necoCss'];
			}
			$out += self::css_by_id( (array) ( $block['innerBlocks'] ?? array() ) );
		}
		return $out;
	}

	/**
	 * Restore or drop element CSS the current user may not save.
	 *
	 * @param array<int,array<string,mixed>> $blocks   Parsed blocks.
	 * @param array<string,string>           $previous Stored CSS by necoId.
	 * @param bool                           $can      Whether the user has the CSS capability.
	 * @param bool                           $changed  Set when something was changed.
	 * @return array<int,array<string,mixed>>
	 */
	private static function filter_blocks( array $blocks, array $previous, bool $can, bool &$changed ): array {
		foreach ( $blocks as $index => $block ) {
			$attrs = (array) ( $block['attrs'] ?? array() );
			$id    = StableId::from_attrs( $attrs );
			$css   = isset( $attrs['necoCss'] ) && is_string( $attrs['necoCss'] ) ? $attrs['necoCss'] : null;
			$old   = '' !== $id ? ( $previous[ $id ] ?? null ) : null;
			$next  = $css;
			if ( ! $can ) {
				$next = $old; // Others keep what was stored.
			} elseif ( null !== $css && ( '' === $id || CustomCss::problems( $css, self::allowed_hosts() ) ) ) {
				$next = $old;
			}
			if ( $next !== $css ) {
				if ( null === $next ) {
					unset( $attrs['necoCss'] );
				} else {
					$attrs['necoCss'] = $next;
				}
				$blocks[ $index ]['attrs'] = $attrs;
				$changed                   = true;
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$blocks[ $index ]['innerBlocks'] = self::filter_blocks( $block['innerBlocks'], $previous, $can, $changed );
			}
		}
		return $blocks;
	}

	/**
	 * Collect element CSS while blocks render.
	 *
	 * @param string              $html  Rendered block.
	 * @param array<string,mixed> $block Parsed block.
	 */
	public function collect_element_css( $html, array $block ): string {
		$css = $block['attrs']['necoCss'] ?? '';
		$id  = StableId::from_attrs( $block['attrs'] ?? array() );
		if ( ! is_string( $css ) || '' === trim( $css ) || '' === $id || CustomCss::problems( $css, self::allowed_hosts() ) ) {
			return (string) $html;
		}
		// Blocks rendered after the head are printed in the footer (print_footer).
		$this->element_css[ $id ] = CustomCss::scope( $css, StableId::selector( $id ) );
		return (string) $html;
	}

	/**
	 * Page CSS of the current singular page.
	 */
	private function page_css(): string {
		if ( ! is_singular() ) {
			return '';
		}
		$css = (string) get_post_meta( (int) get_queried_object_id(), self::META, true );
		return '' !== trim( $css ) && ! CustomCss::problems( $css, self::allowed_hosts() ) ? $css : '';
	}

	/**
	 * Print the collected CSS in a style element.
	 *
	 * @param string $id  Element id.
	 * @param string $css CSS (already checked).
	 */
	private static function print_style( string $id, string $css ): void {
		if ( '' === trim( $css ) ) {
			return;
		}
		// The checks refuse "</style"; strip any "<" left as a last guard.
		printf( "<style id=\"%s\">\n%s\n</style>\n", esc_attr( $id ), str_replace( '<', '\3C ', $css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- checked CSS.
	}

	/**
	 * Element CSS of blocks rendered so far, then the page CSS (it may override them).
	 */
	public function print_head(): void {
		self::print_style( 'neco-element-css', implode( "\n", $this->element_css ) );
		$this->element_css = array();
		self::print_style( 'neco-page-css', $this->page_css() );
	}

	/**
	 * Element CSS of blocks rendered after the head.
	 */
	public function print_footer(): void {
		self::print_style( 'neco-element-css-late', implode( "\n", $this->element_css ) );
		$this->element_css = array();
	}

	/**
	 * "WP-NECO → CSSツール": hosts allowed in url().
	 */
	public function menu(): void {
		add_submenu_page( \WPNeco\Core\Admin\AdminPage::SLUG, __( 'CSSツール', 'wp-neco' ), __( 'CSSツール', 'wp-neco' ), 'neco_manage_settings', 'wp-neco-code', array( $this, 'render_settings' ) );
	}

	/**
	 * Save the allowed hosts.
	 */
	public function save_settings(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_code_settings' );
		$raw   = isset( $_POST['hosts'] ) ? sanitize_textarea_field( wp_unslash( $_POST['hosts'] ) ) : '';
		$hosts = array();
		foreach ( preg_split( '/[\s,]+/', strtolower( $raw ) ) as $host ) {
			$host = preg_replace( '#^https?://#', '', trim( (string) $host ) );
			$host = trim( (string) strtok( (string) $host, '/' ) );
			if ( '' !== $host && preg_match( '/^[a-z0-9-]+(\.[a-z0-9-]+)+$/', $host ) ) {
				$hosts[] = $host;
			}
		}
		$site                         = get_option( 'neco_site', array() );
		$site                         = is_array( $site ) ? $site : array();
		$site['code']['allowedHosts'] = array_values( array_unique( array_slice( $hosts, 0, 20 ) ) );
		$site['schema']               = 1;
		update_option( 'neco_site', $site, true );
		wp_safe_redirect(
			add_query_arg(
				array(
					'page'       => 'wp-neco-code',
					'neco_saved' => '1',
				),
				admin_url( 'admin.php' )
			)
		);
		exit;
	}

	/**
	 * Settings screen.
	 */
	public function render_settings(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			return;
		}
		echo '<div class="wrap"><h1>' . esc_html__( 'CSSツール', 'wp-neco' ) . '</h1>';
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- display-only flag.
		if ( isset( $_GET['neco_saved'] ) ) {
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		echo '<p>' . esc_html__( 'ページCSS・要素CSSの url() で読み込めるのは、このサイトのファイルだけです。画像やフォントを置いている別のドメインを使う場合は、ここに追加してください（1行に1つ、最大20件）。@import はいつでも使えません。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_code_settings' );
		echo '<input type="hidden" name="action" value="neco_code_settings">';
		echo '<textarea name="hosts" rows="6" class="large-text code" placeholder="cdn.example.com">' . esc_textarea( implode( "\n", self::allowed_hosts() ) ) . '</textarea>';
		submit_button();
		echo '</form></div>';
	}

	/**
	 * Editor script: page CSS panel, element CSS panel and the helpers.
	 */
	public function enqueue_editor(): void {
		if ( ! current_user_can( self::CAP ) ) {
			return;
		}
		$asset_file = NECO_DIR . 'build/code-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$settings = wp_enqueue_code_editor(
			array(
				'type'       => 'text/css',
				'codemirror' => array(
					'lint'           => true,
					'lineNumbers'    => true,
					'lineWrapping'   => true,
					'indentWithTabs' => true,
				),
			)
		);
		$asset    = require $asset_file;
		wp_enqueue_script( self::HANDLE, NECO_URL . 'build/code-editor.js', array_merge( $asset['dependencies'] ?? array(), array( 'code-editor' ) ), $asset['version'] ?? NECO_VERSION, true );
		if ( is_readable( NECO_DIR . 'build/code-editor.css' ) ) {
			wp_enqueue_style( self::HANDLE, NECO_URL . 'build/code-editor.css', array( 'wp-components', 'code-editor' ), $asset['version'] ?? NECO_VERSION );
		}
		wp_set_script_translations( self::HANDLE, 'wp-neco', NECO_DIR . 'languages' );
		wp_add_inline_script(
			self::HANDLE,
			'window.necoCode = ' . wp_json_encode(
				array(
					'codeMirror'   => false === $settings ? null : $settings,
					'allowedHosts' => self::allowed_hosts(),
					'siteHost'     => (string) wp_parse_url( home_url(), PHP_URL_HOST ),
					'historyMax'   => self::HISTORY_MAX,
				)
			) . ';',
			'before'
		);
	}
}
