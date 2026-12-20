<?php
/**
 * 「WP-NECO → バックアップ」: download WP-NECO settings as a JSON file and restore them (on this
 * site or another). Restored values go through the same checks as the settings screens. Before
 * a restore the replaced settings are kept, so the last restore can be undone.
 *
 * Not included: ads (the ad codes), posts and pages, images, Global Styles (theme design) and
 * keys of external services.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Admin;

use WPNeco\Modules\Ads\AutoAds;
use WPNeco\Modules\Ads\AutoInsert;
use WPNeco\Modules\Ads\InFeed;
use WPNeco\Modules\Article\Settings as ArticleSettings;
use WPNeco\Modules\Blocks\Toc;
use WPNeco\Modules\Layout\HeaderStudioSettings;
use WPNeco\Modules\Layout\PartRules;
use WPNeco\Modules\Seo\Settings as SeoSettings;

defined( 'ABSPATH' ) || exit;

/**
 * Settings backup and restore.
 */
final class Backup {

	public const PAGE     = 'wp-neco-backup';
	public const FORMAT   = 1;
	public const UNDO     = 'neco_backup_undo';
	public const MAX_SIZE = 2097152;

	/**
	 * Hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 90 );
		add_action( 'admin_post_neco_backup_export', array( $this, 'export' ) );
		add_action( 'admin_post_neco_backup_import', array( $this, 'import' ) );
		add_action( 'admin_post_neco_backup_undo', array( $this, 'undo' ) );
	}

	/**
	 * Groups of settings: label, the capability needed, and options with their cleaners.
	 *
	 * @return array<string,array{label:string,cap:string,options:array<string,callable>}>
	 */
	public static function groups(): array {
		return array(
			'header'  => array(
				'label'   => __( 'ヘッダー・フッター（ヘッダースタジオ、スマホ下部の固定バー）', 'wp-neco' ),
				'cap'     => 'neco_edit_site_design',
				'options' => array( HeaderStudioSettings::OPTION => array( HeaderStudioSettings::class, 'clean' ) ),
			),
			'parts'   => array(
				'label'   => __( 'ヘッダー・フッターの切り替えルール', 'wp-neco' ),
				'cap'     => 'neco_edit_site_design',
				'options' => array( PartRules::OPTION => array( PartRules::class, 'clean' ) ),
			),
			'toc'     => array(
				'label'   => __( '目次', 'wp-neco' ),
				'cap'     => 'neco_manage_settings',
				'options' => array( Toc::OPTION => array( Toc::class, 'clean' ) ),
			),
			'article' => array(
				'label'   => __( '記事まわり（アイキャッチの代わりの画像・関連記事・シェアボタン・閲覧数・PR 表記・ふきだしの話す人）', 'wp-neco' ),
				'cap'     => 'neco_manage_settings',
				'options' => array(
					ArticleSettings::OPTION                         => array( ArticleSettings::class, 'clean' ),
					\WPNeco\Modules\Article\Speakers::OPTION => array( \WPNeco\Modules\Article\Speakers::class, 'clean' ),
				),
			),
			'seo'     => array(
				'label'   => __( 'SEO', 'wp-neco' ),
				'cap'     => 'neco_manage_seo',
				'options' => array( SeoSettings::OPTION => array( SeoSettings::class, 'clean' ) ),
			),
			'code'    => array(
				'label'   => __( '計測・確認用コード（アクセス解析など）', 'wp-neco' ),
				'cap'     => 'neco_insert_code',
				'options' => array( SeoSettings::CODE_OPTION => array( SeoSettings::class, 'code_clean' ) ),
			),
			'ads'     => array(
				'label'   => __( '広告の設定（自動挿入・AdSense 自動広告・一覧の中の広告）', 'wp-neco' ),
				'cap'     => 'neco_manage_ads',
				'options' => array(
					AutoInsert::OPTION => array( AutoInsert::class, 'clean' ),
					AutoAds::OPTION    => array( AutoAds::class, 'clean' ),
					InFeed::OPTION     => array( InFeed::class, 'clean' ),
				),
			),
		);
	}

