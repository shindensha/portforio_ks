<?php
/**
 * "WP-NECO → SEO・計測": site-wide search / SNS settings (`neco_manage_seo`) and the inserted
 * code (`neco_insert_code`, administrators with unfiltered_html). Each form saves on its own.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Seo;

use WPNeco\Core\Admin\AdminPage;

defined( 'ABSPATH' ) || exit;

/**
 * Settings screen.
 */
final class SettingsScreen {

	public const PAGE = 'wp-neco-seo';

	/**
	 * Hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 44 );
		add_action( 'admin_post_neco_seo', array( $this, 'save' ) );
		add_action( 'admin_post_neco_code_insert', array( $this, 'save_code' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'assets' ) );
	}

	/**
	 * Menu (shown to whoever can use either form).
	 */
	public function menu(): void {
		$cap = current_user_can( 'neco_manage_seo' ) ? 'neco_manage_seo' : 'neco_insert_code';
		add_submenu_page( AdminPage::SLUG, __( 'SEO・計測', 'wp-neco' ), __( 'SEO・計測', 'wp-neco' ), $cap, self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Media picker on this screen.
	 *
	 * @param string $hook Screen hook.
	 */
	public function assets( $hook ): void {
		if ( ! is_string( $hook ) || ! str_ends_with( $hook, '_page_' . self::PAGE ) ) {
			return;
		}
		wp_enqueue_media();
		wp_add_inline_script(
			'media-editor',
			'document.addEventListener("click",function(e){var b=e.target.closest("[data-neco-media]");if(!b){return;}e.preventDefault();var box=b.closest(".neco-media"),input=box.querySelector("input[type=hidden]"),img=box.querySelector("img");if(b.dataset.necoMedia==="clear"){input.value="0";img.hidden=true;img.removeAttribute("src");return;}var frame=wp.media({title:b.dataset.title,library:{type:"image"},multiple:false});frame.on("select",function(){var a=frame.state().get("selection").first().toJSON();input.value=a.id;img.src=(a.sizes&&a.sizes.medium?a.sizes.medium.url:a.url);img.hidden=false;});frame.open();});'
		);
	}

	/**
	 * Save the SEO settings.
	 */
	public function save(): void {
		if ( ! current_user_can( 'neco_manage_seo' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_seo' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified above.
		$text = static fn( string $key ): string => isset( $_POST[ $key ] ) ? sanitize_textarea_field( wp_unslash( $_POST[ $key ] ) ) : '';
		$raw  = array(
			'meta'            => ! empty( $_POST['meta'] ),
			'ogp'             => ! empty( $_POST['ogp'] ),
			'schema'          => ! empty( $_POST['schema'] ),
			'breadcrumbs'     => ! empty( $_POST['breadcrumbs'] ),
			'homeDescription' => $text( 'homeDescription' ),
			'ogImage'         => isset( $_POST['ogImage'] ) ? absint( $_POST['ogImage'] ) : 0,
			'twitterCard'     => $text( 'twitterCard' ),
			'twitterSite'     => $text( 'twitterSite' ),
			'orgType'         => $text( 'orgType' ),
			'orgName'         => $text( 'orgName' ),
			'logo'            => isset( $_POST['logo'] ) ? absint( $_POST['logo'] ) : 0,
			'noindex'         => isset( $_POST['noindex'] ) ? array_map( 'sanitize_key', (array) wp_unslash( $_POST['noindex'] ) ) : array(),
		);
		// phpcs:enable
		update_option( Settings::OPTION, Settings::clean( $raw ), true );
		wp_safe_redirect( admin_url( 'admin.php?page=' . self::PAGE . '&neco_saved=1' ) );
		exit;
	}

	/**
	 * Save the inserted code (kept exactly as entered).
	 */
	public function save_code(): void {
		if ( ! current_user_can( 'neco_insert_code' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_code_insert' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified above.
		$places = array();
		foreach ( Settings::CODE_PLACES as $place ) {
			$code             = isset( $_POST['code'][ $place ] ) ? (string) wp_unslash( $_POST['code'][ $place ] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- code is stored as entered; only unfiltered_html users reach this.
			$device           = isset( $_POST['device'][ $place ] ) ? sanitize_key( wp_unslash( $_POST['device'][ $place ] ) ) : 'all';
			$places[ $place ] = array(
				'code'   => trim( $code ),
				'device' => in_array( $device, Settings::DEVICES, true ) ? $device : 'all',
			);
		}
		$value = array(
			'excludeAdmins' => ! empty( $_POST['excludeAdmins'] ),
			'places'        => $places,
		);
		// phpcs:enable
		update_option( Settings::CODE_OPTION, $value, true );
		\WPNeco\Plugin::instance()->logger()->log( 'seo.code', array( 'hash' => substr( hash( 'sha256', (string) wp_json_encode( $value ) ), 0, 16 ) ) );
		wp_safe_redirect( admin_url( 'admin.php?page=' . self::PAGE . '&neco_saved=1#neco-code' ) );
		exit;
	}

	/**
	 * Image picker field.
	 *
	 * @param string $name  Field name.
	 * @param int    $id    Attachment id.
	 * @param string $title Picker title.
	 */
	private function media( string $name, int $id, string $title ): string {
		$url = $id ? (string) wp_get_attachment_image_url( $id, 'medium' ) : '';
		return '<div class="neco-media"><input type="hidden" name="' . esc_attr( $name ) . '" value="' . esc_attr( (string) $id ) . '"><img alt="" style="display:block;max-width:240px;height:auto;margin-bottom:8px"' . ( '' !== $url ? ' src="' . esc_url( $url ) . '"' : ' hidden' ) . '><button type="button" class="button" data-neco-media="pick" data-title="' . esc_attr( $title ) . '">' . esc_html__( '画像を選ぶ', 'wp-neco' ) . '</button> <button type="button" class="button-link" data-neco-media="clear">' . esc_html__( '外す', 'wp-neco' ) . '</button></div>';
	}

	/**
	 * Render.
	 */
	public function render(): void {
		$can_seo  = current_user_can( 'neco_manage_seo' );
		$can_code = current_user_can( 'neco_insert_code' );
		if ( ! $can_seo && ! $can_code ) {
			return;
		}
		echo '<div class="wrap"><h1>' . esc_html__( 'SEO・計測', 'wp-neco' ) . '</h1>';
		if ( isset( $_GET['neco_saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		$other = Settings::other_plugin();
		if ( '' !== $other ) {
			/* translators: %s: plugin name */
			echo '<div class="notice notice-info"><p>' . esc_html( sprintf( __( '%s が有効なため、説明文・OGP・構造化データはそちらに任せています（重複を防ぐため、WP-NECO からは出力しません）。コードの挿入は使えます。', 'wp-neco' ), $other ) ) . '</p></div>';
		}
		if ( $can_seo ) {
			$this->render_seo();
		}
		if ( $can_code ) {
			$this->render_code();
		}
		echo '</div>';
	}

	/**
	 * SEO form.
	 */
	private function render_seo(): void {
		$s     = Settings::get();
		$check = static fn( string $name, bool $on, string $label ): string => '<label><input type="checkbox" name="' . esc_attr( $name ) . '" value="1"' . checked( $on, true, false ) . '> ' . esc_html( $label ) . '</label>';
		echo '<h2>' . esc_html__( '検索結果・SNS', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( 'ページごとのタイトル・説明文・SNS 画像・「検索結果に表示しない」は、編集画面の右側「SEO」で設定できます。ほかのプラグインで同じ情報を出している場合は、どちらか一方だけにしてください。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_seo' );
		echo '<input type="hidden" name="action" value="neco_seo"><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '出力するもの', 'wp-neco' ) . '</th><td><fieldset>'
			. $check( 'meta', $s['meta'], __( '説明文（meta description）と一覧ページの canonical', 'wp-neco' ) ) . '<br>'
			. $check( 'ogp', $s['ogp'], __( 'SNS でシェアされたときの情報（OGP・X のカード）', 'wp-neco' ) ) . '<br>'
			. $check( 'schema', $s['schema'], __( '構造化データ（サイト・運営者・記事）', 'wp-neco' ) ) . '<br>'
			. $check( 'breadcrumbs', $s['breadcrumbs'], __( 'パンくずの構造化データ（パンくずブロックがないページだけ）', 'wp-neco' ) )
			. '</fieldset></td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts.
		echo '<tr><th><label for="neco-seo-home">' . esc_html__( 'トップページの説明文', 'wp-neco' ) . '</label></th><td><textarea id="neco-seo-home" name="homeDescription" rows="3" class="large-text">' . esc_textarea( $s['homeDescription'] ) . '</textarea><p class="description">' . esc_html__( '空のときはキャッチフレーズを使います。記事の説明文は、ページで設定したもの → 抜粋 → 本文の最初の 120 文字ほどの順に使います。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th>' . esc_html__( 'SNS 用の標準画像', 'wp-neco' ) . '</th><td>' . $this->media( 'ogImage', $s['ogImage'], __( 'SNS 用の標準画像', 'wp-neco' ) ) . '<p class="description">' . esc_html__( 'ページの SNS 画像もアイキャッチもないときに使います（横 1200 × 縦 630 ピクセル程度がおすすめ）。', 'wp-neco' ) . '</p></td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- media() escapes.
		echo '<tr><th>' . esc_html__( 'X（Twitter）', 'wp-neco' ) . '</th><td><label>' . esc_html__( 'カードの形', 'wp-neco' ) . ' <select name="twitterCard"><option value="summary_large_image"' . selected( $s['twitterCard'], 'summary_large_image', false ) . '>' . esc_html__( '大きな画像', 'wp-neco' ) . '</option><option value="summary"' . selected( $s['twitterCard'], 'summary', false ) . '>' . esc_html__( '小さな画像', 'wp-neco' ) . '</option></select></label><p><label>' . esc_html__( 'サイトのアカウント', 'wp-neco' ) . ' @<input name="twitterSite" class="regular-text" value="' . esc_attr( $s['twitterSite'] ) . '" placeholder="example"></label></p></td></tr>';
		echo '<tr><th>' . esc_html__( '運営者', 'wp-neco' ) . '</th><td><label><input type="radio" name="orgType" value="Organization"' . checked( $s['orgType'], 'Organization', false ) . '> ' . esc_html__( '会社・団体', 'wp-neco' ) . '</label>　<label><input type="radio" name="orgType" value="Person"' . checked( $s['orgType'], 'Person', false ) . '> ' . esc_html__( '個人', 'wp-neco' ) . '</label><p><label>' . esc_html__( '名前', 'wp-neco' ) . ' <input name="orgName" class="regular-text" value="' . esc_attr( $s['orgName'] ) . '" placeholder="' . esc_attr( wp_strip_all_tags( get_bloginfo( 'name' ) ) ) . '"></label></p><p>' . esc_html__( 'ロゴ（空のときはサイトのロゴ）', 'wp-neco' ) . '</p>' . $this->media( 'logo', $s['logo'], __( '運営者のロゴ', 'wp-neco' ) ) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- media() escapes.
		$kinds = array(
			'date'       => __( '日付のアーカイブ', 'wp-neco' ),
			'author'     => __( '投稿者のアーカイブ', 'wp-neco' ),
			'tag'        => __( 'タグのアーカイブ', 'wp-neco' ),
			'paged'      => __( '一覧の 2 ページ目以降', 'wp-neco' ),
			'attachment' => __( '添付ファイルのページ', 'wp-neco' ),
		);
		echo '<tr><th>' . esc_html__( '検索結果に表示しない一覧', 'wp-neco' ) . '</th><td><fieldset>';
		foreach ( $kinds as $kind => $label ) {
			echo '<label><input type="checkbox" name="noindex[]" value="' . esc_attr( $kind ) . '"' . checked( in_array( $kind, $s['noindex'], true ), true, false ) . '> ' . esc_html( $label ) . '</label><br>';
		}
		echo '<p class="description">' . esc_html__( '選んだページには noindex を付け、サイトマップからも外します。検索結果ページは WordPress が最初から noindex にしています。', 'wp-neco' ) . '</p></fieldset></td></tr>';
		echo '</tbody></table>';
		submit_button();
		echo '</form>';
	}

	/**
	 * Code form.
	 */
	private function render_code(): void {
		$c      = Settings::code();
		$places = array(
			'analytics' => array( __( 'アクセス解析', 'wp-neco' ), __( 'Google アナリティクス（gtag.js）などのコード。head のいちばん上に入ります。', 'wp-neco' ) ),
			'head'      => array( __( 'head に入れるコード', 'wp-neco' ), __( 'Search Console の確認タグ、AdSense・広告ネットワークの確認コードなど。', 'wp-neco' ) ),
			'bodyOpen'  => array( __( 'body の直後', 'wp-neco' ), __( 'Google タグマネージャーの noscript 部分など。', 'wp-neco' ) ),
			'footer'    => array( __( 'body の終わり', 'wp-neco' ), __( 'チャットや計測などの読み込みを後回しにしたいコード。', 'wp-neco' ) ),
		);
		$devices = array(
			'all'    => __( 'すべての端末', 'wp-neco' ),
			'pc'     => __( 'PC だけ', 'wp-neco' ),
			'mobile' => __( 'スマホ・タブレットだけ', 'wp-neco' ),
		);
		echo '<h2 id="neco-code">' . esc_html__( 'コードの挿入', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( '入力したコードはそのまま全ページに出力されます。信頼できる提供元のコードだけを貼ってください。編集画面・プレビュー・フィードには出力しません。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_code_insert' );
		echo '<input type="hidden" name="action" value="neco_code_insert"><table class="form-table" role="presentation"><tbody>';
		foreach ( $places as $place => $info ) {
			$item = $c['places'][ $place ];
			echo '<tr><th><label for="neco-code-' . esc_attr( $place ) . '">' . esc_html( $info[0] ) . '</label></th><td><textarea id="neco-code-' . esc_attr( $place ) . '" name="code[' . esc_attr( $place ) . ']" rows="5" class="large-text code" spellcheck="false">' . esc_textarea( $item['code'] ) . '</textarea><p class="description">' . esc_html( $info[1] ) . '</p><p><label>' . esc_html__( '出力する端末', 'wp-neco' ) . ' <select name="device[' . esc_attr( $place ) . ']">';
			foreach ( $devices as $value => $label ) {
				echo '<option value="' . esc_attr( $value ) . '"' . selected( $item['device'], $value, false ) . '>' . esc_html( $label ) . '</option>';
			}
			echo '</select></label></p>';
			if ( 'analytics' === $place ) {
				echo '<p><label><input type="checkbox" name="excludeAdmins" value="1"' . checked( $c['excludeAdmins'], true, false ) . '> ' . esc_html__( 'ログイン中の管理者・編集者には出力しない（自分のアクセスを数えない）', 'wp-neco' ) . '</label></p>';
			}
			echo '</td></tr>';
		}
		echo '</tbody></table><p class="description">' . esc_html__( '端末で分ける設定は WordPress の判定（wp_is_mobile）を使います。端末を区別しないページキャッシュを使っている場合は「すべての端末」にしてください。', 'wp-neco' ) . '</p>';
		submit_button( __( 'コードを保存', 'wp-neco' ) );
		echo '</form>';
	}
}
