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
		add_action( 'admin_post_neco_font_sources', array( $this, 'save_sources' ) );
	}

	/**
	 * Adobe Fonts projects: add (family list read from the project), refresh, switch, delete.
	 */
	public function save_sources(): void {
		if ( ! current_user_can( 'neco_manage_fonts' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_font_sources' );
		$sources   = Sources::all();
		$operation = isset( $_POST['operation'] ) ? sanitize_key( wp_unslash( $_POST['operation'] ) ) : '';
		$project   = isset( $_POST['project'] ) ? strtolower( sanitize_text_field( wp_unslash( $_POST['project'] ) ) ) : '';
		$error     = '';
		$index     = array_search( 'adobe-' . $project, array_column( $sources, 'id' ), true );
		if ( in_array( $operation, array( 'add', 'refresh' ), true ) ) {
			$families = Sources::fetch( $project );
			if ( is_wp_error( $families ) ) {
				$error = $families->get_error_message();
			} elseif ( false === $index ) {
				$sources[] = array(
					'provider'  => 'adobe',
					'projectId' => $project,
					'families'  => $families,
					'enabled'   => true,
					'always'    => false,
				);
			} else {
				$sources[ $index ]['families'] = $families;
			}
		} elseif ( false !== $index && 'toggle' === $operation ) {
			$sources[ $index ]['enabled'] = ! $sources[ $index ]['enabled'];
		} elseif ( false !== $index && 'always' === $operation ) {
			$sources[ $index ]['always'] = ! $sources[ $index ]['always'];
		} elseif ( false !== $index && 'delete' === $operation ) {
			array_splice( $sources, (int) $index, 1 );
		}
		if ( '' === $error ) {
			Sources::save( $sources );
		} else {
			set_transient( 'neco_fonts_error_' . get_current_user_id(), $error, 60 );
		}
		wp_safe_redirect(
			add_query_arg(
				array(
					'page' => self::PAGE,
					'' === $error ? 'updated' : 'neco_error' => 1,
				),
				admin_url( 'admin.php' )
			) . '#adobe'
		);
		exit;
	}

	/**
	 * Adobe Fonts section.
	 */
	private function render_sources(): void {
		$form = static function ( string $operation, string $project, string $label, string $preview_class = 'button' ): string {
			return '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" style="display:inline">'
				. wp_nonce_field( 'neco_font_sources', '_wpnonce', true, false )
				. '<input type="hidden" name="action" value="neco_font_sources"><input type="hidden" name="operation" value="' . esc_attr( $operation ) . '"><input type="hidden" name="project" value="' . esc_attr( $project ) . '">'
				. '<button type="submit" class="' . esc_attr( $preview_class ) . '">' . esc_html( $label ) . '</button></form> ';
		};
		echo '<h2 id="adobe">' . esc_html__( 'Adobe Fonts', 'wp-neco' ) . '</h2>';
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- display-only flag.
		if ( isset( $_GET['neco_error'] ) ) {
			$message = get_transient( 'neco_fonts_error_' . get_current_user_id() );
			delete_transient( 'neco_fonts_error_' . get_current_user_id() );
			if ( is_string( $message ) ) {
				echo '<div class="notice notice-error inline"><p>' . esc_html( $message ) . '</p></div>';
			}
		}
		echo '<p>' . esc_html__( 'Adobe Fonts の Web プロジェクトを登録すると、その書体をブロックやスタイルで選べます。公開ページでは、プロジェクトの書体を使っているページだけで Adobe の公式の埋め込み（プロジェクトのスタイルシート）を読み込みます。読み込まれるのはプロジェクト全体で、配信は Adobe が行います。Adobe Fonts 側で、このサイトのドメインをプロジェクトに登録してください。', 'wp-neco' ) . '</p>';
		$sources = Sources::all();
		if ( $sources ) {
			echo '<table class="widefat striped"><thead><tr><th>' . esc_html__( 'プロジェクト', 'wp-neco' ) . '</th><th>' . esc_html__( '書体', 'wp-neco' ) . '</th><th>' . esc_html__( '読み込み', 'wp-neco' ) . '</th><th></th></tr></thead><tbody>';
			foreach ( $sources as $source ) {
				$names = array_map( static fn( $f ) => $f['name'] . '（' . implode( '・', $f['weights'] ) . '）', $source['families'] );
				echo '<tr><td><code>' . esc_html( $source['projectId'] ) . '</code><br>' . ( $source['enabled'] ? esc_html__( '使用中', 'wp-neco' ) : esc_html__( '停止中', 'wp-neco' ) ) . '</td>';
				echo '<td>' . esc_html( implode( '、', $names ) ) . '</td>';
				echo '<td>' . ( $source['always'] ? esc_html__( 'すべてのページ', 'wp-neco' ) : esc_html__( '使っているページだけ', 'wp-neco' ) ) . '</td><td>';
				echo $form( 'toggle', $source['projectId'], $source['enabled'] ? __( '停止', 'wp-neco' ) : __( '使う', 'wp-neco' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the closure.
				echo $form( 'always', $source['projectId'], $source['always'] ? __( '使うページだけに戻す', 'wp-neco' ) : __( '全ページで読み込む', 'wp-neco' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
				echo $form( 'refresh', $source['projectId'], __( '書体一覧を更新', 'wp-neco' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
				echo $form( 'delete', $source['projectId'], __( '登録を解除', 'wp-neco' ), 'button-link-delete' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
				echo '</td></tr>';
			}
			echo '</tbody></table>';
			echo '<p class="description">' . esc_html__( '登録を解除する前に、その書体を使っている箇所を別の書体に変更してください。', 'wp-neco' ) . '</p>';
		}
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_font_sources' );
		echo '<input type="hidden" name="action" value="neco_font_sources"><input type="hidden" name="operation" value="add">';
		echo '<p><label for="neco-adobe-project">' . esc_html__( 'Web プロジェクトの ID', 'wp-neco' ) . '</label> <input id="neco-adobe-project" name="project" class="regular-text" pattern="[A-Za-z0-9]{5,12}" placeholder="abc1def"> ';
		submit_button( __( 'プロジェクトを追加', 'wp-neco' ), 'secondary', 'submit', false );
		echo '</p><p class="description">' . esc_html__( '追加するときに use.typekit.net からプロジェクトのスタイルシートを取得し、書体の名前と太さを読み取ります。', 'wp-neco' ) . '</p></form>';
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
		// Adobe Fonts projects, so their families appear in the preview.
		foreach ( Sources::all() as $source ) {
			if ( $source['enabled'] ) {
				printf( '<link rel="stylesheet" href="%s">' . "\n", esc_url( Sources::stylesheet( $source['projectId'] ) ) ); // phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedStylesheet -- admin preview only.
			}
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

			<?php $this->render_sources(); ?>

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
