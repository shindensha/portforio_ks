<?php
/**
 * "WP-NECO → 翻訳": bulk translation jobs, glossary and engine settings (design §7.5.7).
 *
 * The bulk screen is the translation worker: it loads the block library (so translated content
 * is regenerated with the blocks' own save functions, as in the editor) and the engine.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

use WPNeco\Core\Admin\AdminPage;

defined( 'ABSPATH' ) || exit;

/**
 * Admin screen.
 */
final class BulkScreen {

	public const PAGE = 'wp-neco-translate';

	/**
	 * Module.
	 *
	 * @var Module
	 */
	private Module $module;

	/**
	 * Constructor.
	 *
	 * @param Module $module Module.
	 */
	public function __construct( Module $module ) {
		$this->module = $module;
	}

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 20 );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue' ) );
		add_action( 'admin_post_neco_translate_settings', array( $this, 'save_settings' ) );
		add_action( 'admin_post_neco_translate_local_tool', array( $this, 'download_tool' ) );
	}

	/**
	 * Download the 8B setup tool (plugin/modules/translate/local-8b) as a ZIP file.
	 * The ZIP contains only the scripts and the guide; the runtime and the model are fetched by
	 * the tool from their official sources on the editor's PC.
	 */
	public function download_tool(): void {
		if ( ! current_user_can( 'neco_translate_bulk' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_translate_local_tool' );
		$dir = NECO_DIR . 'modules/translate/local-8b/';
		if ( ! class_exists( 'ZipArchive' ) || ! is_dir( $dir ) ) {
			wp_die( esc_html__( 'このサーバーでは ZIP を作成できません。プラグインの modules/translate/local-8b フォルダーを直接コピーしてください。', 'wp-neco' ) );
		}
		$tmp = wp_tempnam( 'wp-neco-8b' );
		$zip = new \ZipArchive();
		if ( true !== $zip->open( $tmp, \ZipArchive::OVERWRITE ) ) {
			wp_die( esc_html__( 'ZIP を作成できませんでした。', 'wp-neco' ) );
		}
		foreach ( (array) glob( $dir . '*' ) as $file ) {
			if ( is_string( $file ) && is_file( $file ) ) {
				$zip->addFile( $file, 'wp-neco-plamo3-8b/' . basename( $file ) );
				if ( preg_match( '/\.sh$/', $file ) ) {
					$zip->setExternalAttributesName( 'wp-neco-plamo3-8b/' . basename( $file ), \ZipArchive::OPSYS_UNIX, 0100755 << 16 );
				}
			}
		}
		$zip->close();
		nocache_headers();
		header( 'Content-Type: application/zip' );
		header( 'Content-Disposition: attachment; filename="wp-neco-plamo3-8b.zip"' );
		header( 'Content-Length: ' . (string) filesize( $tmp ) );
		readfile( $tmp ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_readfile -- streaming a temporary file.
		wp_delete_file( $tmp );
		exit;
	}

	/**
	 * Menu entry.
	 */
	public function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( '翻訳', 'wp-neco' ), __( '翻訳', 'wp-neco' ), 'neco_translate_bulk', self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Scripts of the screen: the block library and every registered block's editor script.
	 *
	 * @param string $hook Admin page hook.
	 */
	public function enqueue( string $hook ): void {
		if ( false === strpos( $hook, self::PAGE ) || ! current_user_can( 'neco_translate_bulk' ) ) {
			return;
		}
		$asset_file = NECO_DIR . 'build/translate-bulk.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset   = require $asset_file;
		$scripts = array( 'wp-blocks', 'wp-block-library', 'wp-format-library' );
		foreach ( \WP_Block_Type_Registry::get_instance()->get_all_registered() as $type ) {
			foreach ( (array) ( $type->editor_script_handles ) as $handle ) {
				$scripts[] = $handle;
			}
		}
		wp_enqueue_script( 'neco-translate-bulk', NECO_URL . 'build/translate-bulk.js', array_values( array_unique( array_merge( $asset['dependencies'] ?? array(), $scripts ) ) ), $asset['version'] ?? NECO_VERSION, true );
		wp_enqueue_style( 'wp-components' );
		if ( is_readable( NECO_DIR . 'build/translate-bulk.css' ) ) {
			wp_enqueue_style( 'neco-translate-bulk', NECO_URL . 'build/translate-bulk.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
		}
		wp_set_script_translations( 'neco-translate-bulk', 'wp-neco', NECO_DIR . 'languages' );
		$data = $this->module->client_data() + array(
			'postTypes'   => array_values(
				array_map(
					static fn( $type ) => array(
						'name'  => $type->name,
						'label' => $type->labels->name,
					),
					array_filter( get_post_types( array( 'show_in_rest' => true ), 'objects' ), static fn( $type ) => $type->public && post_type_supports( $type->name, 'editor' ) && 'attachment' !== $type->name )
				)
			),
			'languages'   => function_exists( 'pll_languages_list' ) ? array_map(
				null,
				(array) pll_languages_list( array( 'fields' => 'slug' ) ),
				(array) pll_languages_list( array( 'fields' => 'name' ) )
			) : array(),
			'defaultLang' => function_exists( 'pll_default_language' ) ? (string) pll_default_language( 'slug' ) : '',
		);
		wp_add_inline_script( 'neco-translate-bulk', 'window.necoTranslate = ' . wp_json_encode( $data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . ';', 'before' );
	}

	/**
	 * Save the engine settings.
	 */
	public function save_settings(): void {
		if ( ! current_user_can( 'neco_translate_bulk' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_translate_settings' );
		$url = isset( $_POST['local_url'] ) ? esc_url_raw( wp_unslash( $_POST['local_url'] ), array( 'http' ) ) : '';
		update_option(
			Module::SETTINGS_OPTION,
			array(
				'localEnabled' => ! empty( $_POST['local_enabled'] ),
				'localUrl'     => untrailingslashit( $url ),
			),
			false
		);
		wp_safe_redirect(
			add_query_arg(
				array(
					'page'       => self::PAGE,
					'neco_saved' => '1',
				),
				admin_url( 'admin.php' )
			) . '#settings'
		);
		exit;
	}

	/**
	 * Screen.
	 */
	public function render(): void {
		if ( ! current_user_can( 'neco_translate_bulk' ) ) {
			return;
		}
		$settings = Module::settings();
		echo '<div class="wrap"><h1>' . esc_html__( '翻訳', 'wp-neco' ) . '</h1>';
		if ( ! function_exists( 'pll_languages_list' ) ) {
			echo '<div class="notice notice-warning"><p>' . esc_html__( '翻訳には Polylang（無料版）が必要です。Polylang を有効にして、言語を追加してください。', 'wp-neco' ) . '</p></div></div>';
			return;
		}
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- display-only flag.
		if ( isset( $_GET['neco_saved'] ) ) {
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		echo '<p>' . esc_html__( '翻訳はこのブラウザーの中で行います（Chrome・Edge 推奨）。翻訳中はこのタブを開いたままにしてください。タブを閉じても、次に開いたときや別の PC から続きを再開できます。', 'wp-neco' ) . '</p>';
		echo '<div id="neco-translate-bulk"></div>';

		echo '<h2 id="settings">' . esc_html__( '高品質モード（PC の 8B モデル）', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( 'PLaMo 3 Translate 8B を編集者の PC で起動している場合、ブラウザーから直接そのサーバーに接続して翻訳できます。サーバーの CORS 設定に、この管理画面のオリジンを指定してください。', 'wp-neco' ) . '</p>';
		echo '<ol>';
		printf(
			'<li>%1$s <a class="button" href="%2$s">%3$s</a></li>',
			esc_html__( '導入ツールをダウンロードし、PC の任意の場所に展開します。', 'wp-neco' ),
			esc_url( wp_nonce_url( admin_url( 'admin-post.php?action=neco_translate_local_tool' ), 'neco_translate_local_tool' ) ),
			esc_html__( '導入ツール（ZIP）', 'wp-neco' )
		);
		echo '<li>' . esc_html__( 'Windows は setup-windows.ps1、macOS / Linux は setup-unix.sh を実行します。llama.cpp の公式リリースと、Hugging Face の公式配布元からモデルを取得します（モデルの利用条件 PLaMo Community License への同意が必要です）。途中で聞かれたら、下のオリジンを入力してください。', 'wp-neco' ) . '</li>';
		echo '<li>' . esc_html__( 'start-windows.cmd（macOS / Linux は start-unix.sh）でサーバーを起動し、下の「使う」を有効にします。詳しくは ZIP 内の README.md を参照してください。', 'wp-neco' ) . '</li>';
		echo '</ol>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_translate_settings' );
		echo '<input type="hidden" name="action" value="neco_translate_settings">';
		echo '<table class="form-table" role="presentation"><tbody>';
		echo '<tr><th scope="row">' . esc_html__( '使う', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="local_enabled" value="1"' . checked( $settings['localEnabled'], true, false ) . '> ' . esc_html__( '翻訳エンジンの選択肢に「高品質（PC の 8B）」を表示する', 'wp-neco' ) . '</label></td></tr>';
		echo '<tr><th scope="row"><label for="neco-local-url">' . esc_html__( 'サーバーの URL', 'wp-neco' ) . '</label></th><td><input id="neco-local-url" type="url" class="regular-text" name="local_url" value="' . esc_attr( $settings['localUrl'] ) . '"><p class="description">' . esc_html__( 'http://127.0.0.1 または http://localhost のみ。既定は http://127.0.0.1:18763', 'wp-neco' ) . '</p>';
		printf( '<p class="description">%s <code>--cors-origins %s</code></p>', esc_html__( '起動オプションの例：', 'wp-neco' ), esc_html( (string) wp_parse_url( admin_url(), PHP_URL_SCHEME ) . '://' . (string) wp_parse_url( admin_url(), PHP_URL_HOST ) . ( wp_parse_url( admin_url(), PHP_URL_PORT ) ? ':' . wp_parse_url( admin_url(), PHP_URL_PORT ) : '' ) ) );
		echo '</td></tr></tbody></table>';
		submit_button();
		echo '</form></div>';
	}
}
