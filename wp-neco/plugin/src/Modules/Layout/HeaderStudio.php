<?php
/**
 * ヘッダー・フッタースタジオ (WP-NECO → ヘッダー・フッター).
 *
 * When switched on, the theme's header / footer template parts are replaced by the header and
 * footer made in the studio (HeaderStudioRender). The studio screen previews the real site in
 * a frame: the frame's page sends the unsaved settings to the render route and swaps the
 * header and footer in place. The template part rules (PartsScreen) stay below the studio for
 * sites that keep the theme's parts.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Header / footer studio: hooks, REST, admin screen, page context.
 */
final class HeaderStudio {

	public const PAGE    = 'wp-neco-parts';
	public const CAP     = 'neco_edit_site_design';
	public const PREVIEW = 'neco_hs_preview';
	private const HANDLE = 'neco-header-studio';

	/**
	 * Settings used on this request (forced on in the studio preview).
	 *
	 * @var array<string,mixed>|null
	 */
	private static ?array $settings = null;

	/**
	 * Whether the page's own title block was taken out already.
	 *
	 * @var bool
	 */
	private static bool $title_removed = false;

	/**
	 * Attach WordPress hooks.
	 */
	public static function hooks(): void {
		add_action( 'rest_api_init', array( self::class, 'routes' ) );
		add_filter( 'render_block_core/template-part', array( self::class, 'replace_part' ), 20, 2 );
		add_filter( 'render_block_core/post-title', array( self::class, 'page_title' ), 20, 3 );
		add_action( 'admin_menu', array( self::class, 'menu' ), 22 );
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue_admin' ) );
		add_action( 'wp_enqueue_scripts', array( self::class, 'enqueue_preview' ) );
		add_action( 'wp_enqueue_scripts', array( self::class, 'bar_assets' ) );
		add_action( 'wp_footer', array( self::class, 'print_bar' ), 5 );
		if ( self::is_preview() ) {
			add_filter( 'show_admin_bar', '__return_false' );
		}
	}

	/**
	 * Whether this page is the studio preview (an editor looking at it).
	 */
	public static function is_preview(): bool {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- only switches the preview look for editors.
		return isset( $_GET[ self::PREVIEW ] ) && function_exists( 'current_user_can' ) && current_user_can( self::CAP );
	}

	/**
	 * Settings for this request.
	 *
	 * @return array<string,mixed>
	 */
	public static function settings(): array {
		if ( null === self::$settings ) {
			self::$settings = HeaderStudioSettings::get();
			if ( self::is_preview() ) {
				self::$settings['header']['enabled'] = true;
				self::$settings['footer']['enabled'] = true;
			}
		}
		return self::$settings;
	}

	/**
	 * Replace the header / footer template parts.
	 *
	 * @param string              $html  Rendered part.
	 * @param array<string,mixed> $block Parsed block.
	 */
	public static function replace_part( $html, array $block ): string {
		if ( is_admin() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
			return (string) $html;
		}
		$attrs = $block['attrs'] ?? array();
		$slug  = (string) ( $attrs['slug'] ?? '' );
		$area  = (string) ( $attrs['area'] ?? '' );
		if ( '' === $area ) {
			$area = 0 === strpos( $slug, 'header' ) ? 'header' : ( 0 === strpos( $slug, 'footer' ) ? 'footer' : '' );
		}
		$settings = self::settings();
		// Our breadcrumbs replace the template's.
		if ( 'breadcrumbs' === $slug && $settings['header']['enabled'] && $settings['header']['hero']['breadcrumbs'] && HeaderStudioRender::hero_shown( $settings['header']['hero'], self::context() ) ) {
			return '';
		}
		if ( ! in_array( $area, array( 'header', 'footer' ), true ) || ! $settings[ $area ]['enabled'] ) {
			return (string) $html;
		}
		self::assets( $settings );
		$ours = 'header' === $area ? HeaderStudioRender::header( $settings, self::context() ) : HeaderStudioRender::footer( $settings, self::context() );
		if ( self::is_preview() ) {
			// The studio switches between ours and the theme's part when "use the studio" is toggled.
			return '<div data-neco-hs-slot="' . esc_attr( $area ) . '" data-neco-hs-preview style="display:contents">' . $ours . '</div>'
				. '<div data-neco-hs-original="' . esc_attr( $area ) . '" style="display:none">' . $html . '</div>';
		}
		return $ours;
	}

