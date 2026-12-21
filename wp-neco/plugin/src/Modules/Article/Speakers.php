<?php
/**
 * ふきだし: the people who speak in 「WP-NECO ふきだし」 blocks (name, icon, look), registered
 * once in 「WP-NECO → ふきだし」 and picked in the block. Kept in the option `neco_speakers`.
 * A block refers to a person by id, so changing the icon later changes every block.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

use WPNeco\Core\Admin\AdminPage;

defined( 'ABSPATH' ) || exit;

/**
 * Speakers.
 */
final class Speakers {

	public const OPTION = 'neco_speakers';
	public const PAGE   = 'wp-neco-speakers';
	public const MAX    = 50;

	/** Bubble colors. */
	public const COLORS = array( 'gray', 'blue', 'green', 'red', 'yellow', 'white' );

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_action( 'enqueue_block_editor_assets', array( self::class, 'editor_data' ) );
		if ( is_admin() ) {
			add_action( 'admin_menu', array( self::class, 'menu' ), 48 );
			add_action( 'admin_post_neco_speakers', array( self::class, 'save' ) );
			add_action( 'admin_enqueue_scripts', array( self::class, 'assets' ) );
		}
	}

	/**
	 * Registered people.
	 *
	 * @return array<int,array{id:string,name:string,image:int,shape:string,position:string,color:string}>
	 */
	public static function all(): array {
		$raw = get_option( self::OPTION, array() );
		return self::clean( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * One person by id (null when not registered).
	 *
	 * @param string $id Id.
	 * @return array{id:string,name:string,image:int,shape:string,position:string,color:string}|null
	 */
	public static function find( string $id ): ?array {
		foreach ( self::all() as $speaker ) {
			if ( $speaker['id'] === $id ) {
				return $speaker;
			}
		}
		return null;
	}

	/**
	 * Clean the list: rows without a name are dropped, ids are kept (or made) and unique.
	 *
	 * @param array<int|string,mixed> $raw Rows.
	 * @return array<int,array{id:string,name:string,image:int,shape:string,position:string,color:string}>
	 */
	public static function clean( array $raw ): array {
		$out  = array();
		$used = array();
		foreach ( $raw as $row ) {
			if ( ! is_array( $row ) || ! empty( $row['delete'] ) ) {
				continue;
			}
			$name = mb_substr( trim( sanitize_text_field( (string) ( $row['name'] ?? '' ) ) ), 0, 40 );
			if ( '' === $name ) {
				continue;
			}
			$id = substr( preg_replace( '/[^a-z0-9]/', '', strtolower( (string) ( $row['id'] ?? '' ) ) ), 0, 20 );
			if ( '' === $id || isset( $used[ $id ] ) ) {
				do {
					$id = 's' . substr( md5( $name . count( $out ) . wp_rand() ), 0, 7 );
				} while ( isset( $used[ $id ] ) );
			}
			$used[ $id ] = true;
			$out[]       = array(
				'id'       => $id,
				'name'     => $name,
				'image'    => max( 0, (int) ( $row['image'] ?? 0 ) ),
				'shape'    => 'square' === ( $row['shape'] ?? '' ) ? 'square' : 'circle',
				'position' => 'right' === ( $row['position'] ?? '' ) ? 'right' : 'left',
				'color'    => in_array( $row['color'] ?? '', self::COLORS, true ) ? (string) $row['color'] : 'gray',
			);
			if ( count( $out ) >= self::MAX ) {
				break;
			}
		}
		return $out;
	}

	/**
	 * The list for the block editor (`window.necoSpeakers`), with icon URLs.
	 */
	public static function editor_data(): void {
		$list = array();
		foreach ( self::all() as $speaker ) {
			$speaker['url'] = $speaker['image'] ? (string) wp_get_attachment_image_url( $speaker['image'], 'thumbnail' ) : '';
			$list[]         = $speaker;
		}
		wp_add_inline_script(
			'wp-blocks',
			'window.necoSpeakers=' . wp_json_encode(
				array(
					'list'    => $list,
					'manage'  => current_user_can( 'neco_manage_settings' ) ? admin_url( 'admin.php?page=' . self::PAGE ) : '',
				)
			) . ';',
			'before'
		);
	}

	/**
	 * Menu.
	 */
	public static function menu(): void {
		add_submenu_page( AdminPage::SLUG, __( 'ふきだし', 'wp-neco' ), __( 'ふきだし', 'wp-neco' ), 'neco_manage_settings', self::PAGE, array( self::class, 'render' ) );
	}

	/**
	 * Media picker for the icons.
	 *
	 * @param string $hook Screen hook.
	 */
	public static function assets( $hook ): void {
		if ( ! is_string( $hook ) || ! str_ends_with( $hook, '_page_' . self::PAGE ) ) {
			return;
		}
		wp_enqueue_media();
		wp_add_inline_script(
			'media-editor',
			'document.addEventListener("click",function(e){var b=e.target.closest("[data-neco-icon]");if(!b){return;}e.preventDefault();var box=b.closest(".neco-speaker-icon"),input=box.querySelector("input[type=hidden]"),img=box.querySelector("img");if(b.dataset.necoIcon==="clear"){input.value="0";img.hidden=true;img.removeAttribute("src");return;}var frame=wp.media({title:b.dataset.title,library:{type:"image"},multiple:false});frame.on("select",function(){var a=frame.state().get("selection").first().toJSON();input.value=a.id;img.src=(a.sizes&&a.sizes.thumbnail?a.sizes.thumbnail.url:a.url);img.hidden=false;});frame.open();});'
		);
	}

	/**
	 * Save.
	 */
	public static function save(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		check_admin_referer( 'neco_speakers' );
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- verified above.
		$rows = isset( $_POST['speakers'] ) && is_array( $_POST['speakers'] ) ? wp_unslash( $_POST['speakers'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- cleaned by clean().
		// phpcs:enable
		update_option( self::OPTION, self::clean( $rows ), false );
		wp_safe_redirect( admin_url( 'admin.php?page=' . self::PAGE . '&neco_saved=1' ) );
		exit;
	}

	/**
	 * Labels of the bubble colors.
	 *
	 * @return array<string,string>
	 */
	public static function color_labels(): array {
		return array(
			'gray'   => __( 'グレー', 'wp-neco' ),
			'blue'   => __( '青', 'wp-neco' ),
			'green'  => __( '緑', 'wp-neco' ),
			'red'    => __( '赤', 'wp-neco' ),
			'yellow' => __( '黄', 'wp-neco' ),
			'white'  => __( '白（枠線）', 'wp-neco' ),
		);
	}

	/**
	 * One row of the form.
	 *
	 * @param int                 $i   Row number.
	 * @param array<string,mixed> $row Person (empty for the new row).
	 */
	private static function row( int $i, array $row ): string {
		$name   = 'speakers[' . $i . ']';
		$url    = ! empty( $row['image'] ) ? (string) wp_get_attachment_image_url( (int) $row['image'], 'thumbnail' ) : '';
		$select = static function ( string $field, string $value, array $options ) use ( $name ): string {
			$out = '<select name="' . esc_attr( $name . '[' . $field . ']' ) . '">';
			foreach ( $options as $key => $label ) {
				$out .= '<option value="' . esc_attr( $key ) . '"' . selected( $value, $key, false ) . '>' . esc_html( $label ) . '</option>';
			}
			return $out . '</select>';
		};
		$out  = '<tr><td class="neco-speaker-icon"><input type="hidden" name="' . esc_attr( $name . '[image]' ) . '" value="' . esc_attr( (string) ( $row['image'] ?? 0 ) ) . '">';
		$out .= '<img alt="" width="64" height="64" style="display:block;width:64px;height:64px;object-fit:cover;border-radius:50%;margin-bottom:6px"' . ( '' !== $url ? ' src="' . esc_url( $url ) . '"' : ' hidden' ) . '>';
		$out .= '<button type="button" class="button button-small" data-neco-icon="pick" data-title="' . esc_attr__( 'アイコンの画像', 'wp-neco' ) . '">' . esc_html__( '画像を選ぶ', 'wp-neco' ) . '</button> <button type="button" class="button-link" data-neco-icon="clear">' . esc_html__( '外す', 'wp-neco' ) . '</button></td>';
		$out .= '<td><input type="hidden" name="' . esc_attr( $name . '[id]' ) . '" value="' . esc_attr( (string) ( $row['id'] ?? '' ) ) . '"><input type="text" class="regular-text" style="width:12em" name="' . esc_attr( $name . '[name]' ) . '" value="' . esc_attr( (string) ( $row['name'] ?? '' ) ) . '" aria-label="' . esc_attr__( '名前', 'wp-neco' ) . '"' . ( empty( $row ) ? ' placeholder="' . esc_attr__( '新しく追加する人の名前', 'wp-neco' ) . '"' : '' ) . '></td>';
		$out .= '<td>' . $select(
			'shape',
			(string) ( $row['shape'] ?? 'circle' ),
			array(
				'circle' => __( '丸', 'wp-neco' ),
				'square' => __( '四角', 'wp-neco' ),
			)
		) . '</td>';
		$out .= '<td>' . $select(
			'position',
			(string) ( $row['position'] ?? 'left' ),
			array(
				'left'  => __( '左', 'wp-neco' ),
				'right' => __( '右', 'wp-neco' ),
			)
		) . '</td>';
		$out .= '<td>' . $select( 'color', (string) ( $row['color'] ?? 'gray' ), self::color_labels() ) . '</td>';
		$out .= '<td>' . ( empty( $row ) ? '' : '<label><input type="checkbox" name="' . esc_attr( $name . '[delete]' ) . '" value="1"> ' . esc_html__( '削除', 'wp-neco' ) . '</label>' ) . '</td></tr>';
		return $out;
	}

	/**
	 * Render.
	 */
	public static function render(): void {
		if ( ! current_user_can( 'neco_manage_settings' ) ) {
			return;
		}
		$list = self::all();
		echo '<div class="wrap"><h1>' . esc_html__( 'ふきだし', 'wp-neco' ) . '</h1>';
		if ( isset( $_GET['neco_saved'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( '保存しました。', 'wp-neco' ) . '</p></div>';
		}
		echo '<p>' . esc_html__( 'ブロック「WP-NECO ふきだし」で話す人を登録します。ブロックでは名前を選ぶだけで、アイコン・向き・色が入ります。あとでアイコンを変えると、その人のふきだしがすべて変わります。', 'wp-neco' ) . '</p>';
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'neco_speakers' );
		echo '<input type="hidden" name="action" value="neco_speakers">';
		echo '<table class="widefat striped" style="max-width:960px"><thead><tr><th>' . esc_html__( 'アイコン', 'wp-neco' ) . '</th><th>' . esc_html__( '名前', 'wp-neco' ) . '</th><th>' . esc_html__( '形', 'wp-neco' ) . '</th><th>' . esc_html__( 'いつもの向き', 'wp-neco' ) . '</th><th>' . esc_html__( 'ふきだしの色', 'wp-neco' ) . '</th><th></th></tr></thead><tbody>';
		foreach ( $list as $i => $row ) {
			echo self::row( $i, $row ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in row().
		}
		if ( count( $list ) < self::MAX ) {
			echo self::row( count( $list ), array() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in row().
		}
		echo '</tbody></table><p class="description">' . esc_html__( '一番下の行に名前を入れて保存すると追加されます（続けて追加するときは、保存したあとにもう一度）。削除した人のふきだしは、ブロックに残っている名前とアイコンで表示されます。', 'wp-neco' ) . '</p>';
		submit_button();
		echo '</form></div>';
	}
}
