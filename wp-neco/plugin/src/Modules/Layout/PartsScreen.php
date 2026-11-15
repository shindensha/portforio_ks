<?php
/**
 * "WP-NECO → ヘッダー・フッター" (design §7.8.5): rules that switch the header / footer part
 * by conditions (ConditionEngine). The parts themselves are edited in the site editor.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

use WPNeco\Core\Admin\AdminPage;

defined( 'ABSPATH' ) || exit;

/**
 * Header / footer rules screen.
 */
final class PartsScreen {

	public const PAGE = 'wp-neco-parts';

	/**
	 * Hooks.
	 */
	public function hooks(): void {
		// The menu entry belongs to the header / footer studio, which shows these rules too.
		add_action( 'admin_post_neco_part_rules', array( $this, 'save' ) );
	}

	/**
	 * Menu.
	 */
	public function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( 'ヘッダー・フッター', 'wp-neco' ), __( 'ヘッダー・フッター', 'wp-neco' ), 'neco_edit_site_design', self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Save rules.
	 */
	public function save(): void {
		if ( ! current_user_can( 'neco_edit_site_design' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_part_rules' );
		$raw = isset( $_POST['rules'] ) && is_array( $_POST['rules'] ) ? wp_unslash( $_POST['rules'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- sanitized per field below.
		$out = array();
		foreach ( PartRules::AREAS as $area ) {
			$out[ $area ] = array();
			foreach ( (array) ( $raw[ $area ] ?? array() ) as $rule ) {
				$part = sanitize_title( (string) ( $rule['part'] ?? '' ) );
				if ( '' === $part || ! empty( $rule['delete'] ) ) {
					continue;
				}
				$out[ $area ][] = array(
					'part' => $part,
					'when' => ConditionEngine::sanitize( (array) ( $rule['when'] ?? array() ) ),
				);
			}
		}
		update_option( PartRules::OPTION, $out, true );
		wp_safe_redirect( admin_url( 'admin.php?page=' . self::PAGE . '&neco_saved=1' ) );
		exit;
	}

	/**
	 * Checkbox list.
	 *
	 * @param string                  $name    Field name.
	 * @param array<array-key,string> $options Options.
	 * @param array<int,mixed>        $checked Checked values.
	 */
	private static function checks( string $name, array $options, array $checked ): string {
		$html = '';
		foreach ( $options as $value => $label ) {
			$html .= '<label style="margin-right:12px;white-space:nowrap"><input type="checkbox" name="' . esc_attr( $name ) . '[]" value="' . esc_attr( (string) $value ) . '"' . checked( in_array( $value, $checked, false ), true, false ) . '> ' . esc_html( $label ) . '</label> '; // phpcs:ignore WordPress.PHP.StrictInArray.FoundNonStrictFalse -- ids and slugs compared loosely on purpose.
		}
		return $html;
	}

	/**
	 * Render.
	 */
	public function render(): void {
		echo '<div class="wrap"><h1>' . esc_html__( 'ヘッダー・フッター', 'wp-neco' ) . '</h1>';
		$this->render_rules();
		echo '</div>';
	}

	/**
	 * The rules form (shown under the header / footer studio).
	 */
	public function render_rules(): void {
		if ( ! current_user_can( 'neco_edit_site_design' ) ) {
			return;
		}
		$rules = PartRules::rules();
		$pages = array(
			'front'    => __( 'トップページ', 'wp-neco' ),
			'blog'     => __( '投稿一覧', 'wp-neco' ),
			'singular' => __( '個別ページ全般', 'wp-neco' ),
			'page'     => __( '固定ページ', 'wp-neco' ),
			'post'     => __( '投稿', 'wp-neco' ),
			'archive'  => __( 'アーカイブ', 'wp-neco' ),
			'search'   => __( '検索結果', 'wp-neco' ),
			'404'      => __( '404', 'wp-neco' ),
		);
		$types = array();
		foreach ( get_post_types( array( 'public' => true ), 'objects' ) as $type ) {
			if ( 'attachment' !== $type->name ) {
				$types[ $type->name ] = $type->label;
			}
		}
		$cats = array();
		foreach ( get_categories( array( 'hide_empty' => false ) ) as $cat ) {
			$cats[ $cat->term_id ] = $cat->name;
		}
		$templates = array();
		foreach ( get_block_templates( array(), 'wp_template' ) as $template ) {
			$templates[ $template->slug ] = $template->title ? $template->title : $template->slug;
		}
		$languages = array();
		if ( function_exists( 'pll_languages_list' ) ) {
			foreach ( (array) pll_languages_list( array( 'fields' => '' ) ) as $language ) {
				if ( is_object( $language ) ) {
					$languages[ $language->slug ] = $language->name;
				}
			}
		}
		echo '<div class="neco-part-rules-wrap">';
		if ( isset( $_GET['neco_saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		echo '<p>' . esc_html__( '条件に合うページでだけ、別のヘッダー・フッター（テンプレートパーツ）を使います。上のルールから順に調べ、最初に合ったものを使います。条件を空にすると、すべてのページに合います。ページごとの指定（投稿の編集画面「表示（WP-NECO）」）がある場合は、そちらを優先します。', 'wp-neco' ) . '</p>';
		echo '<p><a class="button" href="' . esc_url( admin_url( 'site-editor.php?postType=wp_template_part' ) ) . '">' . esc_html__( 'ヘッダー・フッターを作成・編集する（サイトエディター）', 'wp-neco' ) . '</a></p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_part_rules' );
		echo '<input type="hidden" name="action" value="neco_part_rules">';
		foreach ( PartRules::AREAS as $area ) {
			$parts = PartRules::parts( $area );
			echo '<h2>' . esc_html( 'header' === $area ? __( 'ヘッダーのルール', 'wp-neco' ) : __( 'フッターのルール', 'wp-neco' ) ) . '</h2>';
			if ( count( $parts ) < 2 ) {
				echo '<p class="description">' . esc_html__( '切り替え先にするテンプレートパーツが1つしかありません。サイトエディターでもう1つ作ると、ここで選べます。', 'wp-neco' ) . '</p>';
			}
			$list   = $rules[ $area ];
			$list[] = array(
				'part' => '',
				'when' => ConditionEngine::sanitize( array() ),
			);
			foreach ( $list as $i => $rule ) {
				$base = 'rules[' . $area . '][' . $i . ']';
				$new  = '' === $rule['part'];
				echo '<table class="form-table neco-part-rule" role="presentation" style="border:1px solid #dcdcde;background:#fff;margin-bottom:12px"><tbody>';
				echo '<tr><th>' . esc_html( $new ? __( '新しいルール', 'wp-neco' ) : sprintf( /* translators: %d: rule number */ __( 'ルール %d', 'wp-neco' ), $i + 1 ) ) . '</th><td><label>' . esc_html__( '使うパーツ', 'wp-neco' ) . ' <select name="' . esc_attr( $base . '[part]' ) . '"><option value="">' . esc_html__( '（選択）', 'wp-neco' ) . '</option>';
				foreach ( $parts as $slug => $title ) {
					echo '<option value="' . esc_attr( $slug ) . '"' . selected( $rule['part'], $slug, false ) . '>' . esc_html( $title ) . '</option>';
				}
				echo '</select></label>';
				if ( ! $new ) {
					echo ' <label><input type="checkbox" name="' . esc_attr( $base . '[delete]' ) . '" value="1"> ' . esc_html__( 'このルールを削除', 'wp-neco' ) . '</label>';
				}
				echo '</td></tr>';
				echo '<tr><th>' . esc_html__( 'ページの種類', 'wp-neco' ) . '</th><td>' . self::checks( $base . '[when][pages]', $pages, $rule['when']['pages'] ) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in checks().
				echo '<tr><th>' . esc_html__( '投稿タイプ', 'wp-neco' ) . '</th><td>' . self::checks( $base . '[when][postTypes]', $types, $rule['when']['postTypes'] ) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in checks().
				if ( $cats ) {
					echo '<tr><th>' . esc_html__( 'カテゴリー', 'wp-neco' ) . '</th><td>' . self::checks( $base . '[when][categories]', $cats, $rule['when']['categories'] ) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in checks().
				}
				echo '<tr><th>' . esc_html__( 'テンプレート', 'wp-neco' ) . '</th><td>' . self::checks( $base . '[when][templates]', $templates, $rule['when']['templates'] ) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in checks().
				echo '<tr><th>' . esc_html__( 'ログイン', 'wp-neco' ) . '</th><td><select name="' . esc_attr( $base . '[when][login]' ) . '"><option value="">' . esc_html__( '問わない', 'wp-neco' ) . '</option><option value="in"' . selected( $rule['when']['login'], 'in', false ) . '>' . esc_html__( 'ログイン中', 'wp-neco' ) . '</option><option value="out"' . selected( $rule['when']['login'], 'out', false ) . '>' . esc_html__( 'ログインしていない', 'wp-neco' ) . '</option></select></td></tr>';
				if ( $languages ) {
					echo '<tr><th>' . esc_html__( '言語', 'wp-neco' ) . '</th><td>' . self::checks( $base . '[when][languages]', $languages, $rule['when']['languages'] ) . '</td></tr>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in checks().
				}
				echo '</tbody></table>';
			}
		}
		submit_button();
		echo '</form></div>';
	}
}
