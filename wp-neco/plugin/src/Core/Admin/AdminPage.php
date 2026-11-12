<?php
/**
 * "WP-NECO" admin menu: module list with on/off switches and a status overview.
 *
 * Rendered on the server without JavaScript so it keeps working when a script fails.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Admin;

use WPNeco\Core\Compat\ThemeCompat;
use WPNeco\Core\Rest\ModulesController;
use WPNeco\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * "WP-NECO" admin menu: module list with on/off switches and a status overview.
 */
final class AdminPage {

	public const SLUG   = 'wp-neco';
	public const ACTION = 'neco_toggle_module';

	/**
	 * Plugin.
	 *
	 * @var Plugin
	 */
	private Plugin $plugin;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param Plugin $plugin Shared plugin services.
	 */
	public function __construct( Plugin $plugin ) {
		$this->plugin = $plugin;
	}

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ) );
		add_action( 'admin_post_' . self::ACTION, array( $this, 'handle_toggle' ) );
	}

	/**
	 * Register the administration menu.
	 */
	public function menu(): void {
		add_menu_page(
			'WP-NECO',
			'WP-NECO',
			'manage_options',
			self::SLUG,
			array( $this, 'render' ),
			'dashicons-pets',
			59
		);
		add_submenu_page( self::SLUG, __( 'モジュール', 'wp-neco' ), __( 'モジュール', 'wp-neco' ), 'manage_options', self::SLUG, array( $this, 'render' ) );
	}

	/**
	 * Validate and persist a module activation change.
	 */
	public function handle_toggle(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		$id = isset( $_POST['module'] ) ? sanitize_key( wp_unslash( $_POST['module'] ) ) : '';
		check_admin_referer( self::ACTION . '_' . $id );

		$enabled = isset( $_POST['enabled'] ) && '1' === $_POST['enabled'];
		$result  = $this->plugin->modules()->set_enabled( $id, $enabled, $this->plugin );

		$args = array( 'page' => self::SLUG );
		if ( is_wp_error( $result ) ) {
			set_transient( 'neco_admin_error_' . get_current_user_id(), $result->get_error_message(), 60 );
			$args['neco_error'] = '1';
		} else {
			$args['neco_updated'] = '1';
		}
		wp_safe_redirect( add_query_arg( $args, admin_url( 'admin.php' ) ) );
		exit;
	}

	/**
	 * Render the requested content.
	 */
	public function render(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$modules = ModulesController::describe( $this->plugin->modules() );
		$labels  = array();
		foreach ( $modules as $module ) {
			$labels[ $module['id'] ] = $module['label'];
		}

		echo '<div class="wrap">';
		echo '<h1>WP-NECO</h1>';

		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- display-only flags.
		if ( isset( $_GET['neco_updated'] ) ) {
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( 'モジュールの設定を保存しました。', 'wp-neco' ) . '</p></div>';
		}
		if ( isset( $_GET['neco_error'] ) ) {
			$message = get_transient( 'neco_admin_error_' . get_current_user_id() );
			delete_transient( 'neco_admin_error_' . get_current_user_id() );
			if ( is_string( $message ) && '' !== $message ) {
				echo '<div class="notice notice-error"><p>' . esc_html( $message ) . '</p></div>';
			}
		}
		// phpcs:enable

		$this->render_status();

		echo '<h2>' . esc_html__( 'モジュール', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( '無効にしたモジュールは、REST・スクリプト・スタイル・定期処理・外部通信のいずれも読み込みません。保存済みのデータは残ります。', 'wp-neco' ) . '</p>';
		echo '<table class="widefat striped"><thead><tr>';
		foreach ( array( __( 'モジュール', 'wp-neco' ), __( '状態', 'wp-neco' ), __( '必要なモジュール', 'wp-neco' ), __( '外部通信先', 'wp-neco' ), __( '使用中のデータ', 'wp-neco' ), '' ) as $heading ) {
			echo '<th scope="col">' . esc_html( $heading ) . '</th>';
		}
		echo '</tr></thead><tbody>';

		foreach ( $modules as $module ) {
			echo '<tr>';
			echo '<td><strong>' . esc_html( $module['label'] ) . '</strong> <code>' . esc_html( $module['id'] ) . '</code>';
			if ( '' !== $module['stage'] ) {
				echo ' <span class="neco-stage">' . esc_html( $module['stage'] ) . '</span>';
			}
			if ( '' !== $module['description'] ) {
				echo '<br><span class="description">' . esc_html( $module['description'] ) . '</span>';
			}
			echo '</td>';

			echo '<td>';
			if ( $module['active'] ) {
				echo '<span style="color:#007017">●</span> ' . esc_html__( '有効', 'wp-neco' );
			} elseif ( $module['enabled'] ) {
				echo '<span style="color:#b26200">●</span> ' . esc_html__( '有効（条件不足で停止中）', 'wp-neco' );
			} else {
				echo '<span style="color:#787c82">●</span> ' . esc_html__( '無効', 'wp-neco' );
			}
			foreach ( $module['blockers'] as $blocker ) {
				echo '<br><span class="description">' . esc_html( $blocker ) . '</span>';
			}
			echo '</td>';

			$requires = array_map( static fn( string $id ): string => $labels[ $id ] ?? $id, $module['requires'] );
			echo '<td>' . esc_html( $requires ? implode( '、', $requires ) : '—' ) . '</td>';
			$hosts = array_map(
				static fn( string $host ): string => '*' === $host ? __( '任意の公開サイト（編集中の URL 取得のみ）', 'wp-neco' ) : $host,
				$module['externalHosts']
			);
			echo '<td>' . esc_html( $hosts ? implode( ', ', $hosts ) : __( 'なし', 'wp-neco' ) ) . '</td>';

			echo '<td>';
			if ( $module['usage'] ) {
				foreach ( $module['usage'] as $label => $count ) {
					echo esc_html( $label . '：' . number_format_i18n( (int) $count ) ) . '<br>';
				}
			} else {
				echo '—';
			}
			echo '</td>';

			echo '<td>';
			$can_disable = ! $module['dependents'];
			$can_enable  = ! $module['blockers'];
			echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
			wp_nonce_field( self::ACTION . '_' . $module['id'] );
			echo '<input type="hidden" name="action" value="' . esc_attr( self::ACTION ) . '">';
			echo '<input type="hidden" name="module" value="' . esc_attr( $module['id'] ) . '">';
			if ( $module['enabled'] ) {
				echo '<input type="hidden" name="enabled" value="0">';
				echo '<button type="submit" class="button"' . disabled( $can_disable, false, false ) . '>' . esc_html__( '無効にする', 'wp-neco' ) . '</button>';
				if ( ! $can_disable ) {
					$dependents = array_map( static fn( string $id ): string => $labels[ $id ] ?? $id, $module['dependents'] );
					/* translators: %s: module labels */
					echo '<br><span class="description">' . esc_html( sprintf( __( '%s が使用中', 'wp-neco' ), implode( '、', $dependents ) ) ) . '</span>';
				}
			} else {
				echo '<input type="hidden" name="enabled" value="1">';
				echo '<button type="submit" class="button button-primary"' . disabled( $can_enable, false, false ) . '>' . esc_html__( '有効にする', 'wp-neco' ) . '</button>';
			}
			echo '</form>';
			echo '</td>';
			echo '</tr>';
		}
		echo '</tbody></table>';
		echo '<style>.neco-stage{display:inline-block;padding:0 6px;border-radius:9px;background:#f0f0f1;color:#50575e;font-size:11px;line-height:18px}</style>';
		echo '</div>';
	}

	/**
	 * Render the runtime and migration status.
	 */
	private function render_status(): void {
		$secrets = $this->plugin->secrets();
		$theme   = ThemeCompat::status();

		$rows = array(
			__( 'プラグイン', 'wp-neco' )    => 'WP-NECO ' . NECO_VERSION,
			__( 'テーマ', 'wp-neco' )      => $theme['theme_active']
				? 'WP-NECO ' . $theme['theme_version']
				: __( 'WP-NECO テーマは有効ではありません（テーマ専用の機能は使えません）', 'wp-neco' ),
			'WordPress / PHP'           => get_bloginfo( 'version' ) . ' / ' . PHP_VERSION,
			__( '秘密情報の暗号化', 'wp-neco' ) => $secrets->available()
				? ( $secrets->uses_dedicated_key()
					? __( '利用可能（wp-config.php の NECO_SECRET_KEY を使用）', 'wp-neco' )
					: __( '利用可能（WordPress の認証キーから生成。wp-config.php に NECO_SECRET_KEY を定義するとより安全です）', 'wp-neco' ) )
				: __( '利用できません（APIキーなどを保存する機能は停止します）', 'wp-neco' ),
		);

		echo '<h2>' . esc_html__( '状態', 'wp-neco' ) . '</h2>';
		echo '<table class="widefat striped" style="max-width:900px"><tbody>';
		foreach ( $rows as $label => $value ) {
			echo '<tr><th scope="row" style="width:220px">' . esc_html( $label ) . '</th><td>' . esc_html( $value ) . '</td></tr>';
		}
		echo '</tbody></table>';
	}
}
