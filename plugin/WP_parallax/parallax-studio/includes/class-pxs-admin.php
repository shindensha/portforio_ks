<?php
/**
 * 管理画面：投稿タイプ、専用エディタ、保存、プレビュー。
 *
 * @package ParallaxStudio
 */

defined( 'ABSPATH' ) || exit;

class PXS_Admin {

	const PAGE = 'pxs-editor';

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_head', array( __CLASS__, 'hide_menu_item' ) );
		add_action( 'load-post.php', array( __CLASS__, 'redirect_edit' ) );
		add_action( 'load-post-new.php', array( __CLASS__, 'redirect_new' ) );
		add_filter( 'post_row_actions', array( __CLASS__, 'row_actions' ), 10, 2 );
		add_filter( 'get_edit_post_link', array( __CLASS__, 'edit_link' ), 10, 2 );
		add_filter( 'manage_' . PXS_POST_TYPE . '_posts_columns', array( __CLASS__, 'columns' ) );
		add_action( 'manage_' . PXS_POST_TYPE . '_posts_custom_column', array( __CLASS__, 'column' ), 10, 2 );
		add_filter( 'admin_body_class', array( __CLASS__, 'body_class' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
		add_action( 'wp_ajax_pxs_save', array( __CLASS__, 'ajax_save' ) );
		add_action( 'admin_post_pxs_preview', array( __CLASS__, 'preview' ) );
	}

	public static function register_post_type() {
		register_post_type(
			PXS_POST_TYPE,
			array(
				'labels'          => array(
					'name'               => 'パララックス',
					'singular_name'      => 'パララックスシーン',
					'menu_name'          => 'Parallax Studio',
					'add_new'            => '新規作成',
					'add_new_item'       => '新しいシーンを作成',
					'edit_item'          => 'シーンを編集',
					'all_items'          => 'シーン一覧',
					'search_items'       => 'シーンを検索',
					'not_found'          => 'シーンがありません',
					'not_found_in_trash' => 'ゴミ箱にシーンはありません',
				),
				'public'          => false,
				'show_ui'         => true,
				'show_in_menu'    => true,
				'show_in_rest'    => false,
				'menu_icon'       => 'dashicons-images-alt2',
				'menu_position'   => 21,
				'supports'        => array( 'title' ),
				'capability_type' => 'post',
				'map_meta_cap'    => true,
				'rewrite'         => false,
				'query_var'       => false,
			)
		);
	}

	public static function editor_url( $post_id ) {
		return admin_url( 'edit.php?post_type=' . PXS_POST_TYPE . '&page=' . self::PAGE . '&post=' . (int) $post_id );
	}

	public static function menu() {
		add_submenu_page(
			'edit.php?post_type=' . PXS_POST_TYPE,
			'パララックスエディタ',
			'エディタ',
			'edit_posts',
			self::PAGE,
			array( __CLASS__, 'render_page' )
		);
	}

	/** エディタページ自体はメニューに表示しない。 */
	public static function hide_menu_item() {
		echo '<style>#adminmenu a[href*="page=' . esc_attr( self::PAGE ) . '"]{display:none!important}</style>';
	}

	public static function redirect_edit() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$post_id = isset( $_GET['post'] ) ? absint( $_GET['post'] ) : 0;
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$action = isset( $_GET['action'] ) ? sanitize_key( $_GET['action'] ) : '';
		if ( $post_id && 'edit' === $action && PXS_POST_TYPE === get_post_type( $post_id ) ) {
			wp_safe_redirect( self::editor_url( $post_id ) );
			exit;
		}
	}

