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
	 * Where the site stands and the steps from choosing an AI to asking it in the editor
	 * (like the translation page's guide).
	 *
	 * @param array<string,mixed> $settings Assist settings.
	 * @param bool                $dedicated Whether a dedicated encryption key is set.
	 */
	public static function guide( array $settings, bool $dedicated ): void {
		$configured = array_values( array_filter( Providers::SERVER, array( Providers::class, 'configured' ) ) );
		$local      = 'ollama' === $settings['provider'] || '' !== (string) ( $settings['models']['ollama'] ?? '' );
		$provider   = (string) $settings['provider'];
		$connected  = (bool) $configured || $local;
		$model      = '' !== $provider && ( 'ollama' === $provider || '' !== (string) ( $settings['models'][ $provider ] ?? '' ) );
		$ready      = $connected && $model;
		$labels     = Providers::labels();
		$state      = static function ( bool $done, string $text, string $todo = '' ): string {
			return sprintf(
				'<li class="%1$s"><span class="dashicons %2$s" aria-hidden="true"></span> %3$s <strong>%4$s</strong></li>',
				$done ? 'is-done' : 'is-todo',
				$done ? 'dashicons-yes-alt' : 'dashicons-marker',
				esc_html( $text ),
				$done ? esc_html__( '（完了）', 'wp-neco' ) : esc_html( '' !== $todo ? $todo : __( '（まだ）', 'wp-neco' ) )
			);
		};
		$step       = static function ( string $title, string $body, string $extra = '' ): void {
			printf( '<li><strong>%1$s</strong><br>%2$s%3$s</li>', esc_html( $title ), $body, $extra ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts below.
		};
		$link       = static fn( string $url, string $text ): string => '<a href="' . esc_url( $url ) . '" target="_blank" rel="noopener noreferrer">' . esc_html( $text ) . '</a>';

		echo '<style>.neco-ai-guide{max-width:880px;margin:16px 0;padding:16px 20px;border:1px solid #c3c4c7;border-radius:4px;background:#fff}.neco-ai-guide h2{margin-top:0}.neco-ai-guide ol>li{margin-bottom:14px}.neco-ai-guide ul.neco-ai-providers{list-style:disc;margin:6px 0 6px 20px}.neco-ai-status{list-style:none;margin:0 0 12px;padding:0}.neco-ai-status li{margin:4px 0}.neco-ai-status .is-done .dashicons{color:#008a20}.neco-ai-status .is-todo .dashicons{color:#996800}.neco-ai-guide details summary{cursor:pointer;font-weight:600;font-size:14px}.neco-ai-guide code{font-size:12px}</style>';
		echo '<div class="neco-ai-guide">';
		echo '<h2>' . esc_html__( 'AI と連携する手順', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( 'AI 連携は「使う AI を決める」→「その AI の API キーを取る」→「この画面に登録してモデルを選ぶ」→「エディターの AIアシスト パネルで相談する」の流れです。いまの状態：', 'wp-neco' ) . '</p>';
		echo '<ul class="neco-ai-status">';
		echo $state( $connected, $connected ? sprintf( /* translators: %s: provider names */ __( '接続先を登録（いま：%s）', 'wp-neco' ), implode( '・', array_map( static fn( $p ) => $labels[ $p ], $configured ) ) . ( $local ? ( $configured ? '・' : '' ) . 'Ollama' : '' ) ) : __( '接続先（API キーまたはローカルLLM）を登録', 'wp-neco' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in $state.
		echo $state( $model, __( '既定の接続先とモデルを選ぶ', 'wp-neco' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in $state.
		echo $state( $dedicated, __( '暗号化専用の鍵（NECO_SECRET_KEY）を設定', 'wp-neco' ), __( '（推奨・任意）', 'wp-neco' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in $state.
		echo '</ul>';
		printf( '<details%s><summary>%s</summary>', $ready ? '' : ' open', esc_html__( '手順を表示する', 'wp-neco' ) );
		echo '<ol>';
		$step(
			__( '使う AI を決める', 'wp-neco' ),
			esc_html__( '次のどれか1つあれば使えます。API の利用料は、ChatGPT Plus などの月額サービスとは別の契約（使った分だけの支払い）です。', 'wp-neco' )
			. '<ul class="neco-ai-providers">'
			. '<li><strong>OpenAI</strong> — ' . esc_html__( 'ChatGPT の会社の API。支払い方法の登録（前払いのクレジット）が必要です。', 'wp-neco' ) . '</li>'
			. '<li><strong>Anthropic（Claude）</strong> — ' . esc_html__( 'Claude の API。支払い方法の登録（前払いのクレジット）が必要です。', 'wp-neco' ) . '</li>'
			. '<li><strong>Google Gemini</strong> — ' . esc_html__( '無料枠があります（無料枠では入力がサービス改善に使われる場合があります）。', 'wp-neco' ) . '</li>'
			. '<li><strong>Ollama</strong> — ' . esc_html__( '自分の PC で動かす無料の AI。文章を外部に送りません。性能は PC に左右されます。', 'wp-neco' ) . '</li>'
			. '</ul>'
		);
		$step(
			__( 'API キーを取る', 'wp-neco' ),
			esc_html__( '各社の管理画面にサインインして、API キーを作ります。キーは作ったときに一度しか表示されないので、すぐにコピーしてください。キーはパスワードと同じです。人に見せたり、メールやチャットに貼ったりしないでください。', 'wp-neco' )
			. '<ul class="neco-ai-providers">'
			. '<li>OpenAI：' . $link( 'https://platform.openai.com/api-keys', 'platform.openai.com/api-keys' ) . ' ' . esc_html__( 'で「Create new secret key」。支払いは「Billing」から。', 'wp-neco' ) . '</li>'
			. '<li>Anthropic：' . $link( 'https://console.anthropic.com/settings/keys', 'console.anthropic.com/settings/keys' ) . ' ' . esc_html__( 'で「Create Key」。支払いは「Billing」から。', 'wp-neco' ) . '</li>'
			. '<li>Google Gemini：' . $link( 'https://aistudio.google.com/apikey', 'aistudio.google.com/apikey' ) . ' ' . esc_html__( '（Google AI Studio）で「API キーを作成」。', 'wp-neco' ) . '</li>'
			. '<li>Ollama：' . $link( 'https://ollama.com/download', 'ollama.com/download' ) . ' ' . esc_html__( 'からインストールし、ターミナルで ollama pull モデル名（例：ollama pull qwen2.5）を実行します。キーは要りませんが、環境変数 OLLAMA_ORIGINS にこのサイトのアドレスを入れて Ollama を起動し直してください（ブラウザから接続するため）。', 'wp-neco' ) . ' <code>' . esc_html( (string) wp_parse_url( home_url(), PHP_URL_SCHEME ) . '://' . (string) wp_parse_url( home_url(), PHP_URL_HOST ) ) . '</code></li>'
			. '</ul>'
		);
		$step(
			__( 'キーをこの画面に登録する', 'wp-neco' ),
			esc_html__( '下の「接続先」の各社の「API キー」に貼り付けて「変更を保存」を押します。保存したキーは暗号化され、画面には伏せ字でしか表示されません。Ollama は「URL」（ふつうは http://localhost:11434 のまま）を確かめます。', 'wp-neco' )
			. '<br>' . esc_html__( 'より安全にするには、サーバーの wp-config.php にキーを書く方法もあります（この画面では変更できなくなります）：', 'wp-neco' )
			. " <code>define( '" . esc_html( Providers::constant_name( 'openai' ) ) . "', '…' );</code>"
			. ' ' . esc_html__( '（Anthropic は NECO_ASSIST_ANTHROPIC_KEY、Gemini は NECO_ASSIST_GEMINI_KEY）。あわせて、暗号化専用の鍵 NECO_SECRET_KEY（32文字以上のでたらめな文字列）を置くことをおすすめします。', 'wp-neco' )
		);
		$step(
			__( 'モデルを選ぶ', 'wp-neco' ),
			esc_html__( 'キーを保存すると「モデル一覧を取得」ボタンが出ます。押すと、その会社で使えるモデルが一覧に入るので、使うモデルを選びます。一覧の（画像／ツール／構造化出力）は、画面写真を読めるか・操作の提案ができるか・決まった形で答えられるかの目安です。迷ったら各社のおすすめの最新モデルを選んでください。最後に「既定の接続先」を選んで保存します。', 'wp-neco' )
		);
		$step(
			__( '使いすぎを防ぐ上限を決める', 'wp-neco' ),
			esc_html__( '下の「上限」で、1回に送る文字数と、1人が1時間に使える回数を決めます。利用料は送った文字数（トークン）で決まるので、まずは小さめの値で始めて、各社の管理画面で利用料を確かめてください。', 'wp-neco' )
		);
		$step(
			__( 'エディターで使う', 'wp-neco' ),
			esc_html__( '投稿・固定ページの編集画面で、右上の「AIアシスト」を開きます。相談したいことを書いて送ると、送る内容の確認が出たあとで答えが返ります。AI はページを書き換えません。提案された変更は、内容を確かめてから自分で反映してください。', 'wp-neco' )
		);
		$step(
			__( 'うまくいかないとき', 'wp-neco' ),
			esc_html__( '「認証に失敗」：キーの貼り間違いか、キーが削除されています。作り直して登録し直してください。「上限」「残高」：各社の管理画面で支払い設定と利用上限を確かめてください。Ollama に接続できない：Ollama が起動しているか、OLLAMA_ORIGINS にこのサイトのアドレスが入っているかを確かめてください。答えが返らない：1回60秒で打ち切ります。送る文字数を減らしてください。', 'wp-neco' )
		);
		echo '</ol></details></div>';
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
			<?php self::guide( $settings, $secrets->uses_dedicated_key() ); ?>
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
