<?php
/**
 * 「WP-NECO → 記事まわり」 screen.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

use WPNeco\Core\Admin\AdminPage;

defined( 'ABSPATH' ) || exit;

/**
 * Settings screen.
 */
final class SettingsScreen {

	public const PAGE = 'wp-neco-article';

	/**
	 * Hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 47 );
		add_action( 'admin_post_neco_article', array( $this, 'save' ) );
		add_action( 'admin_post_neco_article_views_import', array( $this, 'import_views' ) );
		add_action( 'admin_enqueue_scripts', array( $this, 'assets' ) );
	}

	/**
	 * Menu.
	 */
	public function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( '記事まわり', 'wp-neco' ), __( '記事まわり', 'wp-neco' ), 'neco_manage_settings', self::PAGE, array( $this, 'render' ) );
	}

	/**
	 * Media picker.
	 *
	 * @param string $hook Screen hook.
	 */
	public function assets( $hook ): void {
		if ( ! is_string( $hook ) || ! str_ends_with( $hook, '_page_' . self::PAGE ) ) {
			return;
		}
		wp_enqueue_media();
		wp_add_inline_script(
			'media-editor',
			'document.addEventListener("click",function(e){var b=e.target.closest("[data-neco-media]");if(!b){return;}e.preventDefault();var box=b.closest(".neco-media"),input=box.querySelector("input[type=hidden]"),img=box.querySelector("img");if(b.dataset.necoMedia==="clear"){input.value="0";img.hidden=true;img.removeAttribute("src");return;}var frame=wp.media({title:b.dataset.title,library:{type:"image"},multiple:false});frame.on("select",function(){var a=frame.state().get("selection").first().toJSON();input.value=a.id;img.src=(a.sizes&&a.sizes.medium?a.sizes.medium.url:a.url);img.hidden=false;var r=document.querySelector("input[name=\'noImage[mode]\'][value=custom]");if(r){r.checked=true;}});frame.open();});'
		);
	}

	/**
	 * Save.
	 */
	public function save(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_article' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified above.
		$post = wp_unslash( $_POST );
		// phpcs:enable
		$group = static fn( string $key ): array => isset( $post[ $key ] ) && is_array( $post[ $key ] ) ? $post[ $key ] : array();
		$no    = $group( 'noImage' );
		$rel   = $group( 'related' );
		$share = $group( 'share' );
		$bools = static function ( array $values, array $keys ): array {
			foreach ( $keys as $key ) {
				$values[ $key ] = ! empty( $values[ $key ] );
			}
			return $values;
		};
		$rel             = $bools( $rel, array( 'auto', 'fill', 'showDate', 'showExcerpt' ) );
		$rel['postTypes'] = isset( $rel['postTypes'] ) && is_array( $rel['postTypes'] ) ? $rel['postTypes'] : array();
		$share           = $bools( $share, array( 'auto' ) );
		$share['postTypes'] = isset( $share['postTypes'] ) && is_array( $share['postTypes'] ) ? $share['postTypes'] : array();
		$share['services']  = isset( $share['services'] ) && is_array( $share['services'] ) ? $share['services'] : array();
		$no['firstImage']   = ! empty( $no['firstImage'] );
		$views              = $bools( $group( 'views' ), array( 'enabled', 'column' ) );
		$views['postTypes'] = isset( $views['postTypes'] ) && is_array( $views['postTypes'] ) ? $views['postTypes'] : array();
		$pr                 = $group( 'pr' );
		$pr['postTypes']    = isset( $pr['postTypes'] ) && is_array( $pr['postTypes'] ) ? $pr['postTypes'] : array();
		$author              = $bools( $group( 'author' ), array( 'auto', 'showBio', 'showSns', 'showPosts' ) );
		$author['postTypes'] = isset( $author['postTypes'] ) && is_array( $author['postTypes'] ) ? $author['postTypes'] : array();
		update_option(
			Settings::OPTION,
			Settings::clean(
				array(
					'noImage' => $no,
					'related' => $rel,
					'share'   => $share,
					'views'   => $views,
					'pr'      => $pr,
					'author'  => $author,
				)
			),
			true
		);
		wp_safe_redirect( admin_url( 'admin.php?page=' . self::PAGE . '&neco_saved=1' ) );
		exit;
	}

	/**
	 * Take over the view counts recorded with SWELL.
	 */
	public function import_views(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_article_views_import' );
		$updated = Views::import_swell();
		wp_safe_redirect( admin_url( 'admin.php?page=' . self::PAGE . '&neco_imported=' . $updated ) );
		exit;
	}

	/**
	 * Post type checkboxes.
	 *
	 * @param string   $name     Field name.
	 * @param string[] $selected Selected types.
	 */
	private function types( string $name, array $selected ): string {
		$out = '';
		foreach ( get_post_types( array( 'public' => true ), 'objects' ) as $type ) {
			if ( 'attachment' === $type->name ) {
				continue;
			}
			$out .= '<label style="margin-right:1em"><input type="checkbox" name="' . esc_attr( $name ) . '[]" value="' . esc_attr( $type->name ) . '"' . checked( in_array( $type->name, $selected, true ), true, false ) . '> ' . esc_html( $type->label ) . '</label>';
		}
		return $out;
	}

	/**
	 * Checkbox.
	 *
	 * @param string $name  Name.
	 * @param bool   $on    Checked.
	 * @param string $label Label.
	 */
	private function check( string $name, bool $on, string $label ): string {
		return '<label><input type="checkbox" name="' . esc_attr( $name ) . '" value="1"' . checked( $on, true, false ) . '> ' . esc_html( $label ) . '</label>';
	}

	/**
	 * Select.
	 *
	 * @param string               $name    Name.
	 * @param string               $value   Value.
	 * @param array<string,string> $options Options.
	 */
	private function select( string $name, string $value, array $options ): string {
		$out = '<select name="' . esc_attr( $name ) . '">';
		foreach ( $options as $key => $label ) {
			$out .= '<option value="' . esc_attr( $key ) . '"' . selected( $value, $key, false ) . '>' . esc_html( $label ) . '</option>';
		}
		return $out . '</select>';
	}

	/**
	 * Number field.
	 *
	 * @param string $name  Name.
	 * @param int    $value Value.
	 * @param int    $min   Min.
	 * @param int    $max   Max.
	 */
	private function number( string $name, int $value, int $min, int $max ): string {
		return '<input type="number" name="' . esc_attr( $name ) . '" min="' . esc_attr( (string) $min ) . '" max="' . esc_attr( (string) $max ) . '" value="' . esc_attr( (string) $value ) . '" style="width:5em">';
	}

	/**
	 * Render.
	 */
	public function render(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			return;
		}
		$s  = Settings::get();
		$no = $s['noImage'];
		$r  = $s['related'];
		$sh = $s['share'];
		// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- helpers escape.
		echo '<div class="wrap"><h1>' . esc_html__( '記事まわり', 'wp-neco' ) . '</h1>';
		if ( isset( $_GET['neco_saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		if ( isset( $_GET['neco_imported'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			/* translators: %d: number of posts */
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html( sprintf( __( 'SWELL の閲覧数を %d 件の記事に引き継ぎました。', 'wp-neco' ), absint( $_GET['neco_imported'] ) ) ) . '</p></div>'; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		}
		echo '<p>' . esc_html__( '記事の一覧やカードの画像、記事の下の関連記事、SNS シェアボタン、著者ボックス、閲覧数、PR 表記を設定します。どれもオンにするまで表示は変わりません。記事ごとの切り替えは編集画面の右側「記事まわり（WP-NECO）」にあります。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_article' );
		echo '<input type="hidden" name="action" value="neco_article">';

		echo '<h2>' . esc_html__( 'アイキャッチがない記事の画像', 'wp-neco' ) . '</h2><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '本文の画像', 'wp-neco' ) . '</th><td>' . $this->check( 'noImage[firstImage]', $no['firstImage'], __( '本文の最初の画像をアイキャッチの代わりに使う', 'wp-neco' ) ) . '<p class="description">' . esc_html__( 'メディアライブラリーの画像だけが対象です（外部の画像は使いません）。', 'wp-neco' ) . '</p></td></tr>';
		$url = $no['image'] ? (string) wp_get_attachment_image_url( $no['image'], 'medium' ) : '';
		echo '<tr><th>' . esc_html__( '画像がないとき', 'wp-neco' ) . '</th><td><fieldset>';
		echo '<label><input type="radio" name="noImage[mode]" value="none"' . checked( $no['mode'], 'none', false ) . '> ' . esc_html__( '何も出さない（今まで通り）', 'wp-neco' ) . '</label><br>';
		echo '<label><input type="radio" name="noImage[mode]" value="builtin"' . checked( $no['mode'], 'builtin', false ) . '> ' . esc_html__( '「NO IMAGE」の画像を出す', 'wp-neco' ) . '</label> <img src="' . esc_url( NECO_URL . Thumbnail::BUILTIN ) . '" alt="" width="96" height="54" style="vertical-align:middle;border:1px solid #dcdcde"><br>';
		echo '<label><input type="radio" name="noImage[mode]" value="custom"' . checked( $no['mode'], 'custom', false ) . '> ' . esc_html__( '選んだ画像を出す', 'wp-neco' ) . '</label>';
		echo '<div class="neco-media" style="margin:8px 0 0 24px"><input type="hidden" name="noImage[image]" value="' . esc_attr( (string) $no['image'] ) . '"><img alt="" style="display:block;max-width:240px;height:auto;margin-bottom:8px"' . ( '' !== $url ? ' src="' . esc_url( $url ) . '"' : ' hidden' ) . '><button type="button" class="button" data-neco-media="pick" data-title="' . esc_attr__( 'アイキャッチがないときの画像', 'wp-neco' ) . '">' . esc_html__( '画像を選ぶ', 'wp-neco' ) . '</button> <button type="button" class="button-link" data-neco-media="clear">' . esc_html__( '外す', 'wp-neco' ) . '</button></div>';
		echo '</fieldset><p class="description">' . esc_html__( '記事一覧・投稿カード・関連記事などで使います。記事のページの上部には出しません。編集画面のアイキャッチ欄は空のままです。', 'wp-neco' ) . '</p></td></tr>';
		echo '</tbody></table>';

		echo '<h2>' . esc_html__( '関連記事', 'wp-neco' ) . '</h2><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '自動で入れる', 'wp-neco' ) . '</th><td>' . $this->check( 'related[auto]', $r['auto'], __( '記事の本文の下に関連記事を入れる', 'wp-neco' ) ) . '<p>' . $this->types( 'related[postTypes]', $r['postTypes'] ) . '</p><p class="description">' . esc_html__( '好きな場所に置きたいときは、ブロック「WP-NECO 投稿カード」の「何を表示するか → 関連記事」を使います。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th><label for="neco-related-title">' . esc_html__( '見出し', 'wp-neco' ) . '</label></th><td><input id="neco-related-title" name="related[title]" class="regular-text" value="' . esc_attr( $r['title'] ) . '"></td></tr>';
		echo '<tr><th>' . esc_html__( '関連の決め方', 'wp-neco' ) . '</th><td>' . $this->select(
			'related[by]',
			$r['by'],
			array(
				'both'     => __( 'カテゴリーとタグ（共通が多い順）', 'wp-neco' ),
				'category' => __( 'カテゴリーだけ', 'wp-neco' ),
				'tag'      => __( 'タグだけ', 'wp-neco' ),
			)
		) . '<p>' . $this->check( 'related[fill]', $r['fill'], __( '足りないときは新しい記事で埋める', 'wp-neco' ) ) . '</p></td></tr>';
		echo '<tr><th>' . esc_html__( '件数と列', 'wp-neco' ) . '</th><td><label>' . esc_html__( '件数', 'wp-neco' ) . ' ' . $this->number( 'related[count]', $r['count'], 1, 12 ) . '</label>　<label>' . esc_html__( 'PC の列数', 'wp-neco' ) . ' ' . $this->number( 'related[columns]', $r['columns'], 1, 6 ) . '</label>　<label>' . esc_html__( 'スマホの列数', 'wp-neco' ) . ' ' . $this->number( 'related[columnsMobile]', $r['columnsMobile'], 1, 3 ) . '</label></td></tr>';
		echo '<tr><th>' . esc_html__( '表示する項目', 'wp-neco' ) . '</th><td>' . $this->check( 'related[showDate]', $r['showDate'], __( '日付', 'wp-neco' ) ) . '　' . $this->check( 'related[showExcerpt]', $r['showExcerpt'], __( '抜粋', 'wp-neco' ) ) . '</td></tr>';
		echo '</tbody></table>';

		echo '<h2>' . esc_html__( 'SNS シェアボタン', 'wp-neco' ) . '</h2><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '自動で入れる', 'wp-neco' ) . '</th><td>' . $this->check( 'share[auto]', $sh['auto'], __( '記事にシェアボタンを入れる', 'wp-neco' ) ) . '<p>' . $this->types( 'share[postTypes]', $sh['postTypes'] ) . '</p><p class="description">' . esc_html__( '本文にブロック「WP-NECO シェアボタン」を置いた記事には、自動では入りません。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th>' . esc_html__( '場所', 'wp-neco' ) . '</th><td>' . $this->select(
			'share[position]',
			$sh['position'],
			array(
				'bottom' => __( '本文の下', 'wp-neco' ),
				'top'    => __( '本文の上', 'wp-neco' ),
				'both'   => __( '本文の上と下', 'wp-neco' ),
			)
		) . '</td></tr>';
		echo '<tr><th>' . esc_html__( 'サービス', 'wp-neco' ) . '</th><td>';
		$names = array(
			'x'        => 'X',
			'facebook' => 'Facebook',
			'hatena'   => __( 'はてなブックマーク', 'wp-neco' ),
			'line'     => 'LINE',
			'copy'     => __( 'URL をコピー', 'wp-neco' ),
		);
		foreach ( Settings::SERVICES as $service ) {
			echo '<label style="margin-right:1em"><input type="checkbox" name="share[services][]" value="' . esc_attr( $service ) . '"' . checked( in_array( $service, $sh['services'], true ), true, false ) . '> ' . esc_html( $names[ $service ] ) . '</label>';
		}
		echo '<p class="description">' . esc_html__( 'ボタンはただのリンクです。各サービスのスクリプトは読み込まず、シェア数も数えません。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th>' . esc_html__( '見た目', 'wp-neco' ) . '</th><td>' . $this->select(
			'share[style]',
			$sh['style'],
			array(
				'color'   => __( '色付き', 'wp-neco' ),
				'outline' => __( '枠線', 'wp-neco' ),
				'icon'    => __( 'アイコンだけ（丸）', 'wp-neco' ),
			)
		) . '</td></tr>';
		echo '<tr><th><label for="neco-share-title">' . esc_html__( '見出し', 'wp-neco' ) . '</label></th><td><input id="neco-share-title" name="share[title]" class="regular-text" value="' . esc_attr( $sh['title'] ) . '"><p class="description">' . esc_html__( '空にすると見出しなしになります。', 'wp-neco' ) . '</p></td></tr>';
		echo '</tbody></table>';

		$au = $s['author'];
		echo '<h2>' . esc_html__( '著者ボックス', 'wp-neco' ) . '</h2><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '自動で入れる', 'wp-neco' ) . '</th><td>' . $this->check( 'author[auto]', $au['auto'], __( '記事の本文の下に「この記事を書いた人」を入れる', 'wp-neco' ) ) . '<p>' . $this->types( 'author[postTypes]', $au['postTypes'] ) . '</p><p class="description">' . esc_html__( '関連記事の前に入ります。好きな場所に置きたいときは、ブロック「WP-NECO 著者ボックス」を使います（置いた記事には自動では入りません）。肩書き・SNS は「ユーザー → プロフィール」の「著者ボックス（WP-NECO）」で、写真は Gravatar で設定します。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th><label for="neco-author-title">' . esc_html__( '見出し', 'wp-neco' ) . '</label></th><td><input id="neco-author-title" name="author[title]" class="regular-text" value="' . esc_attr( $au['title'] ) . '"><p class="description">' . esc_html__( '空にすると見出しなしになります。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th>' . esc_html__( '表示する項目', 'wp-neco' ) . '</th><td>' . $this->check( 'author[showBio]', $au['showBio'], __( 'プロフィール（紹介文）', 'wp-neco' ) ) . '　' . $this->check( 'author[showSns]', $au['showSns'], __( 'サイト・SNS のリンク', 'wp-neco' ) ) . '　' . $this->check( 'author[showPosts]', $au['showPosts'], __( '「○○ の記事一覧」のリンク', 'wp-neco' ) ) . '</td></tr>';
		echo '</tbody></table>';

		$v  = $s['views'];
		$pr = $s['pr'];
		echo '<h2>' . esc_html__( '閲覧数', 'wp-neco' ) . '</h2><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '記録する', 'wp-neco' ) . '</th><td>' . $this->check( 'views[enabled]', $v['enabled'], __( '記事の閲覧数を記録する', 'wp-neco' ) ) . '<p>' . $this->types( 'views[postTypes]', $v['postTypes'] ) . '</p><p class="description">' . esc_html__( 'ページが表示されたあとにブラウザーから数えるので、ページキャッシュを使っていても数えられます。ログイン中の人・検索エンジンなどのロボット・同じタブでの再読み込みは数えません。記録した数は、ブロック「WP-NECO 投稿カード」の並び順「人気順」で使えます。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th>' . esc_html__( '管理画面', 'wp-neco' ) . '</th><td>' . $this->check( 'views[column]', $v['column'], __( '投稿一覧に「閲覧数」の列を出す（並べ替えもできます）', 'wp-neco' ) ) . '</td></tr>';
		echo '</tbody></table>';

		echo '<h2>' . esc_html__( 'PR 表記', 'wp-neco' ) . '</h2><p>' . esc_html__( '広告やアフィリエイトのリンクを含む記事の冒頭に、そのことを書いた表示を出します（2023 年 10 月からのステルスマーケティング規制への対応）。', 'wp-neco' ) . '</p><table class="form-table" role="presentation"><tbody>';
		echo '<tr><th>' . esc_html__( '表示する記事', 'wp-neco' ) . '</th><td><fieldset>';
		foreach (
			array(
				'off'    => __( '出さない', 'wp-neco' ),
				'all'    => __( '選んだ投稿タイプのすべての記事（記事ごとに「出さない」も選べます）', 'wp-neco' ),
				'chosen' => __( '記事ごとに「PR 表記を出す」をオンにした記事だけ', 'wp-neco' ),
			) as $key => $label
		) {
			echo '<label><input type="radio" name="pr[mode]" value="' . esc_attr( $key ) . '"' . checked( $pr['mode'], $key, false ) . '> ' . esc_html( $label ) . '</label><br>';
		}
		echo '</fieldset><p>' . $this->types( 'pr[postTypes]', $pr['postTypes'] ) . '</p><p class="description">' . esc_html__( '記事ごとの切り替えは、編集画面の右側「記事まわり（WP-NECO）」にあります。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th><label for="neco-pr-label">' . esc_html__( 'ラベル', 'wp-neco' ) . '</label></th><td><input id="neco-pr-label" name="pr[label]" class="small-text" style="width:8em" value="' . esc_attr( $pr['label'] ) . '"><p class="description">' . esc_html__( '「PR」「広告」など。空にするとラベルなしになります。', 'wp-neco' ) . '</p></td></tr>';
		echo '<tr><th><label for="neco-pr-text">' . esc_html__( '文章', 'wp-neco' ) . '</label></th><td><input id="neco-pr-text" name="pr[text]" class="large-text" value="' . esc_attr( $pr['text'] ) . '"></td></tr>';
		echo '<tr><th>' . esc_html__( '見た目', 'wp-neco' ) . '</th><td>' . $this->select(
			'pr[style]',
			$pr['style'],
			array(
				'box'   => __( '枠で囲む', 'wp-neco' ),
				'line'  => __( '下に線', 'wp-neco' ),
				'small' => __( '小さな文字だけ', 'wp-neco' ),
			)
		) . '</td></tr>';
		echo '</tbody></table>';
		submit_button();
		echo '</form>';

		$swell = Views::swell_posts();
		if ( $swell ) {
			echo '<h2>' . esc_html__( 'SWELL の閲覧数の引き継ぎ', 'wp-neco' ) . '</h2>';
			/* translators: %d: number of posts */
			echo '<p>' . esc_html( sprintf( __( 'SWELL で記録した閲覧数が %d 件の記事にあります。WP-NECO の閲覧数に引き継ぎます（記事ごとに大きいほうの数を残すので、何度押しても二重には数えません）。', 'wp-neco' ), $swell ) ) . '</p>';
			echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
			wp_nonce_field( 'neco_article_views_import' );
			echo '<input type="hidden" name="action" value="neco_article_views_import">';
			submit_button( __( 'SWELL の閲覧数を引き継ぐ', 'wp-neco' ), 'secondary', 'submit', false );
			echo '</form>';
		}
		echo '</div>';
		// phpcs:enable
	}
}