	public static function redirect_new() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$pt = isset( $_GET['post_type'] ) ? sanitize_key( $_GET['post_type'] ) : '';
		if ( PXS_POST_TYPE !== $pt ) {
			return;
		}
		if ( ! current_user_can( 'edit_posts' ) ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to access this page.' ) );
		}
		$post_id = wp_insert_post(
			array(
				'post_type'   => PXS_POST_TYPE,
				'post_status' => 'draft',
				'post_title'  => '新しいパララックスシーン',
			)
		);
		if ( is_wp_error( $post_id ) || ! $post_id ) {
			wp_die( 'シーンを作成できませんでした。' );
		}
		update_post_meta( $post_id, PXS_META_KEY, wp_slash( wp_json_encode( PXS_Data::default_scene() ) ) );
		wp_safe_redirect( self::editor_url( $post_id ) );
		exit;
	}

	public static function edit_link( $link, $post_id ) {
		if ( PXS_POST_TYPE === get_post_type( $post_id ) ) {
			return self::editor_url( $post_id );
		}
		return $link;
	}

	public static function row_actions( $actions, $post ) {
		if ( PXS_POST_TYPE === $post->post_type ) {
			unset( $actions['inline hide-if-no-js'] );
			if ( current_user_can( 'edit_post', $post->ID ) ) {
				$actions = array( 'pxs_edit' => '<a href="' . esc_url( self::editor_url( $post->ID ) ) . '">パララックスエディタで編集</a>' ) + $actions;
			}
		}
		return $actions;
	}

	public static function columns( $cols ) {
		$new = array();
		foreach ( $cols as $k => $v ) {
			$new[ $k ] = $v;
			if ( 'title' === $k ) {
				$new['pxs_shortcode'] = 'ショートコード';
			}
		}
		return $new;
	}

	public static function column( $col, $post_id ) {
		if ( 'pxs_shortcode' === $col ) {
			echo '<input type="text" readonly onclick="this.select()" style="width:100%;max-width:260px;font-family:monospace" value="' . esc_attr( '[parallax_scene id="' . (int) $post_id . '"]' ) . '">';
		}
	}

	protected static function is_editor_screen() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		return is_admin() && isset( $_GET['page'] ) && self::PAGE === $_GET['page'];
	}

	public static function body_class( $classes ) {
		if ( self::is_editor_screen() ) {
			$classes .= ' pxs-editor-screen';
		}
		return $classes;
	}

	public static function enqueue() {
		if ( ! self::is_editor_screen() ) {
			return;
		}
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$post_id = isset( $_GET['post'] ) ? absint( $_GET['post'] ) : 0;
		if ( ! $post_id || PXS_POST_TYPE !== get_post_type( $post_id ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		wp_enqueue_media();
		PXS_Render::register_assets();
		wp_enqueue_style( 'pxs-frontend' );
		wp_enqueue_style( 'pxs-editor', PXS_URL . 'assets/css/editor.css', array( 'pxs-frontend' ), PXS_VERSION );
		wp_enqueue_script( 'pxs-editor', PXS_URL . 'assets/js/editor.js', array( 'jquery', 'pxs-frontend', 'pxs-presets' ), PXS_VERSION, true );

		// エディタ内プレビュー用に全フォントを読み込む。
		$all_fonts = self::font_keys_with_google();
		$fonts_url = PXS_Render::fonts_url( $all_fonts );
		if ( $fonts_url ) {
			wp_enqueue_style( 'pxs-fonts-all', $fonts_url, array(), null ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion
		}

		$post  = get_post( $post_id );
		$scene = PXS_Render::get_scene( $post_id );

		$maps = array(
			'fonts'       => array(),
			'shadows'     => array(),
			'textShadows' => array(),
			'filters'     => array(),
			'blends'      => PXS_Data::blends(),
		);
		foreach ( PXS_Data::fonts() as $k => $f ) {
			$maps['fonts'][] = array( $k, $f[0], $f[1] );
		}
		foreach ( PXS_Data::shadows() as $k => $f ) {
			$maps['shadows'][] = array( $k, $f[0], $f[1] );
		}
		foreach ( PXS_Data::text_shadows() as $k => $f ) {
			$maps['textShadows'][] = array( $k, $f[0], $f[1] );
		}
		foreach ( PXS_Data::filters() as $k => $f ) {
			$maps['filters'][] = array( $k, $f[0], $f[1] );
		}

		$boot = array(
			'postId'     => $post_id,
			'title'      => $post->post_title,
			'status'     => $post->post_status,
			'scene'      => $scene,
			'ajaxUrl'    => admin_url( 'admin-ajax.php' ),
			'previewUrl' => admin_url( 'admin-post.php' ),
			'listUrl'    => admin_url( 'edit.php?post_type=' . PXS_POST_TYPE ),
			'restUrl'    => esc_url_raw( rest_url() ),
			'restNonce'  => wp_create_nonce( 'wp_rest' ),
			'saveNonce'  => wp_create_nonce( 'pxs_save_' . $post_id ),
			'prevNonce'  => wp_create_nonce( 'pxs_preview_' . $post_id ),
			'maps'       => $maps,
		);
		wp_add_inline_script( 'pxs-editor', 'window.PXS_EDITOR = ' . wp_json_encode( $boot, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE ) . ';', 'before' );
	}

	protected static function font_keys_with_google() {
		$keys = array();
		foreach ( PXS_Data::fonts() as $k => $f ) {
			if ( ! empty( $f[2] ) ) {
				$keys[] = $k;
			}
		}
		return $keys;
	}

	public static function render_page() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$post_id = isset( $_GET['post'] ) ? absint( $_GET['post'] ) : 0;
		if ( ! $post_id || PXS_POST_TYPE !== get_post_type( $post_id ) ) {
			echo '<div class="wrap"><h1>パララックスエディタ</h1><p>シーンが指定されていません。<a href="' . esc_url( admin_url( 'post-new.php?post_type=' . PXS_POST_TYPE ) ) . '">新しいシーンを作成</a>してください。</p></div>';
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			wp_die( esc_html__( 'Sorry, you are not allowed to edit this item.' ) );
		}
		echo '<div id="pxs-app" class="pxs-app"><div class="pxs-loading">エディタを読み込み中…</div></div>';
	}

	public static function ajax_save() {
		$post_id = isset( $_POST['post_id'] ) ? absint( $_POST['post_id'] ) : 0;
		check_ajax_referer( 'pxs_save_' . $post_id, 'nonce' );
		if ( ! $post_id || PXS_POST_TYPE !== get_post_type( $post_id ) || ! current_user_can( 'edit_post', $post_id ) ) {
			wp_send_json_error( array( 'message' => '権限がありません。' ), 403 );
		}
		$raw   = isset( $_POST['data'] ) ? wp_unslash( $_POST['data'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- JSON を下でサニタイズ。
		$data  = json_decode( (string) $raw, true );
		if ( ! is_array( $data ) ) {
			wp_send_json_error( array( 'message' => 'データの形式が不正です。' ), 400 );
		}
		$scene = PXS_Data::sanitize_scene( $data );
		$title = isset( $_POST['title'] ) ? sanitize_text_field( wp_unslash( $_POST['title'] ) ) : '';

		update_post_meta( $post_id, PXS_META_KEY, wp_slash( wp_json_encode( $scene ) ) );

		$update = array(
			'ID'          => $post_id,
			'post_title'  => '' !== $title ? $title : '無題のシーン',
			'post_status' => current_user_can( 'publish_posts' ) ? 'publish' : 'pending',
		);
		wp_update_post( $update );

		wp_send_json_success(
			array(
				'scene'  => $scene,
				'status' => get_post_status( $post_id ),
				'saved'  => current_time( 'H:i:s' ),
			)
		);
	}

	/**
	 * 未保存の状態をそのままプレビュー（テーマに依存しない単独ページ）。
	 */
	public static function preview() {
		$post_id = isset( $_POST['post_id'] ) ? absint( $_POST['post_id'] ) : 0;
		check_admin_referer( 'pxs_preview_' . $post_id, 'nonce' );
		if ( ! $post_id || ! current_user_can( 'edit_post', $post_id ) ) {
			wp_die( '権限がありません。' );
		}
		$raw   = isset( $_POST['data'] ) ? wp_unslash( $_POST['data'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
		$scene = PXS_Data::sanitize_scene( (string) $raw );
		$html  = PXS_Render::render_scene( $scene, 'pxs-preview' );
		$fonts = PXS_Render::fonts_url( PXS_Render::fonts_in_scene( $scene ) );

		nocache_headers();
		header( 'Content-Type: text/html; charset=utf-8' );
		?><!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>プレビュー - Parallax Studio</title>
<link rel="stylesheet" href="<?php echo esc_url( PXS_URL . 'assets/css/frontend.css?ver=' . PXS_VERSION ); ?>">
		<?php if ( $fonts ) : ?>
<link rel="stylesheet" href="<?php echo esc_url( $fonts ); ?>">
		<?php endif; ?>
<style>
html,body{margin:0;padding:0;background:#0b0d12;color:#cbd5e1;font-family:system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.pxs-pv-spacer{height:70vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;font-size:15px;letter-spacing:.08em}
.pxs-pv-spacer small{opacity:.6}
.pxs-pv-arrow{font-size:28px;animation:pxsPvBounce 1.6s ease-in-out infinite}
@keyframes pxsPvBounce{50%{transform:translateY(10px)}}
</style>
</head>
<body>
<div class="pxs-pv-spacer"><div>プレビュー（未保存の内容を表示しています）</div><small>実際のページではテーマのレイアウト内に表示されます</small><div class="pxs-pv-arrow">↓</div></div>
		<?php echo $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- render_scene 内でエスケープ済み。 ?>
<div class="pxs-pv-spacer"><div>シーンの終わり</div><small>このタブは閉じて構いません</small></div>
<script src="<?php echo esc_url( PXS_URL . 'assets/js/presets.js?ver=' . PXS_VERSION ); ?>"></script>
<script src="<?php echo esc_url( PXS_URL . 'assets/js/frontend.js?ver=' . PXS_VERSION ); ?>"></script>
</body>
</html>
		<?php
		exit;
	}
}
