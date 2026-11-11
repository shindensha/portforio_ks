<?php
/**
 * ブロックエディタ用「パララックスシーン」ブロック。
 *
 * @package ParallaxStudio
 */

defined( 'ABSPATH' ) || exit;

class PXS_Block {

	public static function init() {
		wp_register_script(
			'pxs-block',
			PXS_URL . 'assets/js/block.js',
			array( 'wp-blocks', 'wp-element', 'wp-components', 'wp-block-editor' ),
			PXS_VERSION,
			true
		);

		register_block_type(
			'parallax-studio/scene',
			array(
				'api_version'     => 2,
				'editor_script'   => 'pxs-block',
				'render_callback' => array( __CLASS__, 'render' ),
				'attributes'      => array(
					'sceneId' => array(
						'type'    => 'number',
						'default' => 0,
					),
					'align'   => array(
						'type'    => 'string',
						'default' => 'full',
					),
				),
				'supports'        => array(
					'align' => array( 'wide', 'full' ),
					'html'  => false,
				),
			)
		);

		add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'editor_data' ) );
	}

	public static function editor_data() {
		$scenes = get_posts(
			array(
				'post_type'      => PXS_POST_TYPE,
				'post_status'    => array( 'publish', 'draft', 'pending', 'private' ),
				'posts_per_page' => 200,
				'orderby'        => 'modified',
				'order'          => 'DESC',
			)
		);
		$list   = array();
		foreach ( $scenes as $p ) {
			$list[] = array(
				'id'      => $p->ID,
				'title'   => $p->post_title ? $p->post_title : '(無題)',
				'status'  => $p->post_status,
				'editUrl' => PXS_Admin::editor_url( $p->ID ),
			);
		}
		wp_add_inline_script(
			'pxs-block',
			'window.PXS_BLOCK = ' . wp_json_encode(
				array(
					'scenes' => $list,
					'newUrl' => admin_url( 'post-new.php?post_type=' . PXS_POST_TYPE ),
				),
				JSON_HEX_TAG | JSON_UNESCAPED_UNICODE
			) . ';',
			'before'
		);
	}

	public static function render( $attrs ) {
		$id = isset( $attrs['sceneId'] ) ? (int) $attrs['sceneId'] : 0;
		if ( ! $id ) {
			return '';
		}
		// ブロックエディタのサーバーサイドレンダー（REST）ではプレースホルダーを返す。
		if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
			return '';
		}
		return '<div class="wp-block-parallax-studio-scene">' . PXS_Render::render_post( $id ) . '</div>';
	}
}