	/**
	 * The page's own title block is left out when the header area shows it.
	 *
	 * @param string              $html     Rendered title.
	 * @param array<string,mixed> $block    Parsed block.
	 * @param object|null         $instance Block instance.
	 */
	public static function page_title( $html, array $block, $instance = null ): string {
		$settings = self::settings();
		if ( self::$title_removed || ! $settings['header']['enabled'] || ! is_singular() || ! empty( $block['attrs']['isLink'] ) ) {
			return (string) $html;
		}
		$post_id = (int) ( $instance->context['postId'] ?? 0 );
		if ( (int) get_queried_object_id() !== $post_id || ! HeaderStudioRender::hero_shown( $settings['header']['hero'], self::context() ) ) {
			return (string) $html;
		}
		self::$title_removed = true;
		return '';
	}

	/**
	 * スマホ下部の固定バー: its styles in the head (it is shown with or without the studio's
	 * header and footer).
	 */
	public static function bar_assets(): void {
		$settings = self::settings();
		if ( ! empty( $settings['footer']['mobileBar']['show'] ) && ! is_admin() ) {
			self::assets( $settings );
		}
	}

	/**
	 * Print the bottom bar at the end of the page.
	 */
	public static function print_bar(): void {
		if ( is_admin() || is_embed() ) {
			return;
		}
		$html = HeaderStudioRender::bottom_bar( self::settings(), self::context() );
		if ( self::is_preview() ) {
			// The studio swaps it with the unsaved settings.
			$html = '<div data-neco-hs-slot="bar" style="display:contents">' . $html . '</div>';
		}
		echo $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- bottom_bar() escapes.
	}

	/**
	 * Front-end styles and runtime (once).
	 *
	 * @param array<string,mixed> $settings Settings.
	 */
	private static function assets( array $settings ): void {
		static $done = false;
		if ( $done ) {
			return;
		}
		$done = true;
		$base = defined( 'NECO_URL' ) ? NECO_URL : '';
		wp_enqueue_style( self::HANDLE, $base . 'modules/layout/assets/header-studio.css', array(), defined( 'NECO_VERSION' ) ? NECO_VERSION : null );
		wp_add_inline_style( self::HANDLE, HeaderStudioRender::css( $settings ) );
		if ( function_exists( 'wp_enqueue_script_module' ) ) {
			wp_enqueue_script_module( self::HANDLE, $base . 'build/header-studio-runtime.js', array(), defined( 'NECO_VERSION' ) ? NECO_VERSION : null );
		}
	}