	/**
	 * Groups the current user may export and restore.
	 *
	 * @return array<string,array{label:string,cap:string,options:array<string,callable>}>
	 */
	public static function allowed(): array {
		return array_filter( self::groups(), static fn( array $group ): bool => current_user_can( $group['cap'] ) );
	}

	/**
	 * Current settings of the groups (cleaned; options never saved are left out).
	 *
	 * @param string[] $keys Group keys.
	 * @return array<string,array<string,mixed>>
	 */
	public static function collect( array $keys ): array {
		$out    = array();
		$groups = self::groups();
		foreach ( $keys as $key ) {
			if ( ! isset( $groups[ $key ] ) ) {
				continue;
			}
			foreach ( $groups[ $key ]['options'] as $option => $clean ) {
				$value = get_option( $option, null );
				if ( is_array( $value ) ) {
					$out[ $key ][ $option ] = call_user_func( $clean, $value );
				}
			}
		}
		return $out;
	}

	/**
	 * The backup file contents.
	 *
	 * @param string[] $keys Group keys.
	 * @return array<string,mixed>
	 */
	public static function document( array $keys ): array {
		return array(
			'plugin'   => 'wp-neco',
			'format'   => self::FORMAT,
			'version'  => defined( 'NECO_VERSION' ) ? NECO_VERSION : '',
			'exported' => gmdate( 'c' ),
			'site'     => home_url( '/' ),
			'groups'   => (object) self::collect( $keys ),
		);
	}

	/**
	 * Read a backup file. Returns the groups, or an error message.
	 *
	 * @param string $json File contents.
	 * @return array<string,array<string,mixed>>|string
	 */
	public static function parse( string $json ) {
		if ( strlen( $json ) > self::MAX_SIZE ) {
			return __( 'ファイルが大きすぎます。', 'wp-neco' );
		}
		$data = json_decode( $json, true );
		if ( ! is_array( $data ) || 'wp-neco' !== ( $data['plugin'] ?? '' ) || ! isset( $data['groups'] ) || ! is_array( $data['groups'] ) ) {
			return __( 'WP-NECO のバックアップファイルではありません。', 'wp-neco' );
		}
		if ( (int) ( $data['format'] ?? 0 ) > self::FORMAT ) {
			return __( 'このファイルは新しい WP-NECO で作られています。プラグインを更新してから復元してください。', 'wp-neco' );
		}
		return $data['groups'];
	}

	/**
	 * Restore groups. Each value goes through its cleaner; groups the user may not change, and
	 * options not in the file, are left as they are.
	 *
	 * @param array<string,array<string,mixed>> $groups Groups from the file.
	 * @param string[]                          $keys   Groups chosen.
	 * @return array{restored:string[],skipped:string[]}
	 */
	public static function restore( array $groups, array $keys ): array {
		$all      = self::groups();
		$restored = array();
		$skipped  = array();
		foreach ( $keys as $key ) {
			if ( ! isset( $all[ $key ] ) ) {
				continue;
			}
			if ( ! current_user_can( $all[ $key ]['cap'] ) || ! isset( $groups[ $key ] ) || ! is_array( $groups[ $key ] ) ) {
				$skipped[] = $key;
				continue;
			}
			$done = false;
			foreach ( $all[ $key ]['options'] as $option => $clean ) {
				if ( isset( $groups[ $key ][ $option ] ) && is_array( $groups[ $key ][ $option ] ) ) {
					update_option( $option, call_user_func( $clean, $groups[ $key ][ $option ] ), true );
					$done = true;
				}
			}
			if ( $done ) {
				$restored[] = $key;
			} else {
				$skipped[] = $key;
			}
		}
		return array(
			'restored' => $restored,
			'skipped'  => $skipped,
		);
	}

	/**
	 * Menu.
	 */
	public function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( 'バックアップ', 'wp-neco' ), __( 'バックアップ', 'wp-neco' ), 'neco_manage_settings', self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Chosen group keys from the form.
	 */
	private function chosen(): array {
		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- verified by the callers.
		$raw = isset( $_POST['groups'] ) ? array_map( 'sanitize_key', (array) wp_unslash( $_POST['groups'] ) ) : array();
		return array_values( array_intersect( array_keys( self::allowed() ), $raw ) );
	}

