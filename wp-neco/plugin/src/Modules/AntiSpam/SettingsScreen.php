<?php
/**
 * "WP-NECO → スパム対策" (design §7.11): limits, scoring thresholds, banned words, trusted
 * proxies and the optional Turnstile keys (the secret is stored with Secrets).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\AntiSpam;

use WPNeco\Core\Admin\AdminPage;
use WPNeco\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * AntiSpam settings.
 */
final class SettingsScreen {

	public const PAGE = 'wp-neco-antispam';

	/**
	 * Hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 45 );
		add_action( 'admin_post_neco_antispam', array( $this, 'save' ) );
	}

	/**
	 * Menu.
	 */
	public function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( 'スパム対策', 'wp-neco' ), __( 'スパム対策', 'wp-neco' ), 'neco_manage_spam', self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Save.
	 */
	public function save(): void {
		if ( ! current_user_can( 'neco_manage_spam' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_antispam' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified above.
		$num    = static fn( string $k, int $d ): int => isset( $_POST[ $k ] ) ? absint( $_POST[ $k ] ) : $d;
		$secret = isset( $_POST['secret'] ) ? trim( sanitize_text_field( wp_unslash( $_POST['secret'] ) ) ) : '';
		if ( '' !== $secret ) {
			Plugin::instance()->secrets()->put( 'antispam.turnstile', $secret );
		}
		if ( ! empty( $_POST['removeSecret'] ) ) {
			Plugin::instance()->secrets()->delete( 'antispam.turnstile' );
		}
		update_option(
			Guard::OPTION,
			array(
				'guestLimit' => $num( 'guestLimit', 5 ),
				'userLimit'  => $num( 'userLimit', 20 ),
				'window'     => $num( 'window', 600 ),
				'minSeconds' => $num( 'minSeconds', 4 ),
				'maxLinks'   => $num( 'maxLinks', 2 ),
				'words'      => isset( $_POST['words'] ) ? sanitize_textarea_field( wp_unslash( $_POST['words'] ) ) : '',
				'hold'       => $num( 'hold', 3 ),
				'spam'       => $num( 'spam', 6 ),
				'proxies'    => isset( $_POST['proxies'] ) ? sanitize_textarea_field( wp_unslash( $_POST['proxies'] ) ) : '',
				'turnstile'  => ! empty( $_POST['turnstile'] ),
				'siteKey'    => isset( $_POST['siteKey'] ) ? sanitize_text_field( wp_unslash( $_POST['siteKey'] ) ) : '',
			),
			false
		);
		// phpcs:enable
		wp_safe_redirect( admin_url( 'admin.php?page=' . self::PAGE . '&neco_saved=1' ) );
		exit;
	}

	/**
	 * Render.
	 */
	public function render(): void {
		if ( ! current_user_can( 'neco_manage_spam' ) ) {
			return;
		}
		$s   = Guard::settings();
		$raw = get_option( Guard::OPTION, array() );
		$raw = is_array( $raw ) ? $raw : array();
		$num = static fn( string $name, int $value, int $min, int $max ): string => '<input type="number" name="' . esc_attr( $name ) . '" min="' . $min . '" max="' . $max . '" value="' . esc_attr( (string) $value ) . '">';
		echo '<div class="wrap"><h1>' . esc_html__( 'スパム対策', 'wp-neco' ) . '</h1>';
		if ( isset( $_GET['neco_saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		echo '<p>' . esc_html__( 'WordPress 標準のコメント（フォームと REST API）を補助します。判定は承認を厳しくする方向にだけ働き、WordPress の承認設定やほかのプラグインの判断は変えません。判定の理由はコメント一覧の「スパム判定」列に表示され、通常どおり承認・復元できます。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_antispam' );
		echo '<input type="hidden" name="action" value="neco_antispam"><table class="form-table" role="presentation"><tbody>';
		$rate_row = '<tr><th>' . esc_html__( '送信回数の上限', 'wp-neco' ) . '</th><td>' . sprintf(
			/* translators: 1: seconds input, 2: guest input, 3: user input */
			esc_html__( '%1$s 秒あたり　ゲスト %2$s 件／ログイン中 %3$s 件まで', 'wp-neco' ),
			$num( 'window', $s['window'], 60, 3600 ),
			$num( 'guestLimit', $s['guestLimit'], 1, 100 ),
			$num( 'userLimit', $s['userLimit'], 1, 500 )
		) . '<p class="description">' . esc_html__( '上限を超えた送信は保存せず、少し待つよう案内します（429）。会社や学校など同じ回線の人が多いサイトでは、ゲストの上限を大きめにしてください。', 'wp-neco' ) . '</p></td></tr>';
		echo $rate_row; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- HTML contains only escaped labels and number inputs built by the local helper.
		$criteria_row = '<tr><th>' . esc_html__( '判定の基準', 'wp-neco' ) . '</th><td>' . sprintf(
			/* translators: 1: seconds, 2: links */
			esc_html__( '%1$s 秒未満で送信されたら加点　リンクが %2$s 個を超えたら加点', 'wp-neco' ),
			$num( 'minSeconds', $s['minSeconds'], 0, 60 ),
			$num( 'maxLinks', $s['maxLinks'], 0, 20 )
		) . '<br>' . sprintf(
			/* translators: 1: hold score, 2: spam score */
			esc_html__( '%1$s 点以上で承認待ち、%2$s 点以上でスパムとして隔離', 'wp-neco' ),
			$num( 'hold', $s['hold'], 1, 20 ),
			$num( 'spam', $s['spam'], 2, 30 )
		) . '<p class="description">' . esc_html__( '加点の目安：隠し欄への入力 5、速すぎる入力 2、リンクが多い 2〜4、禁止語 3（最大 6）、同じ内容の連投 3、フォームの確認値なし 1。1つの弱い兆候だけでは拒否しません。自動削除はしません。', 'wp-neco' ) . '</p></td></tr>';
		echo $criteria_row; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- HTML contains only escaped labels and number inputs built by the local helper.
		echo '<tr><th><label for="neco-spam-words">' . esc_html__( '禁止語', 'wp-neco' ) . '</label></th><td><textarea id="neco-spam-words" name="words" rows="5" class="large-text">' . esc_textarea( (string) ( $raw['words'] ?? '' ) ) . '</textarea><p class="description">' . esc_html__( '1行に1語（カンマ区切りも可）。日本語・英語どちらも使えます。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th><label for="neco-spam-proxies">' . esc_html__( '信頼するプロキシ', 'wp-neco' ) . '</label></th><td><textarea id="neco-spam-proxies" name="proxies" rows="2" class="large-text code">' . esc_textarea( (string) ( $raw['proxies'] ?? '' ) ) . '</textarea><p class="description">' . esc_html__( 'CDN やロードバランサーの IP アドレス。ここに書いた送信元からのときだけ X-Forwarded-For を使って送信者を数えます。分からない場合は空のままにしてください。', 'wp-neco' ) . '</p></td></tr>';
		$secret = Plugin::instance()->secrets()->mask( 'antispam.turnstile' );
		echo '<tr><th>Cloudflare Turnstile</th><td><label><input type="checkbox" name="turnstile" value="1"' . checked( ! empty( $raw['turnstile'] ), true, false ) . '> ' . esc_html__( 'コメントフォームで Turnstile を使う（任意）', 'wp-neco' ) . '</label><p><label>' . esc_html__( 'サイトキー', 'wp-neco' ) . ' <input class="regular-text" name="siteKey" value="' . esc_attr( $s['siteKey'] ) . '"></label></p><p><label>' . esc_html__( 'シークレットキー', 'wp-neco' ) . ' <input type="password" class="regular-text" name="secret" autocomplete="new-password" placeholder="' . esc_attr( '' !== $secret ? $secret : __( '未設定', 'wp-neco' ) ) . '"></label>' . ( '' !== $secret ? ' <label><input type="checkbox" name="removeSecret" value="1"> ' . esc_html__( '削除する', 'wp-neco' ) . '</label>' : '' ) . '</p><p class="description">' . esc_html__( 'サーバーで確認（ホスト名・用途も照合）します。確認サービスに接続できないときは、コメントを承認待ちに回します。訪問者の IP アドレスは送りません。', 'wp-neco' ) . '</p></td></tr>';
		echo '</tbody></table>';
		submit_button();
		echo '</form></div>';
	}
}
