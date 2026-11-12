<?php
/**
 * "WP-NECO → フォント": installed families with a Japanese preview and load check, where each is
 * used, and the Google Fonts switch (D-23). Installing, uploading (bring your own) and deleting
 * are done in the WordPress font library (Site Editor → Styles → Typography).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Fonts;

use WPNeco\Core\Admin\AdminPage;

defined( 'ABSPATH' ) || exit;

/**
 * Displays installed fonts, Japanese previews, usage and provider settings.
 */
final class FontsScreen {

	public const PAGE   = 'wp-neco-fonts';
	public const ACTION = 'neco_fonts_settings';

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
		$hook = add_submenu_page( AdminPage::SLUG, __( 'フォント', 'wp-neco' ), __( 'フォント', 'wp-neco' ), 'neco_manage_fonts', self::PAGE, array( $this, 'render' ) );
		if ( $hook ) {
			// Admin preview uses the installed faces too.
			add_action( 'admin_print_styles-' . $hook, array( self::class, 'preview_faces' ) );
		}
	}

	/**
	 * Print font faces for the administration preview.
	 */
	public static function preview_faces(): void {
		if ( function_exists( 'wp_print_font_faces' ) ) {
			wp_print_font_faces();
		}
	}

	/**
	 * Validate and persist the submitted settings.
	 */
	public function save(): void {
		if ( ! current_user_can( 'neco_manage_fonts' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( self::ACTION );
		update_option( Module::OPTION, array( 'google' => ! empty( $_POST['google'] ) ), false );
		wp_safe_redirect(
			add_query_arg(
				array(
					'page'    => self::PAGE,
					'updated' => 1,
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
		if ( ! current_user_can( 'neco_manage_fonts' ) ) {
			return;
		}
		// phpcs:ignore PHPCompatibility.Extensions.RemovedExtensions.famRemoved -- Calls our font catalogue method, not the removed FAM extension.
		$families = UsageCollector::families();
		$global   = array_flip( UsageCollector::global_slugs() );
		$sample   = '永遠の言葉 Typography 0123456789「、。！？」';
		$library  = admin_url( 'site-editor.php?p=%2Fstyles&section=%2Ftypography' );
		?>
		<div class="wrap neco-fonts">
			<h1><?php esc_html_e( 'フォント', 'wp-neco' ); ?></h1>
			<?php if ( isset( $_GET['updated'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
				<div class="notice notice-success is-dismissible"><p><?php esc_html_e( '保存しました。', 'wp-neco' ); ?></p></div>
			<?php endif; ?>
			<p>
				<?php esc_html_e( 'フォントの追加（手持ちのフォントファイルのアップロードを含む）と削除は、WordPress のフォントライブラリで行います。追加した書体はここと各ブロックの書体の選択肢に表示されます。公開ページでは、そのページで使われている書体の @font-face だけを読み込みます。', 'wp-neco' ); ?>
			</p>
			<p><a class="button button-primary" href="<?php echo esc_url( $library ); ?>"><?php esc_html_e( 'フォントライブラリを開く', 'wp-neco' ); ?></a></p>

			<h2><?php esc_html_e( '登録されている書体', 'wp-neco' ); ?></h2>
			<table class="widefat striped">
				<thead>
					<tr>
						<th><?php esc_html_e( '書体', 'wp-neco' ); ?></th>
						<th><?php esc_html_e( 'プレビュー', 'wp-neco' ); ?></th>
						<th><?php esc_html_e( '読み込み', 'wp-neco' ); ?></th>
						<th><?php esc_html_e( '使用箇所', 'wp-neco' ); ?></th>
					</tr>
				</thead>
				<tbody>
				<?php foreach ( $families as $family ) : ?>
					<?php
					$origin = array(
						'theme'   => __( 'テーマ', 'wp-neco' ),
						'custom'  => __( 'フォントライブラリ', 'wp-neco' ),
						'default' => __( 'WordPress', 'wp-neco' ),
					)[ $family['origin'] ] ?? $family['origin'];
					$count  = UsageCollector::usage_count( $family['slug'] );
					?>
					<tr>
						<td>
							<strong><?php echo esc_html( $family['name'] ); ?></strong><br>
							<small><?php echo esc_html( $origin . ' / ' . $family['slug'] ); ?></small>
						</td>
						<td>
							<div class="neco-fonts__sample" style="font-family: <?php echo esc_attr( $family['fontFamily'] ); ?>">
								<span><?php echo esc_html( $sample ); ?></span>
								<span class="neco-fonts__vertical"><?php echo esc_html( '縦書き「見本」123' ); ?></span>
							</div>
						</td>
						<td class="neco-fonts__status" data-family="<?php echo esc_attr( trim( explode( ',', $family['fontFamily'] )[0], "\"' " ) ); ?>" data-faces="<?php echo (int) $family['faces']; ?>">
							<?php echo $family['faces'] ? esc_html__( '確認中…', 'wp-neco' ) : esc_html__( '端末のフォント（ファイルなし）', 'wp-neco' ); ?>
						</td>
						<td>
							<?php
							$parts = array();
							if ( isset( $global[ $family['slug'] ] ) ) {
								$parts[] = __( 'スタイル（サイト全体）', 'wp-neco' );
							}
							if ( $count ) {
								/* translators: %d: number of posts or templates */
								$parts[] = sprintf( __( '投稿・テンプレート %d 件', 'wp-neco' ), $count );
							}
							echo esc_html( $parts ? implode( ' / ', $parts ) : __( '未使用', 'wp-neco' ) );
							?>
						</td>
					</tr>
				<?php endforeach; ?>
				</tbody>
			</table>
			<p class="description">
				<?php esc_html_e( '削除する前に「使用箇所」を確認し、代わりの書体に置き換えてください。文字ごとに実際に使われた書体は、ブラウザーの開発者ツールで確認できます（ここでは確認できません）。', 'wp-neco' ); ?>
			</p>

			<h2><?php esc_html_e( 'Google Fonts', 'wp-neco' ); ?></h2>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="<?php echo esc_attr( self::ACTION ); ?>">
				<?php wp_nonce_field( self::ACTION ); ?>
				<label>
					<input type="checkbox" name="google" value="1" <?php checked( Module::settings()['google'] ); ?>>
					<?php esc_html_e( 'フォントライブラリに Google Fonts の一覧を表示する', 'wp-neco' ); ?>
				</label>
				<p class="description">
					<?php esc_html_e( 'オンにすると、一覧の表示と書体の追加のときに WordPress.org と Google のサーバーに接続します。追加した書体はこのサイトに保存して配信するため、閲覧者のブラウザーが Google に接続することはありません。', 'wp-neco' ); ?>
				</p>
				<?php submit_button( __( '保存', 'wp-neco' ) ); ?>
			</form>
		</div>
		<style>
			.neco-fonts__sample { display: flex; gap: 16px; align-items: flex-start; font-size: 20px; line-height: 1.6; }
			.neco-fonts__vertical { writing-mode: vertical-rl; max-height: 7em; font-size: 16px; }
			.neco-fonts__status.is-ok { color: #007017; }
			.neco-fonts__status.is-error { color: #b32d2e; }
		</style>
		<script>
		( () => {
			const cells = document.querySelectorAll( '.neco-fonts__status[data-faces]:not([data-faces="0"])' );
			if ( ! document.fonts || ! cells.length ) {
				return;
			}
			document.fonts.ready.then( () => {
				cells.forEach( ( cell ) => {
					const family = cell.dataset.family.replace( /"/g, '' );
					document.fonts.load( `16px "${ family }"` ).then( ( faces ) => {
						const ok = faces.length > 0;
						cell.textContent = ok ? <?php echo wp_json_encode( __( '読み込み済み', 'wp-neco' ) ); ?> : <?php echo wp_json_encode( __( '読み込めません（ファイルを確認）', 'wp-neco' ) ); ?>;
						cell.classList.add( ok ? 'is-ok' : 'is-error' );
					} );
				} );
			} );
		} )();
		</script>
		<?php
	}
}
