<?php
/**
 * Saves a translation as a draft linked to its source (design §7.5.6, §7.5.7).
 *
 * The browser sends the translated title, excerpt and post content. The content is checked
 * against the source (Validator), internal links are resolved, and the post is created (or the
 * existing translation updated) and linked with Polylang. The machine translation is recorded in
 * the translation memory, and block hashes are stored for later source updates.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

use WPNeco\Core\I18n\Languages;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Creates and updates translation drafts.
 */
final class Drafts {

	/**
	 * Save a translation.
	 *
	 * @param \WP_Post            $source  Source post.
	 * @param string              $lang    Target language slug.
	 * @param array<string,mixed> $payload title, excerpt, content, segments (source/target pairs).
	 * @return array<string,mixed>|WP_Error
	 */
	public static function save( \WP_Post $source, string $lang, array $payload ) {
		if ( ! in_array( $lang, Languages::slugs(), true ) ) {
			return new WP_Error( 'neco_tr_lang', __( '翻訳先の言語が見つかりません。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$source_lang = Languages::of_post( $source->ID );
		if ( '' === $source_lang ) {
			return new WP_Error( 'neco_tr_source_lang', __( '原文の言語が設定されていません。Polylang で言語を設定して保存してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		if ( $source_lang === $lang ) {
			return new WP_Error( 'neco_tr_same_lang', __( '原文と同じ言語には翻訳できません。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$content = (string) ( $payload['content'] ?? '' );
		$problem = Validator::problem( (string) $source->post_content, $content );
		if ( null !== $problem ) {
			return new WP_Error( 'neco_tr_structure', $problem, array( 'status' => 422 ) );
		}
		$link_base             = (string) get_permalink( $source->ID );
		[ $content, $pending ] = LinkResolver::resolve( $content, $lang, $link_base );

		$translations = Languages::translations( $source->ID );
		$existing     = (int) ( $translations[ $lang ] ?? 0 );
		$data         = array(
			'post_title'   => sanitize_text_field( (string) ( $payload['title'] ?? $source->post_title ) ),
			'post_excerpt' => sanitize_textarea_field( (string) ( $payload['excerpt'] ?? '' ) ),
			'post_content' => wp_slash( $content ),
		);
		remove_action( 'save_post', array( Module::class, 'on_save' ), 20 );
		if ( $existing && get_post( $existing ) ) {
			if ( ! current_user_can( 'edit_post', $existing ) ) {
				add_action( 'save_post', array( Module::class, 'on_save' ), 20, 2 );
				return new WP_Error( 'neco_forbidden', __( '既存の翻訳を編集する権限がありません。', 'wp-neco' ), array( 'status' => 403 ) );
			}
			$data['ID'] = $existing;
			$result     = wp_update_post( $data, true );
			$created    = false;
		} else {
			$type = get_post_type_object( $source->post_type );
			if ( ! $type || ! current_user_can( $type->cap->create_posts ) ) {
				add_action( 'save_post', array( Module::class, 'on_save' ), 20, 2 );
				return new WP_Error( 'neco_forbidden', __( '翻訳の下書きを作成する権限がありません。', 'wp-neco' ), array( 'status' => 403 ) );
			}
			$data['post_type']   = $source->post_type;
			$data['post_status'] = 'draft';
			$data['post_author'] = get_current_user_id();
			$data['post_parent'] = 0;
			$result              = wp_insert_post( $data, true );
			$created             = true;
		}
		add_action( 'save_post', array( Module::class, 'on_save' ), 20, 2 );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$post_id = (int) $result;
		if ( $created ) {
			pll_set_post_language( $post_id, $lang );
			$translations[ $source_lang ] = $source->ID;
			$translations[ $lang ]        = $post_id;
			pll_save_post_translations( $translations );
			// Keep the featured image and page template of the source.
			$thumbnail = get_post_thumbnail_id( $source->ID );
			if ( $thumbnail ) {
				set_post_thumbnail( $post_id, $thumbnail );
			}
			$template = get_page_template_slug( $source->ID );
			if ( $template ) {
				update_post_meta( $post_id, '_wp_page_template', $template );
			}
		}
		update_post_meta(
			$post_id,
			Hashes::SOURCE_META,
			array(
				'id'     => $source->ID,
				'hash'   => Hashes::source( $source ),
				'blocks' => Hashes::blocks( (string) $source->post_content ),
			)
		);
		update_post_meta( $post_id, Hashes::OWN_META, Hashes::blocks( $content ) );
		if ( $pending ) {
			update_post_meta( $post_id, LinkResolver::PENDING_META, $pending );
			update_post_meta( $post_id, LinkResolver::BASE_META, $link_base );
		} else {
			delete_post_meta( $post_id, LinkResolver::PENDING_META );
			delete_post_meta( $post_id, LinkResolver::BASE_META );
		}
		$pairs = array_filter( (array) ( $payload['segments'] ?? array() ), 'is_array' );
		Memory::store( $pairs, $source_lang, $lang, $post_id, 'machine' );
		LinkResolver::settle( $post_id );
		return array(
			'postId'  => $post_id,
			'created' => $created,
			'editUrl' => (string) get_edit_post_link( $post_id, 'raw' ),
			'pending' => count( $pending ),
		);
	}
}
