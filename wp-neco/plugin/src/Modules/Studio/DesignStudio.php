<?php
/**
 * "WP-NECO → デザインスタジオ" (design S2 / C1, decision 2026-11-12: an independent admin screen).
 *
 * One screen for the site design: settings on the left (色・文字・形と余白・ボタンと部品・
 * ヘッダーとフッター・動き・ほかの設定), the public site in a live preview on the right. Changes
 * stay in a draft (Changeset) until published; the preview can switch page types, devices,
 * style variations, the visitor's login state and the language.
 *
 * The settings shown are the registry definitions that have a "studio" place (design S2 /
 * C6), so the settings search, "要素から設定へ" and the studio share one list.
 *
 * REST (namespace neco/v1, capability neco_edit_site_design):
 *   GET    /studio          fields, tokens, current values, draft, preview pages
 *   POST   /studio/draft    { changes } → saves the draft
 *   DELETE /studio/draft    throws the draft away
 *   POST   /studio/publish  { at? } → publish now or at a time
 *   POST   /studio/share    { days } → time-limited preview link
 *   DELETE /studio/share    stops the link
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Studio;

use WPNeco\Core\Admin\AdminPage;
use WPNeco\Core\I18n\Languages;
use WPNeco\Plugin;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Design studio screen and REST API.
 */
final class DesignStudio {

	public const PAGE   = 'neco-design-studio';
	public const HANDLE = 'neco-design-studio';

	/** Sections in the order shown. */
	private const SECTIONS = array(
		'brand'    => 'ブランドキット',
		'color'    => '色',
		'type'     => '文字',
		'shape'    => '形と余白',
		'button'   => 'ボタンと部品',
		'header'   => 'ヘッダーとフッター',
		'motion'   => '動き',
		'advanced' => 'ほかの設定',
	);

	/**
	 * Drafts.
	 *
	 * @var Changeset
	 */
	private Changeset $changesets;

	/**
	 * Initialize.
	 *
	 * @param Plugin $plugin Plugin.
	 */
	public function __construct( Plugin $plugin ) {
		$this->changesets = new Changeset( $plugin->registry(), $plugin->store() );
	}

	/**
	 * Attach hooks.
	 */
	public function hooks(): void {
		$this->changesets->hooks();
		add_action( 'admin_menu', array( $this, 'menu' ), 15 );
		add_action( 'rest_api_init', array( $this, 'routes' ) );
	}

	/**
	 * Menu entry, right after the module list.
	 */
	public function menu(): void {
		$hook = add_submenu_page(
			AdminPage::SLUG,
			__( 'デザインスタジオ', 'wp-neco' ),
			__( 'デザインスタジオ', 'wp-neco' ),
			Changeset::CAP,
			self::PAGE,
			array( $this, 'render' ),
			1
		);
		if ( $hook ) {
			add_action( 'load-' . $hook, array( $this, 'enqueue' ) );
		}
	}