	/**
	 * Back to the screen with a message.
	 *
	 * @param string $type    success | error.
	 * @param string $message Message.
	 */
	private function back( string $type, string $message ): void {
		set_transient(
			'neco_backup_notice_' . get_current_user_id(),
			array(
				'type'    => $type,
				'message' => $message,
			),
			120
		);
		wp_safe_redirect( admin_url( 'admin.php?page=' . self::PAGE ) );
		exit;
	}

	/**
	 * Download the backup file.
	 */
	public function export(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_backup_export' );
		$keys = $this->chosen();
		if ( ! $keys ) {
			$this->back( 'error', __( '書き出す設定を選んでください。', 'wp-neco' ) );
		}
		$host = (string) wp_parse_url( home_url(), PHP_URL_HOST );
		$name = 'wp-neco-settings-' . sanitize_file_name( '' !== $host ? $host : 'site' ) . '-' . gmdate( 'Ymd-His' ) . '.json';
		nocache_headers();
		header( 'Content-Type: application/json; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="' . $name . '"' );
		echo wp_json_encode( self::document( $keys ), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON download.
		\WPNeco\Plugin::instance()->logger()->log( 'backup.export', array( 'groups' => $keys ) );
		exit;
	}

	/**
	 * Restore from an uploaded file.
	 */
	public function import(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_backup_import' );
		$keys = $this->chosen();
		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized,WordPress.Security.ValidatedSanitizedInput.MissingUnslash -- file path from PHP, read below.
		$file = isset( $_FILES['backup']['tmp_name'] ) ? (string) $_FILES['backup']['tmp_name'] : '';
		if ( '' === $file || ! is_uploaded_file( $file ) ) {
			$this->back( 'error', __( 'バックアップファイルを選んでください。', 'wp-neco' ) );
		}
		$groups = self::parse( (string) file_get_contents( $file ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- uploaded file.
		if ( is_string( $groups ) ) {
			$this->back( 'error', $groups );
		}
		if ( ! $keys ) {
			$this->back( 'error', __( '復元する設定を選んでください。', 'wp-neco' ) );
		}
		// Keep what is replaced, so this restore can be undone.
		update_option(
			self::UNDO,
			array(
				'time'   => time(),
				'user'   => get_current_user_id(),
				'groups' => self::collect( array_values( array_intersect( $keys, array_keys( $groups ) ) ) ),
				'empty'  => array_values( array_diff( array_intersect( $keys, array_keys( $groups ) ), array_keys( self::collect( $keys ) ) ) ),
			),
			false
		);
		$result = self::restore( $groups, $keys );
		\WPNeco\Plugin::instance()->logger()->log( 'backup.import', $result );
		$this->back( $result['restored'] ? 'success' : 'error', $this->summary( $result ) );
	}

	/**
	 * Undo the last restore.
	 */
	public function undo(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_backup_undo' );
		$undo = get_option( self::UNDO, array() );
		if ( ! is_array( $undo ) || empty( $undo['time'] ) ) {
			$this->back( 'error', __( '元に戻せる復元はありません。', 'wp-neco' ) );
		}
		$groups = is_array( $undo['groups'] ?? null ) ? $undo['groups'] : array();
		$result = self::restore( $groups, array_keys( $groups ) );
		// Settings that did not exist before the restore are removed again.
		$all = self::groups();
		foreach ( (array) ( $undo['empty'] ?? array() ) as $key ) {
			if ( isset( $all[ $key ] ) && current_user_can( $all[ $key ]['cap'] ) ) {
				foreach ( array_keys( $all[ $key ]['options'] ) as $option ) {
					delete_option( $option );
				}
				$result['restored'][] = $key;
			}
		}
		delete_option( self::UNDO );
		\WPNeco\Plugin::instance()->logger()->log( 'backup.undo', $result );
		$this->back( 'success', __( '復元する前の設定に戻しました。', 'wp-neco' ) );
	}

	/**
	 * Message after a restore.
	 *
	 * @param array{restored:string[],skipped:string[]} $result Result.
	 */
	private function summary( array $result ): string {
		$groups = self::groups();
		$names  = static fn( array $keys ): string => implode( '、', array_map( static fn( string $key ): string => $groups[ $key ]['label'] ?? $key, $keys ) );
		$text   = $result['restored']
			/* translators: %s: setting groups */
			? sprintf( __( '復元しました：%s', 'wp-neco' ), $names( $result['restored'] ) )
			: __( '復元できる設定がありませんでした。', 'wp-neco' );
		if ( $result['skipped'] ) {
			/* translators: %s: setting groups */
			$text .= ' ' . sprintf( __( '（ファイルに含まれていない・権限がないため、そのままにした設定：%s）', 'wp-neco' ), $names( $result['skipped'] ) );
		}
		return $text;
	}

	/**
	 * Group checkboxes.
	 */
	private function checkboxes(): string {
		$out = '';
		foreach ( self::allowed() as $key => $group ) {
			$out .= '<label style="display:block;margin:.3em 0"><input type="checkbox" name="groups[]" value="' . esc_attr( $key ) . '" checked> ' . esc_html( $group['label'] ) . '</label>';
		}
		return $out;
	}

	/**
	 * Render.
	 */
	public function render(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			return;
		}
		echo '<div class="wrap"><h1>' . esc_html__( 'バックアップ', 'wp-neco' ) . '</h1>';
		$notice = get_transient( 'neco_backup_notice_' . get_current_user_id() );
		if ( is_array( $notice ) ) {
			delete_transient( 'neco_backup_notice_' . get_current_user_id() );
			echo '<div class="notice notice-' . ( 'success' === $notice['type'] ? 'success' : 'error' ) . ' is-dismissible"><p>' . esc_html( (string) $notice['message'] ) . '</p></div>';
		}
		echo '<p>' . esc_html__( 'WP-NECO の設定をファイル（JSON）に書き出して、あとで戻したり、別のサイトに同じ設定を入れたりできます。', 'wp-neco' ) . '</p>';
		echo '<p class="description">' . esc_html__( '含まれないもの：広告そのもの（広告コード）、投稿・固定ページ、画像、サイトエディターのデザイン（グローバルスタイル）、外部サービスのキー。画像を選んだ設定は、別のサイトでは画像を選び直してください。', 'wp-neco' ) . '</p>';

		echo '<h2>' . esc_html__( '書き出す', 'wp-neco' ) . '</h2>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_backup_export' );
		echo '<input type="hidden" name="action" value="neco_backup_export"><fieldset>' . $this->checkboxes() . '</fieldset>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in checkboxes().
		submit_button( __( 'ファイルをダウンロード', 'wp-neco' ), 'secondary' );
		echo '</form>';

		echo '<h2>' . esc_html__( '復元する', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( '選んだ設定を、ファイルの内容で置き換えます。ファイルに含まれていない設定は変わりません。', 'wp-neco' ) . '</p>';
		echo '<form method="post" enctype="multipart/form-data" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_backup_import' );
		echo '<input type="hidden" name="action" value="neco_backup_import"><p><input type="file" name="backup" accept=".json,application/json" required></p><fieldset>' . $this->checkboxes() . '</fieldset>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in checkboxes().
		submit_button( __( '復元する', 'wp-neco' ) );
		echo '</form>';

		$undo = get_option( self::UNDO, array() );
		if ( is_array( $undo ) && ! empty( $undo['time'] ) ) {
			echo '<h2>' . esc_html__( '直前の復元を取り消す', 'wp-neco' ) . '</h2>';
			/* translators: %s: date and time */
			echo '<p>' . esc_html( sprintf( __( '%s の復元の前の設定に戻します。', 'wp-neco' ), wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), (int) $undo['time'] ) ) ) . '</p>';
			echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
			wp_nonce_field( 'neco_backup_undo' );
			echo '<input type="hidden" name="action" value="neco_backup_undo">';
			submit_button( __( '元に戻す', 'wp-neco' ), 'secondary' );
			echo '</form>';
		}
		echo '</div>';
	}
}