	/**
	 * Facts of the page shown (title, logo, breadcrumbs, languages …).
	 *
	 * @return array<string,mixed>
	 */
	public static function context(): array {
		static $context = null;
		if ( null !== $context ) {
			return $context;
		}
		$title    = '';
		$subtitle = '';
		$featured = '';
		$crumbs   = array(
			array(
				'label' => 'HOME',
				'url'   => home_url( '/' ),
			),
		);
		if ( is_singular() ) {
			$post  = get_queried_object();
			$title = single_post_title( '', false );
			if ( $post && has_excerpt( $post ) ) {
				$subtitle = wp_strip_all_tags( get_the_excerpt( $post ) );
			}
			$featured = (string) get_the_post_thumbnail_url( $post, 'full' );
			if ( $post && is_post_type_hierarchical( $post->post_type ) ) {
				foreach ( array_reverse( get_post_ancestors( $post ) ) as $ancestor ) {
					$crumbs[] = array(
						'label' => get_the_title( $ancestor ),
						'url'   => get_permalink( $ancestor ),
					);
				}
			} elseif ( $post && 'post' === $post->post_type ) {
				$cats = get_the_category( $post->ID );
				if ( $cats ) {
					$crumbs[] = array(
						'label' => $cats[0]->name,
						'url'   => get_category_link( $cats[0] ),
					);
				}
			}
		} elseif ( is_search() ) {
			/* translators: %s: search words */
			$title = sprintf( __( '「%s」の検索結果', 'wp-neco' ), get_search_query() );
		} elseif ( is_404() ) {
			$title = __( 'ページが見つかりません', 'wp-neco' );
		} elseif ( is_home() && ! is_front_page() ) {
			$title = single_post_title( '', false );
		} elseif ( is_archive() ) {
			$title    = wp_strip_all_tags( get_the_archive_title() );
			$subtitle = wp_strip_all_tags( get_the_archive_description() );
		}
		if ( '' === $title ) {
			$title = get_bloginfo( 'name' );
		}
		$crumbs[] = array(
			'label' => $title,
			'url'   => '',
		);
		$logo_id  = (int) get_theme_mod( 'custom_logo' );
		if ( ! $logo_id ) {
			$logo_id = (int) get_option( 'site_logo' );
		}
		$languages = array();
		if ( function_exists( 'pll_the_languages' ) ) {
			foreach ( (array) pll_the_languages(
				array(
					'raw'           => 1,
					'hide_if_empty' => 0,
				)
			) as $language ) {
				$languages[] = array(
					'slug'       => (string) ( $language['slug'] ?? '' ),
					'name'       => (string) ( $language['name'] ?? $language['slug'] ?? '' ),
					'locale'     => (string) ( $language['locale'] ?? '' ),
					'url'        => (string) ( $language['url'] ?? '' ),
					'current'    => ! empty( $language['current_lang'] ),
					// Without a translation of this page Polylang links to that language's home.
					'translated' => empty( $language['no_translation'] ),
				);
			}
		}
		$context = array(
			'title'       => $title,
			'subtitle'    => $subtitle,
			'featured'    => $featured,
			'isFront'     => is_front_page(),
			'blockHero'   => self::block_hero(),
			'url'         => isset( $_SERVER['REQUEST_URI'] ) ? esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '/', // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- esc_url_raw.
			'home'        => home_url( '/' ),
			'siteName'    => get_bloginfo( 'name' ),
			'tagline'     => get_bloginfo( 'description' ),
			'logoUrl'     => $logo_id ? (string) wp_get_attachment_image_url( $logo_id, 'full' ) : '',
			'lang'        => function_exists( 'pll_current_language' ) ? (string) pll_current_language( 'slug' ) : '',
			'languages'   => $languages,
			'breadcrumbs' => $crumbs,
			'year'        => gmdate( 'Y' ),
		);
		return $context;
	}

	/** Blocks that count as a hero at the top of the page. */
	public const HERO_BLOCKS = array( 'neco/hero', 'cover' );

	/**
	 * Whether the page shown starts with a hero block right under the header, so the header
	 * can lie over it (「ページの先頭がヒーローブロックなら重ねる」).
	 */
	public static function block_hero(): bool {
		if ( ! is_singular() || (int) get_query_var( 'page' ) > 1 ) {
			return false;
		}
		$post = get_queried_object();
		if ( ! $post instanceof \WP_Post || post_password_required( $post ) ) {
			return false;
		}
		$template = isset( $GLOBALS['_wp_current_template_content'] ) && is_string( $GLOBALS['_wp_current_template_content'] ) ? $GLOBALS['_wp_current_template_content'] : '';
		/**
		 * Filters whether the page starts with a hero block under the header. Features that
		 * put something above the content (PR notice, share buttons) turn it off.
		 *
		 * @param bool     $yes  Starts with a hero.
		 * @param \WP_Post $post Post shown.
		 */
		return (bool) apply_filters( 'neco_hs_block_hero', self::starts_with_hero( (string) $post->post_content, $template ), $post );
	}

	/**
	 * Whether the content's first block is a hero and the template puts nothing (title,
	 * featured image …) between the header and the content.
	 *
	 * @param string $content  Post content.
	 * @param string $template Block template markup ('' when not a block theme).
	 */
	public static function starts_with_hero( string $content, string $template ): bool {
		if ( ! preg_match( '~^\s*<!--\s+wp:([a-z0-9-]+/)?([a-z0-9-]+)[\s/]~', $content, $m ) || ! in_array( $m[1] . $m[2], self::HERO_BLOCKS, true ) ) {
			return false;
		}
		$at = strpos( $template, 'wp:post-content' );
		if ( '' === $template || false === $at ) {
			return false;
		}
		preg_match_all( '~<!--\s+wp:([a-z0-9/-]+)~', substr( $template, 0, $at ), $found );
		return ! array_diff( $found[1], array( 'template-part', 'group' ) );
	}

