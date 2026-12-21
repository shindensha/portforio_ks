<?php
/**
 * "WP-NECO → 広告" (design §7.9): register ads (AdSense structured input or HTML code),
 * enable / disable, delete, revision history, and the automatic insertion rules.
 * Only `neco_manage_ads` can open it.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Ads;

use WPNeco\Core\Admin\AdminPage;

defined( 'ABSPATH' ) || exit;

/**
 * Ads screen.
 */
final class AdminScreen {

	public const PAGE = 'wp-neco-ads';

	/**
	 * Hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 40 );
		add_action( 'admin_post_neco_ad_save', array( $this, 'save' ) );
		add_action( 'admin_post_neco_ad_delete', array( $this, 'delete' ) );
		add_action( 'admin_post_neco_ads_auto', array( $this, 'save_auto' ) );
		add_action( 'admin_post_neco_ads_autoads', array( $this, 'save_autoads' ) );
		add_action( 'admin_post_neco_ads_infeed', array( $this, 'save_infeed' ) );
	}

	/**
	 * Menu.
	 */
	public function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( '広告', 'wp-neco' ), __( '広告', 'wp-neco' ), 'neco_manage_ads', self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Redirect back.
	 *
	 * @param array<string,string|int> $args Query args.
	 */
	private function back( array $args ): void {
		wp_safe_redirect( add_query_arg( $args, admin_url( 'admin.php?page=' . self::PAGE ) ) );
		exit;
	}

