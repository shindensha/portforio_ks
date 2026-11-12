<?php
/**
 * "WP-NECO → 記事一覧" admin screen (F07). Server rendered, no JavaScript needed.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

use WPNeco\Core\Admin\AdminPage;

defined( 'ABSPATH' ) || exit;

/**
 * "WP-NECO → 記事一覧" admin screen (F07). Server rendered, no JavaScript needed.
 */
final class PostListScreen {

	public const CAP = 'neco_edit_site_design';

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 20 );
		add_action( 'admin_post_' . PostList::ACTION, array( $this, 'handle' ) );
	}

	/**
	 * Register the administration menu.
	 */
	public function menu(): void {
		add_submenu_page(
			AdminPage::SLUG,
			__( '記事一覧の作成', 'wp-neco' ),
			__( '記事一覧', 'wp-neco' ),
			self::CAP,
			PostList::PAGE,
			array( $this, 'render' )
		);
	}

	/**
	 * Check access to the post list administration screen.
	 */
	private function allowed(): bool {
		return current_user_can( self::CAP ) && current_user_can( 'edit_pages' );
	}

	/**
	 * Validate and process the submitted administration action.
	 */
	public function handle(): void {
		if ( ! $this->allowed() ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( PostList::ACTION );

		$operation = isset( $_POST['operation'] ) ? sanitize_key( wp_unslash( $_POST['operation'] ) ) : '';
		// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- sanitized by PostList::sanitize_options().
		$options = PostList::sanitize_options( isset( $_POST['neco'] ) ? wp_unslash( $_POST['neco'] ) : array() );
		$args    = array( 'page' => PostList::PAGE );

		switch ( $operation ) {
			case 'create':
			case 'recreate':
				$result = PostList::create( $options );
				break;
			case 'preview':
				set_transient( 'neco_post_list_pending_' . get_current_user_id(), $options, HOUR_IN_SECONDS );
				$args['neco_preview'] = '1';
				wp_safe_redirect( add_query_arg( $args, admin_url( 'admin.php' ) ) );
				exit;
			case 'apply':
				$pending = get_transient( 'neco_post_list_pending_' . get_current_user_id() );
				delete_transient( 'neco_post_list_pending_' . get_current_user_id() );
				$result = is_array( $pending ) ? PostList::apply( $pending ) : new \WP_Error( 'neco_expired', __( '確認画面の有効期限が切れました。もう一度設定してください。', 'wp-neco' ) );
				break;
			case 'reinsert':
				$result = PostList::reinsert( $options );
				break;
			case 'archive-preview':
				$args['mode'] = 'archive';
				// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- checked against PostListArchive::TEMPLATES.
				$slugs = isset( $_POST['templates'] ) && is_array( $_POST['templates'] ) ? array_map( 'sanitize_key', wp_unslash( $_POST['templates'] ) ) : array();
				set_transient(
					'neco_post_list_archive_pending_' . get_current_user_id(),
					array(
						'options'   => $options,
						'templates' => array_values( array_intersect( array_keys( PostListArchive::TEMPLATES ), $slugs ) ),
						'replace'   => ! empty( $_POST['replace_customized'] ),
					),
					HOUR_IN_SECONDS
				);
				$args['neco_preview'] = '1';
				wp_safe_redirect( add_query_arg( $args, admin_url( 'admin.php' ) ) );
				exit;
			case 'archive-apply':
				$args['mode'] = 'archive';
				$pending      = get_transient( 'neco_post_list_archive_pending_' . get_current_user_id() );
				delete_transient( 'neco_post_list_archive_pending_' . get_current_user_id() );
				$result = is_array( $pending )
					? PostListArchive::apply( (array) $pending['options'], (array) $pending['templates'], ! empty( $pending['replace'] ) )
					: new \WP_Error( 'neco_expired', __( '確認画面の有効期限が切れました。もう一度設定してください。', 'wp-neco' ) );
				break;
			case 'archive-reset':
				$args['mode'] = 'archive';
				$slug         = isset( $_POST['template'] ) ? sanitize_key( wp_unslash( $_POST['template'] ) ) : '';
				$result       = PostListArchive::reset( $slug );
				break;
			default:
				$result = new \WP_Error( 'neco_operation', __( '不明な操作です。', 'wp-neco' ) );
		}

		if ( is_wp_error( $result ) ) {
			set_transient( 'neco_admin_error_' . get_current_user_id(), $result->get_error_message(), 60 );
			$args['neco_error'] = '1';
		} else {
			$args['neco_done'] = $operation;
		}
		wp_safe_redirect( add_query_arg( $args, admin_url( 'admin.php' ) ) );
		exit;
	}

	/**
	 * Render the requested content.
	 */
	public function render(): void {
		if ( ! $this->allowed() ) {
			return;
		}
		$state  = PostList::state();
		$status = PostList::status();
		$page   = $status['page'];

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- display-only switch.
		$mode = isset( $_GET['mode'] ) && 'archive' === sanitize_key( wp_unslash( $_GET['mode'] ) ) ? 'archive' : 'page';

		echo '<div class="wrap"><h1>' . esc_html__( '記事一覧の作成', 'wp-neco' ) . '</h1>';
		echo '<nav class="nav-tab-wrapper" aria-label="' . esc_attr__( '作成方法', 'wp-neco' ) . '">';
		foreach ( array(
			'page'    => __( '① 固定ページに作る', 'wp-neco' ),
			'archive' => __( '② 投稿アーカイブの見た目を変える', 'wp-neco' ),
		) as $key => $label ) {
			printf(
				'<a href="%1$s" class="nav-tab%2$s"%3$s>%4$s</a>',
				esc_url(
					add_query_arg(
						array(
							'page' => PostList::PAGE,
							'mode' => $key,
						),
						admin_url( 'admin.php' )
					)
				),
				$key === $mode ? ' nav-tab-active' : '',
				$key === $mode ? ' aria-current="page"' : '',
				esc_html( $label )
			);
		}
		echo '</nav>';
		$this->render_notices();
		if ( 'archive' === $mode ) {
			$this->render_archive();
			echo '</div>';
			return;
		}
		echo '<p>' . esc_html__( '固定ページに記事一覧（クエリーループ）を作ります。作成したページは下書きです。内容を確認してから公開してください。', 'wp-neco' ) . '</p>';

		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- display-only flags.
		$previewing = isset( $_GET['neco_preview'] );
		// phpcs:enable

		if ( $page && in_array( $status['status'], array( 'ok', 'missing-block', 'trashed' ), true ) ) {
			$page_title = get_the_title( $page );
			printf(
				'<p><strong>%1$s</strong> <a href="%2$s">%3$s</a>（%4$s）</p>',
				esc_html__( '管理しているページ：', 'wp-neco' ),
				esc_url( (string) get_edit_post_link( $page->ID ) ),
				esc_html( $page_title ? $page_title : __( '（無題）', 'wp-neco' ) ),
				esc_html( get_post_status_object( $page->post_status )->label ?? $page->post_status )
			);
		}

		if ( $previewing && 'ok' === $status['status'] ) {
			$pending = get_transient( 'neco_post_list_pending_' . get_current_user_id() );
			if ( is_array( $pending ) ) {
				$this->render_confirmation( $state['options'], $pending, $page );
				echo '</div>';
				return;
			}
		}

		switch ( $status['status'] ) {
			case 'none':
				$this->render_form( 'create', __( '下書きを作成', 'wp-neco' ), $state['options'] );
				break;
			case 'ok':
				echo '<h2>' . esc_html__( '設定を変えて更新', 'wp-neco' ) . '</h2>';
				$this->render_form( 'preview', __( '変更内容を確認', 'wp-neco' ), $state['options'] );
				break;
			case 'missing-block':
				echo '<div class="notice notice-warning inline"><p>' . esc_html__( 'ページから記事一覧のブロックが外されています。ページの内容は変更していません。', 'wp-neco' ) . '</p></div>';
				$this->render_form( 'reinsert', __( 'ページの末尾に記事一覧を配置し直す', 'wp-neco' ), $state['options'] );
				break;
			case 'trashed':
			case 'missing-page':
				echo '<div class="notice notice-warning inline"><p>' . esc_html__( '管理していたページはゴミ箱にあるか、削除されています。新しいページを作るまで何も変更しません。', 'wp-neco' ) . '</p></div>';
				$this->render_form( 'recreate', __( '新しいページを作成', 'wp-neco' ), $state['options'] );
				break;
		}
		echo '</div>';
	}


	/**
	 * Render administration status messages.
	 */
	private function render_notices(): void {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- display-only flags.
		if ( isset( $_GET['neco_done'] ) ) {
			$messages = array(
				'create'        => __( '記事一覧のページを下書きで作成しました。', 'wp-neco' ),
				'recreate'      => __( '記事一覧のページを新しく作り直しました。', 'wp-neco' ),
				'apply'         => __( '記事一覧を更新しました。ページ内のほかの内容は変更していません。', 'wp-neco' ),
				'reinsert'      => __( 'ページの末尾に記事一覧を配置し直しました。', 'wp-neco' ),
				'archive-apply' => __( '投稿アーカイブの記事一覧を更新しました。テンプレートのほかの部分は変更していません。', 'wp-neco' ),
				'archive-reset' => __( 'テンプレートをテーマの既定に戻しました。', 'wp-neco' ),
			);
			$done     = sanitize_key( wp_unslash( $_GET['neco_done'] ) );
			if ( isset( $messages[ $done ] ) ) {
				echo '<div class="notice notice-success"><p>' . esc_html( $messages[ $done ] ) . '</p></div>';
			}
		}
		if ( isset( $_GET['neco_error'] ) ) {
			$message = get_transient( 'neco_admin_error_' . get_current_user_id() );
			delete_transient( 'neco_admin_error_' . get_current_user_id() );
			if ( is_string( $message ) ) {
				echo '<div class="notice notice-error"><p>' . esc_html( $message ) . '</p></div>';
			}
		}
		// phpcs:enable
	}

	/**
	 * Render the proposed page changes for confirmation.
	 *
	 * @param array<string,mixed> $current Current.
	 * @param array<string,mixed> $next Next.
	 * @param \WP_Post            $page Page.
	 */
	private function render_confirmation( array $current, array $next, \WP_Post $page ): void {
		$diff = PostList::diff( $current, $next );
		echo '<h2>' . esc_html__( '変更内容の確認', 'wp-neco' ) . '</h2>';
		if ( ! $diff ) {
			echo '<p>' . esc_html__( '変更はありません。', 'wp-neco' ) . '</p>';
		} else {
			echo '<table class="widefat striped" style="max-width:720px"><thead><tr><th>' . esc_html__( '項目', 'wp-neco' ) . '</th><th>' . esc_html__( '現在', 'wp-neco' ) . '</th><th>' . esc_html__( '変更後', 'wp-neco' ) . '</th></tr></thead><tbody>';
			foreach ( $diff as $row ) {
				echo '<tr><td>' . esc_html( $row['label'] ) . '</td><td>' . esc_html( $row['from'] ) . '</td><td><strong>' . esc_html( $row['to'] ) . '</strong></td></tr>';
			}
			echo '</tbody></table>';
		}
		echo '<p>' . esc_html__( '更新するのは管理対象の記事一覧ブロックだけです。ページ内のほかの内容はそのまま残ります。', 'wp-neco' ) . '</p>';
		printf( '<p><a href="%s" target="_blank" rel="noopener">%s</a></p>', esc_url( (string) get_preview_post_link( $page ) ), esc_html__( '現在のページをプレビュー', 'wp-neco' ) );
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( PostList::ACTION );
		echo '<input type="hidden" name="action" value="' . esc_attr( PostList::ACTION ) . '"><input type="hidden" name="operation" value="apply">';
		submit_button( __( 'この内容で更新', 'wp-neco' ), 'primary', 'submit', false, $diff ? array() : array( 'disabled' => 'disabled' ) );
		echo ' <a class="button" href="' . esc_url( add_query_arg( 'page', PostList::PAGE, admin_url( 'admin.php' ) ) ) . '">' . esc_html__( '戻る', 'wp-neco' ) . '</a>';
		echo '</form>';
	}

	/**
	 * Render the post list settings form.
	 *
	 * @param string              $operation Operation.
	 * @param string              $button Button.
	 * @param array<string,mixed> $options Configuration options.
	 * @param callable|null       $extra_rows Prints more rows at the end of the table.
	 */
	private function render_form( string $operation, string $button, array $options, ?callable $extra_rows = null ): void {
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( PostList::ACTION );
		echo '<input type="hidden" name="action" value="' . esc_attr( PostList::ACTION ) . '">';
		echo '<input type="hidden" name="operation" value="' . esc_attr( $operation ) . '">';
		echo '<table class="form-table" role="presentation"><tbody>';

		if ( in_array( $operation, array( 'create', 'recreate' ), true ) ) {
			$this->row( __( 'ページのタイトル', 'wp-neco' ), '<input type="text" class="regular-text" name="neco[title]" value="' . esc_attr( $options['title'] ) . '">' );
		}
		$columns = '';
		for ( $i = 1; $i <= 4; $i++ ) {
			$columns .= '<option value="' . $i . '"' . selected( $options['columns'], $i, false ) . '>' . $i . '</option>';
		}
		$this->row( __( '列数（PC）', 'wp-neco' ), '<select name="neco[columns]">' . $columns . '</select>' );
		foreach ( array(
			'columnsTablet' => array( __( '列数（タブレット）', 'wp-neco' ), 4 ),
			'columnsMobile' => array( __( '列数（スマホ）', 'wp-neco' ), 2 ),
		) as $key => [ $label, $max ] ) {
			$choices = '<option value="0"' . selected( $options[ $key ], 0, false ) . '>' . esc_html__( '自動（画面に合わせて減らす）', 'wp-neco' ) . '</option>';
			for ( $i = 1; $i <= $max; $i++ ) {
				$choices .= '<option value="' . $i . '"' . selected( $options[ $key ], $i, false ) . '>' . $i . '</option>';
			}
			$this->row( $label, '<select name="neco[' . esc_attr( $key ) . ']">' . $choices . '</select>' );
		}
		$this->row( __( '1ページの件数', 'wp-neco' ), '<input type="number" min="1" max="50" name="neco[perPage]" value="' . esc_attr( (string) $options['perPage'] ) . '">' );

		$orders = '';
		foreach ( PostList::order_labels() as $value => $label ) {
			$orders .= '<option value="' . esc_attr( $value ) . '"' . selected( $options['order'], $value, false ) . '>' . esc_html( $label ) . '</option>';
		}
		$this->row( __( '並び順', 'wp-neco' ), '<select name="neco[order]">' . $orders . '</select>' );
		// Archives list the posts of the archive being viewed: no category filter there.
		if ( 0 !== strpos( $operation, 'archive' ) ) {
			$this->row(
				__( 'カテゴリーで絞り込む', 'wp-neco' ),
				wp_dropdown_categories(
					array(
						'name'            => 'neco[category]',
						'selected'        => $options['category'],
						'show_option_all' => __( 'すべてのカテゴリー', 'wp-neco' ),
						'hide_empty'      => false,
						'echo'            => false,
					)
				)
			);
		}
		$checks = '';
		foreach (
			array(
				'thumbnail' => __( 'アイキャッチ画像', 'wp-neco' ),
				'date'      => __( '日付', 'wp-neco' ),
				'terms'     => __( 'カテゴリー', 'wp-neco' ),
				'excerpt'   => __( '抜粋', 'wp-neco' ),
			) as $key => $label
		) {
			$checks .= '<label style="margin-inline-end:1.2em"><input type="checkbox" name="neco[' . esc_attr( $key ) . ']" value="1"' . checked( $options[ $key ], true, false ) . '> ' . esc_html( $label ) . '</label>';
		}
		$this->row( __( 'カードに表示する項目', 'wp-neco' ), $checks );
		$this->row( __( '0件のときの文', 'wp-neco' ), '<input type="text" class="large-text" name="neco[empty]" value="' . esc_attr( $options['empty'] ) . '">' );
		if ( $extra_rows ) {
			$extra_rows();
		}
		echo '</tbody></table>';
		submit_button( $button );
		echo '</form>';
	}

	/* ------------------------------------------------------------------ ② Post archives */

	/**
	 * Render the archive template management controls.
	 */
	private function render_archive(): void {
		echo '<p>' . esc_html__( 'ブログのトップやカテゴリーなどのアーカイブのテンプレートで、記事一覧の部分だけを置き換えます。見出しやヘッダーなど、テンプレートのほかの部分はそのまま残ります。変更はサイトエディターでの編集と同じく、テンプレートのカスタマイズとして保存されます。', 'wp-neco' ) . '</p>';
		if ( ! current_user_can( 'edit_theme_options' ) ) {
			echo '<div class="notice notice-warning inline"><p>' . esc_html__( 'テンプレートを編集する権限がありません。', 'wp-neco' ) . '</p></div>';
			return;
		}
		$state = PostListArchive::state();

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- display-only flag.
		if ( isset( $_GET['neco_preview'] ) ) {
			$pending = get_transient( 'neco_post_list_archive_pending_' . get_current_user_id() );
			if ( is_array( $pending ) ) {
				$this->render_archive_confirmation( $state, $pending );
				return;
			}
		}

		$labels = array(
			'theme'         => __( 'テーマの既定のまま', 'wp-neco' ),
			'ok'            => __( 'WP-NECO で変更済み', 'wp-neco' ),
			'customized'    => __( 'サイトエディターで編集済み（WP-NECO は変更していません）', 'wp-neco' ),
			'missing-block' => __( '管理していた記事一覧が外されています', 'wp-neco' ),
			'no-loop'       => __( '記事一覧（クエリーループ）がありません', 'wp-neco' ),
		);
		echo '<h2>' . esc_html__( '対象のテンプレート', 'wp-neco' ) . '</h2><table class="widefat striped" style="max-width:860px"><tbody>';
		foreach ( PostListArchive::TEMPLATES as $slug => $label ) {
			$status = PostListArchive::status( $slug );
			echo '<tr><th scope="row">' . esc_html( $label ) . '</th><td>' . esc_html( $labels[ $status ] ?? $status ) . '</td><td>';
			if ( 'ok' === $status ) {
				echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" style="display:inline">';
				wp_nonce_field( PostList::ACTION );
				echo '<input type="hidden" name="action" value="' . esc_attr( PostList::ACTION ) . '"><input type="hidden" name="operation" value="archive-reset"><input type="hidden" name="template" value="' . esc_attr( $slug ) . '">';
				submit_button( __( 'テーマの既定に戻す', 'wp-neco' ), 'secondary small', 'submit', false, array( 'onclick' => "return confirm('" . esc_js( __( 'このテンプレートへの変更（サイトエディターでの変更を含む）を取り消して、テーマの既定に戻します。よろしいですか？', 'wp-neco' ) ) . "');" ) );
				echo '</form>';
			}
			echo '</td></tr>';
		}
		echo '</tbody></table>';

		$this->render_form(
			'archive-preview',
			__( '変更内容を確認', 'wp-neco' ),
			$state['options'],
			function () {
				$checks = '';
				foreach ( PostListArchive::TEMPLATES as $slug => $label ) {
					$disabled = 'no-loop' === PostListArchive::status( $slug );
					$checks  .= '<label style="display:block"><input type="checkbox" name="templates[]" value="' . esc_attr( $slug ) . '"' . checked( ! $disabled, true, false ) . disabled( $disabled, true, false ) . '> ' . esc_html( $label ) . '</label>';
				}
				$this->row( __( '変更するテンプレート', 'wp-neco' ), $checks );
				$this->row(
					__( '編集済みのテンプレート', 'wp-neco' ),
					'<label><input type="checkbox" name="replace_customized" value="1"> ' . esc_html__( 'サイトエディターで編集済みのテンプレートも、記事一覧の部分を置き換える', 'wp-neco' ) . '</label><p class="description">' . esc_html__( 'オフのときは、編集済みのテンプレートには何もしません。', 'wp-neco' ) . '</p>'
				);
			}
		);
	}

	/**
	 * Render the proposed archive changes for confirmation.
	 *
	 * @param array{templates:array<string,string>,options:array<string,mixed>} $state Stored state.
	 * @param array<string,mixed>                                               $pending Pending.
	 */
	private function render_archive_confirmation( array $state, array $pending ): void {
		$next    = PostList::sanitize_options( $pending['options'] ?? array() );
		$plan    = PostListArchive::plan( (array) ( $pending['templates'] ?? array() ), ! empty( $pending['replace'] ) );
		$actions = array(
			'create'          => __( 'テーマのテンプレートを基に、記事一覧の部分を置き換えて保存します', 'wp-neco' ),
			'update'          => __( '管理している記事一覧だけを更新します', 'wp-neco' ),
			'replace'         => __( '編集済みのテンプレートの記事一覧を置き換えます（ほかの部分は残します）', 'wp-neco' ),
			'skip-customized' => __( 'サイトエディターで編集済みのため変更しません', 'wp-neco' ),
			'skip-missing'    => __( '管理していた記事一覧が外されているため変更しません', 'wp-neco' ),
			'skip-no-loop'    => __( '記事一覧がないため変更しません', 'wp-neco' ),
		);
		echo '<h2>' . esc_html__( '変更内容の確認', 'wp-neco' ) . '</h2><table class="widefat striped" style="max-width:860px"><tbody>';
		foreach ( $plan as $slug => $action ) {
			echo '<tr><th scope="row">' . esc_html( PostListArchive::TEMPLATES[ $slug ] ) . '</th><td>' . ( 0 === strpos( $action, 'skip' ) ? '' : '<strong>' ) . esc_html( $actions[ $action ] ?? $action ) . ( 0 === strpos( $action, 'skip' ) ? '' : '</strong>' ) . '</td></tr>';
		}
		echo '</tbody></table>';
		$diff = PostList::diff( $state['options'], $next, array( 'category' ) );
		if ( $diff && $state['templates'] ) {
			echo '<h3>' . esc_html__( '設定の変更', 'wp-neco' ) . '</h3><table class="widefat striped" style="max-width:720px"><thead><tr><th>' . esc_html__( '項目', 'wp-neco' ) . '</th><th>' . esc_html__( '現在', 'wp-neco' ) . '</th><th>' . esc_html__( '変更後', 'wp-neco' ) . '</th></tr></thead><tbody>';
			foreach ( $diff as $row ) {
				echo '<tr><td>' . esc_html( $row['label'] ) . '</td><td>' . esc_html( $row['from'] ) . '</td><td><strong>' . esc_html( $row['to'] ) . '</strong></td></tr>';
			}
			echo '</tbody></table>';
		}
		$can_apply = (bool) array_filter( $plan, static fn( $action ) => 0 !== strpos( $action, 'skip' ) );
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( PostList::ACTION );
		echo '<input type="hidden" name="action" value="' . esc_attr( PostList::ACTION ) . '"><input type="hidden" name="operation" value="archive-apply">';
		submit_button( __( 'この内容で変更', 'wp-neco' ), 'primary', 'submit', false, $can_apply ? array() : array( 'disabled' => 'disabled' ) );
		echo ' <a class="button" href="' . esc_url(
			add_query_arg(
				array(
					'page' => PostList::PAGE,
					'mode' => 'archive',
				),
				admin_url( 'admin.php' )
			)
		) . '">' . esc_html__( '戻る', 'wp-neco' ) . '</a>';
		echo '</form>';
	}

	/**
	 * Render a post list option control.
	 *
	 * @param string $label Display label.
	 * @param string $control Control.
	 */
	private function row( string $label, string $control ): void {
		// $control is built from escaped parts above.
		echo '<tr><th scope="row">' . esc_html( $label ) . '</th><td>' . $control . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	}
}