	/**
	 * A page context sent back by the preview (cleaned).
	 *
	 * @param mixed $raw Untrusted context.
	 * @return array<string,mixed>
	 */
	public static function clean_context( $raw ): array {
		$raw    = is_array( $raw ) ? $raw : array();
		$text   = static fn( $v ): string => mb_substr( sanitize_text_field( (string) $v ), 0, 300 );
		$crumbs = array();
		foreach ( array_slice( (array) ( $raw['breadcrumbs'] ?? array() ), 0, 10 ) as $crumb ) {
			$crumbs[] = array(
				'label' => $text( $crumb['label'] ?? '' ),
				'url'   => esc_url_raw( (string) ( $crumb['url'] ?? '' ) ),
			);
		}
		$languages = array();
		foreach ( array_slice( (array) ( $raw['languages'] ?? array() ), 0, 20 ) as $language ) {
			$languages[] = array(
				'slug'       => sanitize_key( (string) ( $language['slug'] ?? '' ) ),
				'name'       => mb_substr( sanitize_text_field( (string) ( $language['name'] ?? '' ) ), 0, 40 ),
				'locale'     => sanitize_text_field( (string) ( $language['locale'] ?? '' ) ),
				'url'        => esc_url_raw( (string) ( $language['url'] ?? '' ) ),
				'current'    => ! empty( $language['current'] ),
				'translated' => ! isset( $language['translated'] ) || ! empty( $language['translated'] ),
			);
		}
		return array(
			'title'       => $text( $raw['title'] ?? '' ),
			'subtitle'    => $text( $raw['subtitle'] ?? '' ),
			'featured'    => esc_url_raw( (string) ( $raw['featured'] ?? '' ) ),
			'isFront'     => ! empty( $raw['isFront'] ),
			'blockHero'   => ! empty( $raw['blockHero'] ),
			'url'         => esc_url_raw( (string) ( $raw['url'] ?? '' ) ),
			'home'        => home_url( '/' ),
			'siteName'    => get_bloginfo( 'name' ),
			'tagline'     => get_bloginfo( 'description' ),
			'logoUrl'     => esc_url_raw( (string) ( $raw['logoUrl'] ?? '' ) ),
			'lang'        => sanitize_key( (string) ( $raw['lang'] ?? '' ) ),
			'languages'   => $languages,
			'breadcrumbs' => $crumbs,
			'year'        => gmdate( 'Y' ),
		);
	}

