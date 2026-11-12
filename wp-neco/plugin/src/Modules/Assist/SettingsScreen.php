<?php
/**
 * "WP-NECO → AIアシスト": connections, models and limits (design §7.7.3). Only
 * `neco_manage_assist` (administrators) can open it. Keys are write-only: the screen shows
 * a masked form, and keys set as wp-config constants cannot be changed here.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Assist;

use WPNeco\Core\Admin\AdminPage;
use WPNeco\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * Assist settings screen.
 */
final class SettingsScreen {

	public const PAGE   = 'wp-neco-assist';
	public const ACTION = 'neco_assist_settings';

	/**
	 * Attach hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 30 );
		add_action( 'admin_post_' . self::ACTION, array( $this, 'save' ) );
	}

	/**
	 * Register the menu.
	 */
	public function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( 'AIアシスト', 'wp-neco' ), __( 'AIアシスト', 'wp-neco' ), 'neco_manage_assist', self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Redirect back with a notice.
	 *
	 * @param string $notice Notice code.
	 */
	private function back( string $notice ): void {
		wp_safe_redirect(
			add_query_arg(
				array(
					'page'   => self::PAGE,
					'notice' => $notice,
				),
				admin_url( 'admin.php' )
			)
		);
		exit;
	}

	/**
	 * Save settings, keys, or fetch a model list.
	 */
	public function save(): void {
		if ( ! current_user_can( 'neco_manage_assist' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( self::ACTION );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified above.
		$fetch = isset( $_POST['fetch'] ) ? sanitize_key( wp_unslash( $_POST['fetch'] ) ) : '';
		if ( in_array( $fetch, Providers::SERVER, true ) ) {
			$result = Providers::fetch_models( $fetch );
			if ( is_wp_error( $result ) ) {
				set_transient( 'neco_assist_err_' . get_current_user_id(), $result->get_error_message(), 60 );
				$this->back( 'error' );
			}
			$this->back( 'models' );
		}

		$keys = isset( $_POST['key'] ) && is_array( $_POST['key'] ) ? wp_unslash( $_POST['key'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- keys are stored encrypted as typed; trimmed below.
		foreach ( Providers::SERVER as $p ) {
			if ( Providers::from_constant( $p ) ) {
				continue;
			}
			if ( ! empty( $_POST['remove'][ $p ] ) ) {
				Providers::save_key( $p, '' );
				continue;
			}
			$key = isset( $keys[ $p ] ) ? trim( (string) $keys[ $p ] ) : '';
			if ( '' !== $key ) {
				if ( ! preg_match( '/^[\x21-\x7e]{8,300}$/', $key ) ) {
					set_transient( 'neco_assist_err_' . get_current_user_id(), __( 'API キーの形式が正しくありません。', 'wp-neco' ), 60 );
					$this->back( 'error' );
				}
				if ( ! Providers::save_key( $p, $key ) ) {
					set_transient( 'neco_assist_err_' . get_current_user_id(), __( 'API キーを暗号化して保存できませんでした（sodium 拡張または鍵がありません）。', 'wp-neco' ), 60 );
					$this->back( 'error' );
				}
			}
		}

		$models = array();
		$posted = isset( $_POST['model'] ) && is_array( $_POST['model'] ) ? wp_unslash( $_POST['model'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- checked per value.
		foreach ( Providers::ALL as $p ) {
			$models[ $p ] = isset( $posted[ $p ] ) ? sanitize_text_field( (string) $posted[ $p ] ) : '';
		}
		update_option(
			Module::OPTION,
			array(
				'provider'   => isset( $_POST['provider'] ) ? sanitize_key( wp_unslash( $_POST['provider'] ) ) : '',
				'models'     => $models,
				'ollamaUrl'  => isset( $_POST['ollamaUrl'] ) ? esc_url_raw( wp_unslash( $_POST['ollamaUrl'] ) ) : '',
				'maxChars'   => isset( $_POST['maxChars'] ) ? absint( $_POST['maxChars'] ) : 12000,
				'hourly'     => isset( $_POST['hourly'] ) ? absint( $_POST['hourly'] ) : 30,
				'geminiFree' => ! empty( $_POST['geminiFree'] ),
			),
			false
		);
		// phpcs:enable
		$this->back( 'saved' );
	}

	/**
	 * Render the screen.
	 */
	public function render(): void {
		if ( ! current_user_can( 'neco_manage_assist' ) ) {
			return;
		}
		$settings = Module::settings();
		$labels   = Providers::labels();
		$secrets  = Plugin::instance()->secrets();
		$notice   = isset( $_GET['notice'] ) ? sanitize_key( wp_unslash( $_GET['notice'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'AIアシスト', 'wp-neco' ); ?></h1>
			<?php if ( 'saved' === $notice || 'models' === $notice ) : ?>
				<div class="notice notice-success is-dismissible"><p><?php echo esc_html( 'models' === $notice ? __( 'モデル一覧を取得しました。', 'wp-neco' ) : __( '保存しました。', 'wp-neco' ) ); ?></p></div>
			<?php elseif ( 'error' === $notice ) : ?>
				<div class="notice notice-error"><p><?php echo esc_html( (string) get_transient( 'neco_assist_err_' . get_current_user_id() ) ); ?></p></div>
			<?php endif; ?>
			<p><?php esc_html_e( 'エディターの「AIアシスト」パネルから、あなたが契約している AI に相談・操作ガイド・CSS 診断を依頼できます。AI はページを変更しません。利用料は各事業者との契約に従います。モデルは同梱せず、WP-NECO が学習に使うこともありません。', 'wp-neco' ); ?></p>
			<?php if ( ! $secrets->uses_dedicated_key() ) : ?>
				<div class="notice notice-warning inline"><p>
					<?php esc_html_e( 'API キーは WordPress のソルトから作った鍵で暗号化されます。データベースが漏れたときに備えて、wp-config.php に暗号化専用の定数 NECO_SECRET_KEY（32文字以上）を置くか、キー自体を定数（例：NECO_ASSIST_OPENAI_KEY）で設定することを推奨します。', 'wp-neco' ); ?>
				</p></div>
			<?php endif; ?>

			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="<?php echo esc_attr( self::ACTION ); ?>">
				<?php wp_nonce_field( self::ACTION ); ?>
				<h2><?php esc_html_e( '接続先', 'wp-neco' ); ?></h2>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><?php esc_html_e( '既定の接続先', 'wp-neco' ); ?></th>
						<td>
							<select name="provider">
								<option value=""><?php esc_html_e( '（利用者が選ぶ）', 'wp-neco' ); ?></option>
								<?php foreach ( Providers::ALL as $p ) : ?>
									<option value="<?php echo esc_attr( $p ); ?>" <?php selected( $settings['provider'], $p ); ?>><?php echo esc_html( $labels[ $p ] ); ?></option>
								<?php endforeach; ?>
							</select>
						</td>
					</tr>
					<?php foreach ( Providers::SERVER as $p ) : ?>
						<?php
						$list   = Providers::models( $p );
						$masked = Providers::masked( $p );
						?>
						<tr>
							<th scope="row"><?php echo esc_html( $labels[ $p ] ); ?></th>
							<td>
								<p>
									<?php if ( Providers::from_constant( $p ) ) : ?>
										<code><?php echo esc_html( Providers::constant_name( $p ) ); ?></code> — <?php echo esc_html( $masked ); ?>
									<?php else : ?>
										<label><?php esc_html_e( 'API キー', 'wp-neco' ); ?>
											<input type="password" name="key[<?php echo esc_attr( $p ); ?>]" value="" class="regular-text" autocomplete="new-password" placeholder="<?php echo esc_attr( '' !== $masked ? $masked : __( '未設定', 'wp-neco' ) ); ?>">
										</label>
										<?php if ( '' !== $masked ) : ?>
											<label><input type="checkbox" name="remove[<?php echo esc_attr( $p ); ?>]" value="1"> <?php esc_html_e( '削除する', 'wp-neco' ); ?></label>
										<?php endif; ?>
									<?php endif; ?>
								</p>
								<p>
									<label><?php esc_html_e( 'モデル', 'wp-neco' ); ?>
										<select name="model[<?php echo esc_attr( $p ); ?>]">
											<option value=""><?php esc_html_e( '（選択）', 'wp-neco' ); ?></option>
											<?php foreach ( $list['models'] as $model ) : ?>
												<option value="<?php echo esc_attr( (string) $model['id'] ); ?>" <?php selected( $settings['models'][ $p ], (string) $model['id'] ); ?>><?php echo esc_html( self::model_label( $model ) ); ?></option>
											<?php endforeach; ?>
											<?php if ( '' !== $settings['models'][ $p ] && ! in_array( $settings['models'][ $p ], array_column( $list['models'], 'id' ), true ) ) : ?>
												<option value="<?php echo esc_attr( $settings['models'][ $p ] ); ?>" selected><?php echo esc_html( $settings['models'][ $p ] ); ?></option>
											<?php endif; ?>
										</select>
									</label>
									<?php if ( Providers::configured( $p ) ) : ?>
										<button type="submit" class="button" name="fetch" value="<?php echo esc_attr( $p ); ?>"><?php esc_html_e( 'モデル一覧を取得', 'wp-neco' ); ?></button>
									<?php endif; ?>
								</p>
								<?php if ( $list['fetched'] ) : ?>
									<p class="description">
										<?php
										/* translators: %s: date and time */
										echo esc_html( sprintf( __( '一覧の取得：%s（事業者のモデル一覧 API から）。（画像／ツール／構造化出力）は API が返した対応状況で、「?」は不明です。', 'wp-neco' ), wp_date( 'Y-m-d H:i', $list['fetched'] ) ) );
										?>
									</p>
								<?php endif; ?>
								<?php if ( 'gemini' === $p ) : ?>
									<p><label><input type="checkbox" name="geminiFree" value="1" <?php checked( $settings['geminiFree'] ); ?>> <?php esc_html_e( '無料枠で使う（送信前の同意画面に「入力がサービス改善に使われる場合がある」旨を表示します）', 'wp-neco' ); ?></label></p>
								<?php endif; ?>
							</td>
						</tr>
					<?php endforeach; ?>
					<tr>
						<th scope="row"><?php echo esc_html( $labels['ollama'] ); ?></th>
						<td>
							<p><label><?php esc_html_e( 'URL', 'wp-neco' ); ?> <input type="url" name="ollamaUrl" value="<?php echo esc_attr( $settings['ollamaUrl'] ); ?>" class="regular-text"></label></p>
							<p><label><?php esc_html_e( '既定のモデル', 'wp-neco' ); ?> <input type="text" name="model[ollama]" value="<?php echo esc_attr( $settings['models']['ollama'] ); ?>" class="regular-text" placeholder="<?php esc_attr_e( '空欄なら編集者のPCにあるモデルから選びます', 'wp-neco' ); ?>"></label></p>
							<p class="description"><?php esc_html_e( '編集者のPCで動いているサーバーに、編集者のブラウザから直接接続します（このサーバーは経由しません）。127.0.0.1 / localhost のみ指定できます。Ollama では、このサイトのオリジンを OLLAMA_ORIGINS に追加する必要があります。', 'wp-neco' ); ?></p>
						</td>
					</tr>
				</table>

				<h2><?php esc_html_e( '上限', 'wp-neco' ); ?></h2>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="neco-assist-chars"><?php esc_html_e( '1回に送れる文字数', 'wp-neco' ); ?></label></th>
						<td><input id="neco-assist-chars" type="number" name="maxChars" min="1000" max="<?php echo esc_attr( (string) Module::MAX_CHARS_H ); ?>" step="500" value="<?php echo esc_attr( (string) $settings['maxChars'] ); ?>"> <?php esc_html_e( '文字（文脈・履歴を含む）', 'wp-neco' ); ?></td>
					</tr>
					<tr>
						<th scope="row"><label for="neco-assist-hourly"><?php esc_html_e( '1時間あたりの回数', 'wp-neco' ); ?></label></th>
						<td><input id="neco-assist-hourly" type="number" name="hourly" min="1" max="500" value="<?php echo esc_attr( (string) $settings['hourly'] ); ?>"> <?php esc_html_e( '回（利用者ごと）。タイムアウトは 60 秒です。', 'wp-neco' ); ?></td>
					</tr>
				</table>
				<?php submit_button(); ?>
			</form>
		</div>
		<?php
	}

	/**
	 * Model option label with capability marks.
	 *
	 * @param array<string,mixed> $model Model row.
	 */
	private static function model_label( array $model ): string {
		$label = (string) ( $model['label'] ?? $model['id'] );
		if ( $label !== $model['id'] ) {
			$label .= ' — ' . $model['id'];
		}
		$caps = is_array( $model['caps'] ?? null ) ? $model['caps'] : array();
		if ( $caps ) {
			$mark   = static function ( $v ): string {
				return null === $v ? '?' : ( $v ? '○' : '×' );
			};
			$label .= sprintf( '（%s／%s／%s）', $mark( $caps['image'] ?? null ), $mark( $caps['tools'] ?? null ), $mark( $caps['structured'] ?? null ) );
		}
		return $label;
	}
}