	/**
	 * Check the capability and nonce.
	 *
	 * @param string $action Nonce action.
	 */
	private function guard( string $action ): void {
		if ( ! current_user_can( 'neco_manage_ads' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( $action );
	}

	/**
	 * Save an ad.
	 */
	public function save(): void {
		$this->guard( 'neco_ad_save' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified in guard().
		$id    = isset( $_POST['id'] ) ? absint( $_POST['id'] ) : 0;
		$input = isset( $_POST['ad'] ) && is_array( $_POST['ad'] ) ? wp_unslash( $_POST['ad'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- sanitized in Ads::save(); ad code is stored as entered by unfiltered_html users.
		// phpcs:enable
		$result = Ads::save( $id, (array) $input );
		if ( is_wp_error( $result ) ) {
			set_transient( 'neco_ads_error_' . get_current_user_id(), $result->get_error_message(), 60 );
			$this->back(
				array(
					'edit'       => $id ? $id : 'new',
					'neco_error' => 1,
				)
			);
		}
		$this->back( array( 'neco_saved' => 1 ) );
	}

	/**
	 * Delete an ad.
	 */
	public function delete(): void {
		$this->guard( 'neco_ad_delete' );
		Ads::delete( isset( $_POST['id'] ) ? absint( $_POST['id'] ) : 0 ); // phpcs:ignore WordPress.Security.NonceVerification.Missing -- verified in guard().
		$this->back( array( 'neco_deleted' => 1 ) );
	}

	/**
	 * Save the automatic insertion rules.
	 */
	public function save_auto(): void {
		$this->guard( 'neco_ads_auto' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified in guard().
		$list = static fn( string $key ): array => isset( $_POST[ $key ] ) ? array_map( 'sanitize_text_field', (array) wp_unslash( $_POST[ $key ] ) ) : array();
		$csv  = static fn( string $key ): array => isset( $_POST[ $key ] ) ? array_filter( array_map( 'absint', explode( ',', sanitize_text_field( wp_unslash( $_POST[ $key ] ) ) ) ) ) : array();
		update_option(
			AutoInsert::OPTION,
			array(
				'enabled'           => ! empty( $_POST['enabled'] ),
				'ads'               => array_map( 'absint', $list( 'ads' ) ),
				'postTypes'         => array_map( 'sanitize_key', $list( 'postTypes' ) ),
				'categories'        => array_map( 'absint', $list( 'categories' ) ),
				'excludeCategories' => array_map( 'absint', $list( 'excludeCategories' ) ),
				'tags'              => $csv( 'tags' ),
				'exclude'           => $csv( 'exclude' ),
				'position'          => isset( $_POST['position'] ) ? sanitize_key( wp_unslash( $_POST['position'] ) ) : 'first-h2',
				'nth'               => isset( $_POST['nth'] ) ? absint( $_POST['nth'] ) : 2,
				'max'               => isset( $_POST['max'] ) ? absint( $_POST['max'] ) : 3,
				'gap'               => isset( $_POST['gap'] ) ? absint( $_POST['gap'] ) : 5,
				'skipManual'        => ! empty( $_POST['skipManual'] ),
				'preview'           => ! empty( $_POST['preview'] ),
			),
			false
		);
		// phpcs:enable
		$this->back( array( 'neco_saved' => 1 ) );
	}

	/**
	 * Save the AdSense auto ads setting.
	 */
	public function save_autoads(): void {
		$this->guard( 'neco_ads_autoads' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified in guard().
		$client = isset( $_POST['client'] ) ? trim( sanitize_text_field( wp_unslash( $_POST['client'] ) ) ) : '';
		$value  = array(
			'enabled'       => ! empty( $_POST['enabled'] ),
			'client'        => $client,
			'excludeAdmins' => ! empty( $_POST['excludeAdmins'] ),
			'skip'          => isset( $_POST['skip'] ) ? array_map( 'sanitize_key', (array) wp_unslash( $_POST['skip'] ) ) : array(),
			'excludeIds'    => isset( $_POST['excludeIds'] ) ? array_values( array_filter( array_map( 'absint', explode( ',', sanitize_text_field( wp_unslash( $_POST['excludeIds'] ) ) ) ) ) ) : array(),
		);
		// phpcs:enable
		update_option( AutoAds::OPTION, $value, true );
		$clean = AutoAds::settings();
		if ( '' !== $client && '' === $clean['client'] ) {
			set_transient( 'neco_ads_error_' . get_current_user_id(), __( 'パブリッシャー ID は「ca-pub-」に続く数字の形で入力してください（例：ca-pub-1234567890123456）。', 'wp-neco' ), 60 );
			$this->back( array( 'neco_error' => 1 ) );
		}
		\WPNeco\Plugin::instance()->logger()->log(
			'ads.autoads',
			array(
				'enabled' => $clean['enabled'],
				'client'  => $clean['client'],
			)
		);
		$this->back( array( 'neco_saved' => 1 ) );
	}

	/**
	 * Save the ads between the posts of list pages.
	 */
	public function save_infeed(): void {
		$this->guard( 'neco_ads_infeed' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified in guard().
		$value = InFeed::clean(
			array(
				'enabled'  => ! empty( $_POST['enabled'] ),
				'adPc'     => isset( $_POST['adPc'] ) ? absint( $_POST['adPc'] ) : 0,
				'adMobile' => isset( $_POST['adMobile'] ) ? absint( $_POST['adMobile'] ) : 0,
				'every'    => isset( $_POST['every'] ) ? absint( $_POST['every'] ) : 4,
				'max'      => isset( $_POST['max'] ) ? absint( $_POST['max'] ) : 2,
				'views'    => isset( $_POST['views'] ) ? array_map( 'sanitize_key', (array) wp_unslash( $_POST['views'] ) ) : array(),
				'fullRow'  => ! empty( $_POST['fullRow'] ),
			)
		);
		// phpcs:enable
		update_option( InFeed::OPTION, $value, true );
		$this->back( array( 'neco_saved' => 1 ) );
	}

	/**
	 * Render.
	 */
	public function render(): void {
		if ( ! current_user_can( 'neco_manage_ads' ) ) {
			return;
		}
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- display only.
		$edit = isset( $_GET['edit'] ) ? sanitize_key( wp_unslash( $_GET['edit'] ) ) : '';
		echo '<div class="wrap"><h1 class="wp-heading-inline">' . esc_html__( '広告', 'wp-neco' ) . '</h1> ';
		echo '<a class="page-title-action" href="' . esc_url( admin_url( 'admin.php?page=' . self::PAGE . '&edit=new' ) ) . '">' . esc_html__( '新規追加', 'wp-neco' ) . '</a><hr class="wp-header-end">';
		if ( isset( $_GET['neco_saved'] ) ) {
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		if ( isset( $_GET['neco_deleted'] ) ) {
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '削除しました。公開ページからもすぐに消えます。', 'wp-neco' ) . '</p></div>';
		}
		if ( isset( $_GET['neco_error'] ) ) {
			echo '<div class="notice notice-error"><p>' . esc_html( (string) get_transient( 'neco_ads_error_' . get_current_user_id() ) ) . '</p></div>';
		}
		// phpcs:enable
		if ( '' !== $edit ) {
			$this->render_form( 'new' === $edit ? null : Ads::get( absint( $edit ) ) );
			echo '</div>';
			return;
		}
		$this->render_list();
		$this->render_autoads();
		$this->render_auto();
		$this->render_infeed();
		echo '</div>';
	}

	/**
	 * Ads list.
	 */
	private function render_list(): void {
		$ads = Ads::all();
		echo '<p>' . esc_html__( '登録した広告は、ブロック「WP-NECO 広告枠」で記事に配置するか、下の自動挿入で表示します。広告を無効にしたり削除したりすると、公開ページからすぐに消えます。編集者は広告を選んで配置できますが、コードには触れません。', 'wp-neco' ) . '</p>';
		echo '<table class="widefat striped"><thead><tr><th>' . esc_html__( '名前', 'wp-neco' ) . '</th><th>ID</th><th>' . esc_html__( '種類', 'wp-neco' ) . '</th><th>' . esc_html__( '表示端末', 'wp-neco' ) . '</th><th>' . esc_html__( '状態', 'wp-neco' ) . '</th><th>' . esc_html__( '変更履歴', 'wp-neco' ) . '</th><th></th></tr></thead><tbody>';
		if ( ! $ads ) {
			echo '<tr><td colspan="7">' . esc_html__( 'まだ広告がありません。', 'wp-neco' ) . '</td></tr>';
		}
		$devices = array(
			'all'     => __( 'すべて', 'wp-neco' ),
			'desktop' => __( 'PC・タブレット', 'wp-neco' ),
			'mobile'  => __( 'スマホ', 'wp-neco' ),
		);
		foreach ( $ads as $ad ) {
			$revisions = wp_get_post_revisions( $ad['id'], array( 'fields' => 'ids' ) );
			echo '<tr><td><a href="' . esc_url( admin_url( 'admin.php?page=' . self::PAGE . '&edit=' . $ad['id'] ) ) . '"><strong>' . esc_html( $ad['name'] ) . '</strong></a></td>';
			echo '<td>' . esc_html( (string) $ad['id'] ) . '</td><td>' . esc_html( 'adsense' === $ad['type'] ? 'AdSense' : 'HTML' ) . '</td><td>' . esc_html( $devices[ $ad['devices'] ] ) . '</td>';
			echo '<td>' . ( $ad['enabled'] ? '<span style="color:#008a20">' . esc_html__( '有効', 'wp-neco' ) . '</span>' : esc_html__( '無効', 'wp-neco' ) ) . '</td>';
			echo '<td>' . esc_html( sprintf( /* translators: %d: number of revisions */ __( '%d 件', 'wp-neco' ), count( $revisions ) ) ) . ( $revisions ? ' <a href="' . esc_url( admin_url( 'revision.php?revision=' . reset( $revisions ) ) ) . '">' . esc_html__( '比較', 'wp-neco' ) . '</a>' : '' ) . '</td>';
			echo '<td><form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" onsubmit="return confirm(\'' . esc_js( __( 'この広告を削除しますか？', 'wp-neco' ) ) . '\')">';
			wp_nonce_field( 'neco_ad_delete' );
			echo '<input type="hidden" name="action" value="neco_ad_delete"><input type="hidden" name="id" value="' . esc_attr( (string) $ad['id'] ) . '"><button class="button-link button-link-delete">' . esc_html__( '削除', 'wp-neco' ) . '</button></form></td></tr>';
		}
		echo '</tbody></table>';
	}

	/**
	 * Ad form.
	 *
	 * @param array<string,mixed>|null $ad Ad.
	 */
	private function render_form( ?array $ad ): void {
		$ad     = $ad ?? array(
			'id'        => 0,
			'name'      => '',
			'enabled'   => true,
			'type'      => 'adsense',
			'code'      => '',
			'client'    => '',
			'slot'      => '',
			'format'    => 'auto',
			'devices'   => 'all',
			'label'     => 'ad',
			'minHeight' => 250,
		);
		$select = static function ( string $name, string $value, array $options ): string {
			$html = '<select name="ad[' . esc_attr( $name ) . ']">';
			foreach ( $options as $key => $label ) {
				$html .= '<option value="' . esc_attr( $key ) . '"' . selected( $value, $key, false ) . '>' . esc_html( $label ) . '</option>';
			}
			return $html . '</select>';
		};
		echo '<h2>' . esc_html( $ad['id'] ? __( '広告を編集', 'wp-neco' ) : __( '広告を追加', 'wp-neco' ) ) . '</h2>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_ad_save' );
		echo '<input type="hidden" name="action" value="neco_ad_save"><input type="hidden" name="id" value="' . esc_attr( (string) $ad['id'] ) . '"><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th><label for="neco-ad-name">' . esc_html__( '名前', 'wp-neco' ) . '</label></th><td><input id="neco-ad-name" class="regular-text" name="ad[name]" value="' . esc_attr( $ad['name'] ) . '" required></td></tr>';
		echo '<tr><th>' . esc_html__( '状態', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="ad[enabled]" value="1"' . checked( $ad['enabled'], true, false ) . '> ' . esc_html__( '有効（公開ページに表示する）', 'wp-neco' ) . '</label></td></tr>';
		echo '<tr><th>' . esc_html__( '種類', 'wp-neco' ) . '</th><td>' . wp_kses(
			$select(
				'type',
				$ad['type'],
				array(
					'adsense' => __( 'Google AdSense（ID を入力）', 'wp-neco' ),
					'html'    => __( '広告コード（HTML）', 'wp-neco' ),
				)
			),
			array(
				'select' => array( 'name' => true ),
				'option' => array(
					'value'    => true,
					'selected' => true,
				),
			)
		) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in $select.
		echo '<tr><th>AdSense</th><td><label>' . esc_html__( 'パブリッシャー ID', 'wp-neco' ) . ' <input name="ad[client]" value="' . esc_attr( $ad['client'] ) . '" placeholder="ca-pub-0000000000000000"></label> <label>' . esc_html__( '広告ユニット ID', 'wp-neco' ) . ' <input name="ad[slot]" value="' . esc_attr( $ad['slot'] ) . '" placeholder="1234567890"></label> <label>' . esc_html__( '形式', 'wp-neco' ) . ' ' . wp_kses(
			$select(
				'format',
				$ad['format'],
				array(
					'auto'       => __( '自動', 'wp-neco' ),
					'fluid'      => 'fluid',
					'rectangle'  => __( '長方形', 'wp-neco' ),
					'horizontal' => __( '横長', 'wp-neco' ),
					'vertical'   => __( '縦長', 'wp-neco' ),
				)
			),
			array(
				'select' => array( 'name' => true ),
				'option' => array(
					'value'    => true,
					'selected' => true,
				),
			)
		) . '</label></td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in $select.
		echo '<tr><th><label for="neco-ad-code">' . esc_html__( '広告コード', 'wp-neco' ) . '</label></th><td><textarea id="neco-ad-code" name="ad[code]" rows="8" class="large-text code">' . esc_textarea( $ad['code'] ) . '</textarea><p class="description">' . esc_html__( '種類が「広告コード」のときに使います。コードはそのまま公開ページに出力されます（管理者のうち、HTML をそのまま扱える権限を持つ人だけが登録できます）。エディターではコードを実行せず、枠だけを表示します。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th>' . esc_html__( '表示する端末', 'wp-neco' ) . '</th><td>' . wp_kses(
			$select(
				'devices',
				$ad['devices'],
				array(
					'all'     => __( 'すべて', 'wp-neco' ),
					'desktop' => __( 'PC・タブレットだけ', 'wp-neco' ),
					'mobile'  => __( 'スマホだけ', 'wp-neco' ),
				)
			),
			array(
				'select' => array( 'name' => true ),
				'option' => array(
					'value'    => true,
					'selected' => true,
				),
			)
		) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in $select.
		echo '<tr><th>' . esc_html__( 'ラベル', 'wp-neco' ) . '</th><td>' . wp_kses(
			$select(
				'label',
				$ad['label'],
				array(
					'ad'   => __( '「広告」と表示', 'wp-neco' ),
					'pr'   => __( '「PR」と表示', 'wp-neco' ),
					'none' => __( '表示しない', 'wp-neco' ),
				)
			),
			array(
				'select' => array( 'name' => true ),
				'option' => array(
					'value'    => true,
					'selected' => true,
				),
			)
		) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in $select.
		echo '<tr><th><label for="neco-ad-minh">' . esc_html__( '最小の高さ', 'wp-neco' ) . '</label></th><td><input id="neco-ad-minh" type="number" min="0" max="1000" name="ad[minHeight]" value="' . esc_attr( (string) $ad['minHeight'] ) . '"> px <p class="description">' . esc_html__( '広告の読み込みでページがずれないように、先に場所を確保します（0 で確保しない）。', 'wp-neco' ) . '</p></td></tr>';
		echo '</tbody></table>';
		submit_button( __( '保存', 'wp-neco' ) );
		echo '</form><p><a href="' . esc_url( admin_url( 'admin.php?page=' . self::PAGE ) ) . '">' . esc_html__( '← 一覧に戻る', 'wp-neco' ) . '</a></p>';
	}

	/**
	 * AdSense auto ads.
	 */
	private function render_autoads(): void {
		$s     = AutoAds::settings();
		$raw   = get_option( AutoAds::OPTION, array() );
		$typed = is_array( $raw ) ? (string) ( $raw['client'] ?? '' ) : '';
		echo '<h2>' . esc_html__( 'AdSense 自動広告', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( 'パブリッシャー ID を入れるだけで、全ページに AdSense のコードを読み込みます。広告の数や位置は AdSense の管理画面（広告 → サイトごと → 自動広告）で調整します。上で登録した AdSense の広告ユニットと一緒に使っても、コードを二重に読み込みません。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_ads_autoads' );
		echo '<input type="hidden" name="action" value="neco_ads_autoads"><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '自動広告', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="enabled" value="1"' . checked( $s['enabled'], true, false ) . '> ' . esc_html__( '有効にする', 'wp-neco' ) . '</label></td></tr>';
		echo '<tr><th><label for="neco-ads-client">' . esc_html__( 'パブリッシャー ID', 'wp-neco' ) . '</label></th><td><input id="neco-ads-client" name="client" class="regular-text code" value="' . esc_attr( '' !== $s['client'] ? $s['client'] : $typed ) . '" placeholder="ca-pub-0000000000000000"><p class="description">' . esc_html__( 'AdSense の「アカウント → アカウント情報」に表示される ID です（pub-… だけでも構いません）。サイトの確認用コードとしても使えます。', 'wp-neco' ) . '</p></td></tr>';
		$skip = array(
			'front'   => __( 'トップページ', 'wp-neco' ),
			'page'    => __( '固定ページ', 'wp-neco' ),
			'archive' => __( 'カテゴリーなどの一覧ページ', 'wp-neco' ),
			'search'  => __( '検索結果ページ', 'wp-neco' ),
		);
		echo '<tr><th>' . esc_html__( '読み込まないページ', 'wp-neco' ) . '</th><td>';
		foreach ( $skip as $key => $label ) {
			echo '<label style="margin-right:1em"><input type="checkbox" name="skip[]" value="' . esc_attr( $key ) . '"' . checked( in_array( $key, $s['skip'], true ), true, false ) . '> ' . esc_html( $label ) . '</label>';
		}
		echo '<p><label>' . esc_html__( '除外する投稿・ページの ID（カンマ区切り）', 'wp-neco' ) . ' <input name="excludeIds" class="regular-text" value="' . esc_attr( implode( ',', $s['excludeIds'] ) ) . '"></label></p>';
		echo '<p class="description">' . esc_html__( 'お問い合わせやプライバシーポリシーなど、広告を出したくないページの ID を入れてください。404 ページとプレビューには読み込みません。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th>' . esc_html__( 'そのほか', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="excludeAdmins" value="1"' . checked( $s['excludeAdmins'], true, false ) . '> ' . esc_html__( 'ログイン中の管理者・編集者には読み込まない（自分の閲覧で表示回数を増やさない）', 'wp-neco' ) . '</label></td></tr>';
		echo '</tbody></table>';
		submit_button( __( '自動広告の設定を保存', 'wp-neco' ) );
		echo '</form>';
	}

	/**
	 * Automatic insertion rules.
	 */
	private function render_auto(): void {
		$rules = AutoInsert::rules();
		$ads   = Ads::all();
		$types = get_post_types( array( 'public' => true ), 'objects' );
		$cats  = get_categories( array( 'hide_empty' => false ) );
		echo '<h2>' . esc_html__( '自動挿入', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( '記事の本文に、ルールに従って広告を自動で入れます。記事のデータは書き換えません（表示するときだけ挿入）。フィード・抜粋・REST API には入りません。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_ads_auto' );
		echo '<input type="hidden" name="action" value="neco_ads_auto"><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '自動挿入', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="enabled" value="1"' . checked( $rules['enabled'], true, false ) . '> ' . esc_html__( '有効にする', 'wp-neco' ) . '</label></td></tr>';
		echo '<tr><th>' . esc_html__( '使う広告', 'wp-neco' ) . '</th><td>';
		foreach ( $ads as $ad ) {
			echo '<label style="margin-right:1em"><input type="checkbox" name="ads[]" value="' . esc_attr( (string) $ad['id'] ) . '"' . checked( in_array( $ad['id'], $rules['ads'], true ), true, false ) . '> ' . esc_html( $ad['name'] ) . ( $ad['enabled'] ? '' : esc_html__( '（無効）', 'wp-neco' ) ) . '</label>';
		}
		echo '<p class="description">' . esc_html__( '複数選ぶと、挿入する位置ごとに順番に使います。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th>' . esc_html__( '投稿タイプ', 'wp-neco' ) . '</th><td>';
		foreach ( $types as $type ) {
			if ( 'attachment' === $type->name ) {
				continue;
			}
			echo '<label style="margin-right:1em"><input type="checkbox" name="postTypes[]" value="' . esc_attr( $type->name ) . '"' . checked( in_array( $type->name, $rules['postTypes'], true ), true, false ) . '> ' . esc_html( $type->label ) . '</label>';
		}
		echo '</td></tr>';
		foreach ( array(
			'categories'        => __( '対象のカテゴリー（空ならすべて）', 'wp-neco' ),
			'excludeCategories' => __( '除外するカテゴリー', 'wp-neco' ),
		) as $key => $label ) {
			echo '<tr><th>' . esc_html( $label ) . '</th><td>';
			foreach ( $cats as $cat ) {
				echo '<label style="margin-right:1em"><input type="checkbox" name="' . esc_attr( $key ) . '[]" value="' . esc_attr( (string) $cat->term_id ) . '"' . checked( in_array( (int) $cat->term_id, $rules[ $key ], true ), true, false ) . '> ' . esc_html( $cat->name ) . '</label>';
			}
			echo '</td></tr>';
		}
		echo '<tr><th><label for="neco-ads-tags">' . esc_html__( '対象のタグ ID（カンマ区切り、空ならすべて）', 'wp-neco' ) . '</label></th><td><input id="neco-ads-tags" name="tags" class="regular-text" value="' . esc_attr( implode( ',', $rules['tags'] ) ) . '"></td></tr>';
		echo '<tr><th><label for="neco-ads-exclude">' . esc_html__( '除外する投稿 ID（カンマ区切り）', 'wp-neco' ) . '</label></th><td><input id="neco-ads-exclude" name="exclude" class="regular-text" value="' . esc_attr( implode( ',', $rules['exclude'] ) ) . '"></td></tr>';
		$positions = array(
			'first-h2'        => __( '最初の見出し（H2）の前', 'wp-neco' ),
			'before-toc'      => __( '目次の前（目次がない記事は最初の見出しの前）', 'wp-neco' ),
			'each-h2'         => __( '各見出し（H2）の前', 'wp-neco' ),
			'nth-h2'          => __( 'n 番目の見出し（H2）の前', 'wp-neco' ),
			'first-paragraph' => __( '最初の段落の後', 'wp-neco' ),
			'end'             => __( '本文の最後', 'wp-neco' ),
		);
		echo '<tr><th>' . esc_html__( '位置', 'wp-neco' ) . '</th><td><select name="position">';
		foreach ( $positions as $key => $label ) {
			echo '<option value="' . esc_attr( $key ) . '"' . selected( $rules['position'], $key, false ) . '>' . esc_html( $label ) . '</option>';
		}
		echo '</select> <label>n = <input type="number" name="nth" min="1" max="20" value="' . esc_attr( (string) $rules['nth'] ) . '"></label></td></tr>';
		echo '<tr><th>' . esc_html__( '上限と間隔', 'wp-neco' ) . '</th><td><label>' . esc_html__( '1記事に最大', 'wp-neco' ) . ' <input type="number" name="max" min="1" max="10" value="' . esc_attr( (string) $rules['max'] ) . '"> ' . esc_html__( '個', 'wp-neco' ) . '</label>　<label>' . esc_html__( '間隔は段落', 'wp-neco' ) . ' <input type="number" name="gap" min="0" max="50" value="' . esc_attr( (string) $rules['gap'] ) . '"> ' . esc_html__( 'つ以上', 'wp-neco' ) . '</label></td></tr>';
		echo '<tr><th>' . esc_html__( 'そのほか', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="skipManual" value="1"' . checked( $rules['skipManual'], true, false ) . '> ' . esc_html__( '広告枠を手動で置いた記事には自動で入れない', 'wp-neco' ) . '</label><br><label><input type="checkbox" name="preview" value="1"' . checked( $rules['preview'], true, false ) . '> ' . esc_html__( 'プレビューでも入れる', 'wp-neco' ) . '</label></td></tr>';
		echo '</tbody></table>';
		submit_button( __( '自動挿入の設定を保存', 'wp-neco' ) );
		echo '</form>';
	}

	/**
	 * Ads between the posts of list pages.
	 */
	private function render_infeed(): void {
		$s   = InFeed::settings();
		$ads = Ads::all();
		$pick = static function ( string $name, int $value ) use ( $ads ): string {
			$out = '<select name="' . esc_attr( $name ) . '"><option value="0">' . esc_html__( '（出さない）', 'wp-neco' ) . '</option>';
			foreach ( $ads as $ad ) {
				$out .= '<option value="' . esc_attr( (string) $ad['id'] ) . '"' . selected( $value, $ad['id'], false ) . '>' . esc_html( $ad['name'] . ( $ad['enabled'] ? '' : __( '（無効）', 'wp-neco' ) ) ) . '</option>';
			}
			return $out . '</select>';
		};
		echo '<h2>' . esc_html__( '一覧の中の広告', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( 'ブログのトップ・カテゴリーやタグの一覧・検索結果で、記事の並びの間に広告を入れます（ページの記事を表示する「クエリーループ」が対象）。PC 用とスマホ用で別の広告を選べます。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_ads_infeed' );
		echo '<input type="hidden" name="action" value="neco_ads_infeed"><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '一覧の中の広告', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="enabled" value="1"' . checked( $s['enabled'], true, false ) . '> ' . esc_html__( '有効にする', 'wp-neco' ) . '</label></td></tr>';
		echo '<tr><th>' . esc_html__( '広告', 'wp-neco' ) . '</th><td><p><label>' . esc_html__( 'PC（幅 782px 以上）', 'wp-neco' ) . ' ' . $pick( 'adPc', $s['adPc'] ) . '</label></p><p><label>' . esc_html__( 'スマホ（幅 781px 以下）', 'wp-neco' ) . ' ' . $pick( 'adMobile', $s['adMobile'] ) . '</label></p><p class="description">' . esc_html__( '同じ広告を両方に選ぶと、どの幅でも表示します。片方だけ選ぶと、もう片方の幅では出しません。', 'wp-neco' ) . '</p></td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $pick escapes.
		echo '<tr><th>' . esc_html__( '間隔と上限', 'wp-neco' ) . '</th><td><label>' . esc_html__( '記事', 'wp-neco' ) . ' <input type="number" name="every" min="1" max="20" value="' . esc_attr( (string) $s['every'] ) . '" style="width:5em"> ' . esc_html__( '件ごとに', 'wp-neco' ) . '</label>　<label>' . esc_html__( '1ページに最大', 'wp-neco' ) . ' <input type="number" name="max" min="1" max="10" value="' . esc_attr( (string) $s['max'] ) . '" style="width:5em"> ' . esc_html__( '個', 'wp-neco' ) . '</label><p class="description">' . esc_html__( '記事と記事の間にだけ入れます（一覧の最後には入れません）。', 'wp-neco' ) . '</p></td></tr>';
		$views = array(
			'home'    => __( 'ブログのトップ（投稿一覧）', 'wp-neco' ),
			'archive' => __( 'カテゴリー・タグ・日付などの一覧', 'wp-neco' ),
			'search'  => __( '検索結果', 'wp-neco' ),
		);
		echo '<tr><th>' . esc_html__( '入れるページ', 'wp-neco' ) . '</th><td>';
		foreach ( $views as $key => $label ) {
			echo '<label style="margin-right:1em"><input type="checkbox" name="views[]" value="' . esc_attr( $key ) . '"' . checked( in_array( $key, $s['views'], true ), true, false ) . '> ' . esc_html( $label ) . '</label>';
		}
		echo '</td></tr>';
		echo '<tr><th>' . esc_html__( '並べ方', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="fullRow" value="1"' . checked( $s['fullRow'], true, false ) . '> ' . esc_html__( 'カードを複数列で並べているときは、広告を横いっぱい（1行分）にする', 'wp-neco' ) . '</label><p class="description">' . esc_html__( 'オフにすると、広告がカード1枚分の場所に入ります。', 'wp-neco' ) . '</p></td></tr>';
		echo '</tbody></table>';
		submit_button( __( '一覧の中の広告の設定を保存', 'wp-neco' ) );
		echo '</form>';
	}
}