	/**
	 * REST routes.
	 */
	public static function routes(): void {
		$can = static fn(): bool => current_user_can( self::CAP );
		register_rest_route(
			'wp-neco/v1',
			'/header-studio',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => static fn(): array => HeaderStudioSettings::get(),
					'permission_callback' => $can,
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => static function ( WP_REST_Request $request ): array {
						$clean = HeaderStudioSettings::clean( is_array( $request['settings'] ) ? $request['settings'] : array() );
						update_option( HeaderStudioSettings::OPTION, $clean, true );
						return $clean;
					},
					'permission_callback' => $can,
				),
			)
		);
		register_rest_route(
			'wp-neco/v1',
			'/header-studio/render',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => static function ( WP_REST_Request $request ): array {
					$settings = HeaderStudioSettings::clean( is_array( $request['settings'] ) ? $request['settings'] : array() );
					$context  = self::clean_context( $request['context'] );
					if ( ! empty( $settings['header']['language'] ) && count( $context['languages'] ) < 2 ) {
						// Preview only: sample languages so the look can be chosen before Polylang is set up.
						$context['languages'] = self::sample_languages();
					}
					return array(
						'header' => HeaderStudioRender::header( $settings, $context ),
						'footer' => HeaderStudioRender::footer( $settings, $context ),
						'bar'    => HeaderStudioRender::bottom_bar( $settings, $context ),
						'css'    => HeaderStudioRender::css( $settings ),
					);
				},
				'permission_callback' => $can,
			)
		);
	}

	/**
	 * Sample languages shown in the studio preview when the site has fewer than two.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function sample_languages(): array {
		return array(
			array(
				'slug'       => 'ja',
				'name'       => '日本語',
				'locale'     => 'ja',
				'url'        => '#',
				'current'    => true,
				'translated' => true,
			),
			array(
				'slug'       => 'en',
				'name'       => 'English',
				'locale'     => 'en-US',
				'url'        => '#',
				'current'    => false,
				'translated' => true,
			),
		);
	}

	/**
	 * In the studio preview, the page carries its context and a small script that swaps the
	 * header and footer with the unsaved settings sent by the studio.
	 */
	public static function enqueue_preview(): void {
		if ( ! self::is_preview() ) {
			return;
		}
		$asset = is_readable( NECO_DIR . 'build/header-studio-preview.asset.php' ) ? require NECO_DIR . 'build/header-studio-preview.asset.php' : array();
		wp_enqueue_script( 'neco-header-studio-preview', NECO_URL . 'build/header-studio-preview.js', $asset['dependencies'] ?? array( 'wp-api-fetch' ), $asset['version'] ?? NECO_VERSION, true );
		wp_add_inline_script( 'neco-header-studio-preview', 'window.necoHsContext = ' . wp_json_encode( self::context() ) . ';', 'before' );
		self::assets( self::settings() );
	}

	/**
	 * WP-NECO → ヘッダー・フッター (replaces the template part rules screen).
	 */
	public static function menu(): void {
		add_submenu_page( \WPNeco\Core\Admin\AdminPage::SLUG, __( 'ヘッダー・フッター', 'wp-neco' ), __( 'ヘッダー・フッター', 'wp-neco' ), self::CAP, self::PAGE, array( self::class, 'screen' ) );
	}

	/**
	 * Screen: the studio, then the template part rules (for the theme's parts).
	 */
	public static function screen(): void {
		if ( ! current_user_can( self::CAP ) ) {
			return;
		}
		echo '<div class="wrap neco-hstudio-wrap"><div id="neco-header-studio" class="neco-hstudio-root"><p>' . esc_html__( '読み込み中…', 'wp-neco' ) . '</p></div>';
		echo '<details class="neco-hstudio-rules"><summary>' . esc_html__( 'テーマのヘッダー・フッター（テンプレートパーツ）を使うときの切り替えルール', 'wp-neco' ) . '</summary>';
		( new PartsScreen() )->render_rules();
		echo '</details></div>';
	}

	/**
	 * Studio script and data on its screen.
	 *
	 * @param string $hook Admin page hook.
	 */
	public static function enqueue_admin( string $hook ): void {
		if ( false === strpos( $hook, self::PAGE ) ) {
			return;
		}
		$asset_file = NECO_DIR . 'build/header-studio.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_media();
		wp_enqueue_script( self::HANDLE . '-app', NECO_URL . 'build/header-studio.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		wp_enqueue_style( 'wp-components' );
		if ( is_readable( NECO_DIR . 'build/header-studio.css' ) ) {
			wp_enqueue_style( self::HANDLE . '-app', NECO_URL . 'build/header-studio.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
		}
		$pages = array(
			array(
				'label' => __( 'トップページ', 'wp-neco' ),
				'url'   => home_url( '/' ),
			),
		);
		foreach ( get_posts(
			array(
				'post_type'      => array( 'page', 'post' ),
				'posts_per_page' => 12,
				'post_status'    => 'publish',
			)
		) as $post ) {
			$pages[] = array(
				'label' => ( 'post' === $post->post_type ? __( '投稿：', 'wp-neco' ) : __( '固定ページ：', 'wp-neco' ) ) . get_the_title( $post ),
				'url'   => get_permalink( $post ),
			);
		}
		$languages = array();
		if ( function_exists( 'pll_languages_list' ) ) {
			foreach ( (array) pll_languages_list( array( 'fields' => '' ) ) as $language ) {
				if ( is_object( $language ) ) {
					$languages[] = array(
						'slug' => (string) $language->slug,
						'name' => (string) $language->name,
					);
				}
			}
		}
		wp_add_inline_script(
			self::HANDLE . '-app',
			'window.necoHeaderStudio = ' . wp_json_encode(
				array(
					'settings'  => HeaderStudioSettings::get(),
					'defaults'  => HeaderStudioSettings::clean( array() ),
					'presets'   => HeaderStudioSettings::presets(),
					'pages'     => $pages,
					'preview'   => self::PREVIEW,
					'languages' => $languages,
					'palette'   => wp_get_global_settings( array( 'color', 'palette', 'theme' ) ),
					'shapes'    => array_values(
						array_map(
							static fn( array $shape ): array => array(
								'name'  => (string) $shape['name'],
								'label' => (string) $shape['label'],
								'paths' => (array) $shape['paths'],
							),
							HeaderStudioSettings::shapes()
						)
					),
				)
			) . ';',
			'before'
		);
		wp_set_script_translations( self::HANDLE . '-app', 'wp-neco', NECO_DIR . 'languages' );
	}
}
