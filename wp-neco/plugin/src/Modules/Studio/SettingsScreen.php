<?php
/**
 * "WP-NECO → 編集の設定": quick inserter switch and the four fixed blocks of its top row.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Studio;

use WPNeco\Core\Admin\AdminPage;
use WPNeco\Plugin;
use WP_Block_Type_Registry;

defined( 'ABSPATH' ) || exit;

/**
 * "WP-NECO → 編集の設定": quick inserter switch and the four fixed blocks of its top row.
 */
final class SettingsScreen {

	public const PAGE   = 'wp-neco-editing';
	public const ACTION = 'neco_editing_settings';

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 20 );
		add_action( 'admin_post_' . self::ACTION, array( $this, 'save' ) );
	}

	/**
	 * Register the administration menu.
	 */
	public function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( '編集の設定', 'wp-neco' ), __( '編集の設定', 'wp-neco' ), 'neco_manage_settings', self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Block types offered for the fixed slots: inserter-visible blocks only.
	 *
	 * @return array<string,string> name => title
	 */
	private function block_choices(): array {
		$out = array();
		foreach ( WP_Block_Type_Registry::get_instance()->get_all_registered() as $name => $type ) {
			if ( isset( $type->supports['inserter'] ) && false === $type->supports['inserter'] ) {
				continue;
			}
			if ( ! empty( $type->parent ) ) {
				continue; // Only insertable inside a specific parent.
			}
			$out[ $name ] = $type->title ? $type->title : $name;
		}
		asort( $out, SORT_NATURAL );
		return $out;
	}

	/**
	 * Validate and persist the submitted settings.
	 */
	public function save(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( self::ACTION );

		$choices = $this->block_choices();
		$fixed   = array();
		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- each value is checked against registered block names.
		$raw = isset( $_POST['fixed'] ) && is_array( $_POST['fixed'] ) ? wp_unslash( $_POST['fixed'] ) : array();
		foreach ( array_slice( $raw, 0, 4 ) as $name ) {
			$name = is_string( $name ) ? sanitize_text_field( $name ) : '';
			if ( isset( $choices[ $name ] ) && ! in_array( $name, $fixed, true ) ) {
				$fixed[] = $name;
			}
		}

		$store = Plugin::instance()->store();
		$store->write( 'studio.quickInserter.enabled', 'site', ! empty( $_POST['enabled'] ) );
		$store->write( 'studio.quickInserter.presets', 'site', ! empty( $_POST['presets'] ) );
		$modifier = isset( $_POST['shortcuts'] ) ? sanitize_text_field( wp_unslash( $_POST['shortcuts'] ) ) : 'access';
		$store->write( 'studio.shortcuts.modifier', 'site', in_array( $modifier, array( 'access', 'primaryAlt', 'off' ), true ) ? $modifier : 'access' );

		$site                                     = get_option( 'neco_site', array() );
		$site                                     = is_array( $site ) ? $site : array();
		$site['studio']['quickInserter']['fixed'] = $fixed;
		$site['schema']                           = 1;
		update_option( 'neco_site', $site, true );

		wp_safe_redirect(
			add_query_arg(
				array(
					'page'       => self::PAGE,
					'neco_saved' => '1',
				),
				admin_url( 'admin.php' )
			)
		);
		exit;
	}

	/**
	 * Render the requested content.
	 */
	public function render(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			return;
		}
		$resolved = Plugin::instance()->resolver()->resolve( 'studio.quickInserter.enabled' );
		$enabled  = ! empty( $resolved['value'] );
		$fixed    = Module::fixed_blocks();
		$choices  = $this->block_choices();

		echo '<div class="wrap"><h1>' . esc_html__( '編集の設定', 'wp-neco' ) . '</h1>';
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- display-only flag.
		if ( isset( $_GET['neco_saved'] ) ) {
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( self::ACTION );
		echo '<input type="hidden" name="action" value="' . esc_attr( self::ACTION ) . '">';
		echo '<h2>' . esc_html__( 'クイック挿入', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( 'ブロックの間や空の段落で「＋」を押したときのパネルを、横4×縦3に広げます。最上段は下で選んだブロック、2〜3段目はよく使うブロックです。', 'wp-neco' ) . '</p>';
		echo '<table class="form-table" role="presentation"><tbody>';
		echo '<tr><th scope="row">' . esc_html__( '3段のパネルを使う', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="enabled" value="1"' . checked( $enabled, true, false ) . '> ' . esc_html__( '使う', 'wp-neco' ) . '</label></td></tr>';
		for ( $i = 0; $i < 4; $i++ ) {
			echo '<tr><th scope="row">' . esc_html( sprintf( /* translators: %d: slot number */ __( '最上段 %d', 'wp-neco' ), $i + 1 ) ) . '</th><td><select name="fixed[]"><option value="">' . esc_html__( '（よく使うブロックで埋める）', 'wp-neco' ) . '</option>';
			foreach ( $choices as $name => $title ) {
				echo '<option value="' . esc_attr( $name ) . '"' . selected( $fixed[ $i ] ?? '', $name, false ) . '>' . esc_html( $title . '（' . $name . '）' ) . '</option>';
			}
			echo '</select></td></tr>';
		}
		$presets = Plugin::instance()->resolver()->resolve( 'studio.quickInserter.presets' );
		echo '<tr><th scope="row">' . esc_html__( 'プリセット', 'wp-neco' ) . '</th><td><label><input type="checkbox" name="presets" value="1"' . checked( ! empty( $presets['value'] ), true, false ) . '> ' . esc_html__( '最下段に WP-NECO のブロックプリセット（構成・レイアウト）を表示する', 'wp-neco' ) . '</label></td></tr>';
		echo '</tbody></table>';
		// Design S4 / E9.
		$shortcuts = Plugin::instance()->resolver()->resolve( 'studio.shortcuts.modifier' );
		$modifier  = (string) ( $shortcuts['value'] ?? 'access' );
		$options   = array(
			'access'       => __( 'Shift＋Alt（Mac は Control＋Option）＋ 文字', 'wp-neco' ),
			'primaryAlt' => __( 'Ctrl＋Alt（Mac は ⌘＋Option）＋ 文字', 'wp-neco' ),
			'off'          => __( '使わない', 'wp-neco' ),
		);
		echo '<h2>' . esc_html__( 'キーボードショートカット', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( 'E：動き、F：プリセット、J：一言で直す、W：PC とスマホの切り替え、Q：通常とホバーの切り替え（WordPress の既存のショートカットと重ならない文字にしています）。組み合わせるキーを選びます。', 'wp-neco' ) . '</p>';
		echo '<table class="form-table" role="presentation"><tbody><tr><th scope="row">' . esc_html__( '組み合わせるキー', 'wp-neco' ) . '</th><td><select name="shortcuts">';
		foreach ( $options as $value => $label ) {
			echo '<option value="' . esc_attr( $value ) . '"' . selected( $modifier, $value, false ) . '>' . esc_html( $label ) . '</option>';
		}
		echo '</select></td></tr></tbody></table>';
		submit_button();
		echo '</form></div>';
	}
}