	/**
	 * Screen container (the React app fills it).
	 */
	public function render(): void {
		if ( ! current_user_can( Changeset::CAP ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		echo '<div class="wrap neco-studio-wrap"><h1 class="screen-reader-text">' . esc_html__( 'デザインスタジオ', 'wp-neco' ) . '</h1><div id="neco-design-studio"><p>' . esc_html__( '読み込み中…', 'wp-neco' ) . '</p></div></div>';
	}

	/**
	 * Script and data of the screen.
	 */
	public function enqueue(): void {
		add_action(
			'admin_enqueue_scripts',
			function (): void {
				$asset_file = NECO_DIR . 'build/design-studio.asset.php';
				if ( ! is_readable( $asset_file ) ) {
					return;
				}
				$asset = require $asset_file;
				wp_enqueue_script( self::HANDLE, NECO_URL . 'build/design-studio.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
				if ( is_readable( NECO_DIR . 'build/design-studio.css' ) ) {
					wp_enqueue_style( self::HANDLE, NECO_URL . 'build/design-studio.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
				}
				wp_enqueue_style( 'wp-components' );
				wp_set_script_translations( self::HANDLE, 'wp-neco', NECO_DIR . 'languages' );
				wp_add_inline_script(
					self::HANDLE,
					'window.necoDesignStudio = ' . wp_json_encode(
						array(
							'links' => $this->links(),
						),
						JSON_HEX_TAG | JSON_UNESCAPED_UNICODE
					) . ';',
					'before'
				);
			}
		);
	}

	/**
	 * Other WP-NECO and WordPress screens shown under "ほかの設定".
	 *
	 * @return array<int,array{label:string,url:string,description:string}>
	 */
	private function links(): array {
		$links = array(
			array(
				'label'       => __( 'サイトエディターのスタイル', 'wp-neco' ),
				'url'         => admin_url( 'site-editor.php?p=%2Fstyles' ),
				'description' => __( 'ここにない細かいスタイル（ブロックごとの既定の見た目など）を変更します。', 'wp-neco' ),
			),
			array(
				'label'       => __( 'ヘッダー・フッターの配置', 'wp-neco' ),
				'url'         => admin_url( 'admin.php?page=' . \WPNeco\Modules\Layout\PartsScreen::PAGE ),
				'description' => __( 'ヘッダー・フッターの中身の並びや、ページごとの切り替えを設定します。', 'wp-neco' ),
			),
		);
		if ( current_user_can( 'neco_manage_fonts' ) ) {
			$links[] = array(
				'label'       => __( 'フォント', 'wp-neco' ),
				'url'         => admin_url( 'admin.php?page=wp-neco-fonts' ),
				'description' => __( '書体を追加すると、「文字」の書体の候補に加わります。', 'wp-neco' ),
			);
		}
		if ( current_user_can( 'neco_manage_settings' ) ) {
			$links[] = array(
				'label'       => __( 'CSSツール', 'wp-neco' ),
				'url'         => admin_url( 'admin.php?page=wp-neco-code' ),
				'description' => __( 'サイト全体に CSS を追加します（上級者向け）。', 'wp-neco' ),
			);
			$links[] = array(
				'label'       => __( '編集の設定', 'wp-neco' ),
				'url'         => admin_url( 'admin.php?page=' . SettingsScreen::PAGE ),
				'description' => __( 'エディターのクイック挿入などを設定します。', 'wp-neco' ),
			);
		}
		$modules = Plugin::instance()->modules();
		$pages   = array(
			'wp-neco-code'                           => 'code',
			'wp-neco-fonts'                          => 'fonts',
			\WPNeco\Modules\Layout\PartsScreen::PAGE => 'layout',
		);
		return array_values(
			array_filter(
				$links,
				static function ( array $link ) use ( $modules, $pages ): bool {
					if ( str_contains( $link['url'], 'site-editor.php' ) && ! current_user_can( 'edit_theme_options' ) ) {
						return false;
					}
					foreach ( $pages as $page => $module ) {
						if ( str_contains( $link['url'], 'page=' . $page ) && ! $modules->is_enabled( $module ) ) {
							return false;
						}
					}
					return true;
				}
			)
		);
	}

	/* ------------------------------------------------------------------ REST */

	/**
	 * Register routes.
	 */
	public function routes(): void {
		$permission = static fn(): bool => current_user_can( Changeset::CAP );
		register_rest_route(
			'neco/v1',
			'/studio',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'show' ),
				'permission_callback' => $permission,
			)
		);
		register_rest_route(
			'neco/v1',
			'/studio/draft',
			array(
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'save' ),
					'permission_callback' => $permission,
					'args'                => array(
						'changes' => array(
							'type'     => 'object',
							'required' => true,
						),
					),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => array( $this, 'discard' ),
					'permission_callback' => $permission,
				),
			)
		);
		register_rest_route(
			'neco/v1',
			'/studio/publish',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'publish' ),
				'permission_callback' => $permission,
				'args'                => array(
					// Unix time; empty publishes now.
					'at' => array(
						'type'    => 'integer',
						'minimum' => 0,
					),
				),
			)
		);
		register_rest_route(
			'neco/v1',
			'/studio/share',
			array(
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'share' ),
					'permission_callback' => $permission,
					'args'                => array(
						'days' => array(
							'type'    => 'integer',
							'minimum' => 1,
							'maximum' => 14,
							'default' => 3,
						),
					),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => array( $this, 'unshare' ),
					'permission_callback' => $permission,
				),
			)
		);
	}

	/**
	 * Everything the screen needs.
	 *
	 * @return array<string,mixed>
	 */
	public function show(): array {
		$fields = array();
		foreach ( $this->changesets->fields() as $id => $definition ) {
			$fields[] = array(
				'id'          => $id,
				'label'       => $definition['label'],
				'description' => $definition['description'],
				'type'        => $definition['type'],
				'spec'        => (object) $definition['spec'],
				'studio'      => $definition['studio'],
				'synonyms'    => $definition['search']['synonyms'],
				'value'       => $this->changesets->current( $definition ),
				'editable'    => Changeset::can_edit( $definition ),
			);
		}
		$sections = array();
		foreach ( self::SECTIONS as $id => $label ) {
			$sections[] = array(
				'id'    => $id,
				// phpcs:ignore WordPress.WP.I18n.NonSingularStringLiteralText -- labels listed above.
				'label' => __( $label, 'wp-neco' ),
			);
		}
		return array(
			'sections'   => $sections,
			'fields'     => $fields,
			'tokens'     => $this->tokens(),
			'draft'      => $this->draft_data(),
			'pages'      => $this->pages(),
			'variants'   => $this->variants(),
			'languages'  => Languages::available() ? array_map(
				static fn( string $slug ): array => array( 'slug' => $slug ),
				Languages::slugs()
			) : array(),
			'canPublish' => current_user_can( Changeset::CAP ),
			'logo'       => $this->logo_url(),
			// Where related settings live, so the sections can point there.
			'elsewhere'  => array(
				'fonts'        => admin_url( 'admin.php?page=wp-neco-fonts#site-fonts' ),
				'headerStudio' => class_exists( \WPNeco\Modules\Layout\HeaderStudioSettings::class ) ? array(
					'header' => (bool) \WPNeco\Modules\Layout\HeaderStudioSettings::get()['header']['enabled'],
					'footer' => (bool) \WPNeco\Modules\Layout\HeaderStudioSettings::get()['footer']['enabled'],
					'url'    => admin_url( 'admin.php?page=' . \WPNeco\Modules\Layout\HeaderStudio::PAGE ),
				) : null,
			),
		);
	}

	/**
	 * Same-origin logo used by the brand colour sampler.
	 */
	private function logo_url(): string {
		$logo = get_option( 'site_logo' );
		$id   = $logo ? (int) $logo : (int) get_theme_mod( 'custom_logo' );
		$url  = wp_get_attachment_image_url( $id, 'medium' );
		return $url ? $url : get_site_icon_url( 256 );
	}

	/**
	 * Theme presets the controls offer (palette, fonts, sizes, spacing, radius).
	 *
	 * @return array<string,mixed>
	 */
	private function tokens(): array {
		$settings = function_exists( 'wp_get_global_settings' ) ? wp_get_global_settings() : array();
		$merge    = static function ( $presets ): array {
			if ( ! is_array( $presets ) ) {
				return array();
			}
			$out = array();
			foreach ( array( 'custom', 'theme', 'default' ) as $origin ) {
				foreach ( (array) ( $presets[ $origin ] ?? array() ) as $item ) {
					if ( is_array( $item ) && isset( $item['slug'] ) ) {
						$out[ $item['slug'] ] = $item;
					}
				}
			}
			return array_values( $out );
		};
		$radius   = array();
		foreach ( (array) ( $settings['custom']['radius'] ?? array() ) as $slug => $value ) {
			$radius[] = array(
				'slug'  => (string) $slug,
				'value' => (string) $value,
			);
		}
		return array(
			'palette' => array_map(
				static fn( array $item ): array => array(
					'slug'  => (string) $item['slug'],
					'name'  => (string) ( $item['name'] ?? $item['slug'] ),
					'color' => (string) ( $item['color'] ?? '' ),
				),
				$merge( $settings['color']['palette'] ?? array() )
			),
			'fonts'   => array_map(
				static fn( array $item ): array => array(
					'slug' => (string) $item['slug'],
					'name' => (string) ( $item['name'] ?? $item['slug'] ),
					'css'  => (string) ( $item['fontFamily'] ?? '' ),
				),
				$merge( $settings['typography']['fontFamilies'] ?? array() )
			),
			'sizes'   => array_map(
				static fn( array $item ): array => array(
					'slug' => (string) $item['slug'],
					'name' => (string) ( $item['name'] ?? $item['slug'] ),
					'size' => (string) ( $item['size'] ?? '' ),
				),
				$merge( $settings['typography']['fontSizes'] ?? array() )
			),
			'spacing' => array_map(
				static fn( array $item ): array => array(
					'slug' => (string) $item['slug'],
					'name' => (string) ( $item['name'] ?? $item['slug'] ),
					'size' => (string) ( $item['size'] ?? '' ),
				),
				$merge( $settings['spacing']['spacingSizes'] ?? array() )
			),
			'radius'  => $radius,
		);
	}

	/**
	 * Open draft for the screen.
	 *
	 * @return array<string,mixed>|null
	 */
	private function draft_data(): ?array {
		$post = $this->changesets->active();
		if ( ! $post ) {
			return null;
		}
		$expires = Changeset::share_expires( $post );
		return array(
			'id'           => $post->ID,
			'changes'      => (object) Changeset::changes( $post ),
			'modified'     => get_post_modified_time( 'U', true, $post ),
			'scheduled'    => Changeset::scheduled( $post ),
			'shareExpires' => $expires,
		);
	}

	/**
	 * Representative pages for the preview (design S2 / C4), per language when Polylang runs.
	 *
	 * @return array<string,array<string,string>>
	 */
	private function pages(): array {
		$latest  = static function ( string $type, array $extra = array() ): int {
			$posts = get_posts(
				array(
					'post_type'      => $type,
					'post_status'    => 'publish',
					'posts_per_page' => 1,
					'fields'         => 'ids',
					'no_found_rows'  => true,
				) + $extra
			);
			return $posts ? (int) $posts[0] : 0;
		};
		$front   = (int) get_option( 'page_on_front' );
		$post_id = $latest( 'post' );
		$page_id = $latest( 'page', $front ? array( 'post__not_in' => array( $front ) ) : array() );
		$blog    = (int) get_option( 'page_for_posts' );
		$term    = $post_id ? get_the_category( $post_id ) : array();

		$build = static function ( string $lang ) use ( $post_id, $page_id, $blog, $term ): array {
			$translate = static function ( int $id ) use ( $lang ): int {
				if ( '' === $lang || ! function_exists( 'pll_get_post' ) || ! $id ) {
					return $id;
				}
				$translated = pll_get_post( $id, $lang );
				return $translated ? (int) $translated : 0;
			};
			$home      = '' !== $lang && function_exists( 'pll_home_url' ) ? (string) pll_home_url( $lang ) : home_url( '/' );
			$out       = array( 'front' => $home );
			if ( $translate( $post_id ) ) {
				$out['post'] = (string) get_permalink( $translate( $post_id ) );
			}
			if ( $translate( $page_id ) ) {
				$out['page'] = (string) get_permalink( $translate( $page_id ) );
			}
			if ( $blog && $translate( $blog ) ) {
				$out['archive'] = (string) get_permalink( $translate( $blog ) );
			} elseif ( $term && ! is_wp_error( $term ) ) {
				$out['archive'] = (string) get_category_link( $term[0] );
			}
			$out['search']   = add_query_arg( 's', rawurlencode( __( 'サンプル', 'wp-neco' ) ), $home );
			$out['notFound'] = trailingslashit( $home ) . 'neco-preview-not-found-' . wp_generate_password( 6, false );
			return $out;
		};
		$pages = array( '' => $build( '' ) );
		foreach ( Languages::available() ? Languages::slugs() : array() as $slug ) {
			$pages[ $slug ] = $build( $slug );
		}
		return $pages;
	}

	/**
	 * Style variations of the theme, for "スタイルの見本" in the preview.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	private function variants(): array {
		if ( ! class_exists( '\WP_Theme_JSON_Resolver' ) ) {
			return array();
		}
		$out = array();
		foreach ( \WP_Theme_JSON_Resolver::get_style_variations() as $variation ) {
			$title = (string) ( $variation['title'] ?? '' );
			$slug  = sanitize_title( (string) ( $variation['slug'] ?? $title ) );
			if ( '' !== $slug ) {
				// Colours and typefaces of the variation, so the brand kit can mix them separately.
				$palette = array();
				$raw     = $variation['settings']['color']['palette'] ?? array();
				$raw     = isset( $raw['theme'] ) ? $raw['theme'] : $raw;
				foreach ( is_array( $raw ) ? $raw : array() as $entry ) {
					if ( is_array( $entry ) && isset( $entry['slug'], $entry['color'] ) ) {
						$palette[ (string) $entry['slug'] ] = (string) $entry['color'];
					}
				}
				$out[] = array(
					'slug'    => $slug,
					'title'   => '' !== $title ? $title : $slug,
					'palette' => (object) $palette,
					'body'    => (string) ( $variation['styles']['typography']['fontFamily'] ?? '' ),
					'heading' => (string) ( $variation['styles']['elements']['heading']['typography']['fontFamily'] ?? '' ),
					// Corner radius of the variation, for "形だけ使う".
					'radius'  => (object) array_map( 'strval', array_filter( (array) ( $variation['settings']['custom']['radius'] ?? array() ), 'is_scalar' ) ),
				);
			}
		}
		return $out;
	}

	/**
	 * Save the draft.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|\WP_Error
	 */
	public function save( WP_REST_Request $request ) {
		$fields   = $this->changesets->fields();
		$active   = $this->changesets->active();
		$existing = $active ? Changeset::changes( $active ) : array();
		$changes  = array();
		foreach ( (array) $request['changes'] as $id => $value ) {
			if ( ! isset( $fields[ $id ] ) ) {
				return new \WP_Error( 'neco_studio_value', __( '無効な設定項目があります。', 'wp-neco' ), array( 'status' => 400 ) );
			}
			$clean = Changeset::sanitize( $fields[ $id ], $value );
			if ( null === $clean ) {
				return new \WP_Error( 'neco_studio_value', __( '設定値を確認してください。', 'wp-neco' ), array( 'status' => 400 ) );
			}
			if ( ! Changeset::can_edit( $fields[ $id ] ) && ( ! array_key_exists( $id, $existing ) || $clean !== $existing[ $id ] ) ) {
				return new \WP_Error( 'neco_studio_forbidden', __( 'この項目を変更する権限がありません。', 'wp-neco' ), array( 'status' => 403 ) );
			}
			$changes[ $id ] = $clean;
		}
		// Editing an allowed field must not erase another editor's read-only options.
		foreach ( $existing as $id => $value ) {
			if ( isset( $fields[ $id ] ) && ! Changeset::can_edit( $fields[ $id ] ) ) {
				$changes[ $id ] = $value;
			}
		}
		$post = $this->changesets->save( $changes );
		if ( is_wp_error( $post ) ) {
			return $post;
		}
		return array( 'draft' => $this->draft_data() );
	}

	/**
	 * Throw the draft away.
	 *
	 * @return array<string,mixed>
	 */
	public function discard(): array {
		$this->changesets->discard();
		return array( 'draft' => null );
	}

	/**
	 * Publish now, or schedule.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|\WP_Error
	 */
	public function publish( WP_REST_Request $request ) {
		$post = $this->changesets->active();
		if ( ! $post ) {
			return new \WP_Error( 'neco_studio_empty', __( '公開する変更がありません。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$at = (int) ( $request['at'] ?? 0 );
		if ( $at && $at <= time() + 60 ) {
			return new \WP_Error( 'neco_studio_time', __( '予約日時は1分以上先を指定してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}

		if ( $at > time() + 60 ) {
			$changes = $this->changesets->publication_changes( $post );
			if ( is_wp_error( $changes ) ) {
				return $changes;
			}
			$result = Changeset::schedule( $post, $at );
			if ( is_wp_error( $result ) ) {
				return $result;
			}
			return array(
				'scheduled' => $at,
				'draft'     => $this->draft_data(),
			);
		}
		$result = $this->changesets->publish( $post );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		return $this->show();
	}

	/**
	 * Issue a shared preview link.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|\WP_Error
	 */
	public function share( WP_REST_Request $request ) {
		$post = $this->changesets->active();
		if ( ! $post ) {
			return new \WP_Error( 'neco_studio_empty', __( '先に下書きを保存してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$share = Changeset::share( $post, (int) $request['days'] );
		return array(
			'url'     => add_query_arg(
				array(
					'neco_studio' => $post->ID,
					'neco_share'  => $share['token'],
				),
				home_url( '/' )
			),
			'expires' => $share['expires'],
		);
	}

	/**
	 * Stop the shared link.
	 *
	 * @return array<string,bool>
	 */
	public function unshare(): array {
		$post = $this->changesets->active();
		if ( $post ) {
			Changeset::unshare( $post );
		}
		return array( 'ok' => true );
	}
}
