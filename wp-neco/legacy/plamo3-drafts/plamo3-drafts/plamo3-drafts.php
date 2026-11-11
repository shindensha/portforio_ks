<?php
/**
 * Plugin Name: PLaMo 3 Translation Drafts
 * Description: PLaMo 3 Translate 0.8Bで翻訳下書きを作成し、Polylangで原文と紐づけます。
 * Version: 1.0.0
 * Requires at least: 6.9
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 */

namespace Plamo3Drafts;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/content.php';

const API = 'plamo3-drafts/v1';
const MODEL = 'https://huggingface.co/pfnet/plamo-3-translate-0.8b-GGUF/resolve/dbeb0856cb0b004b484f190bb71dd65876297013/plamo-3-translate-0.8b-Q4_0.gguf';
const CODES = 'ar az be bg bn ca ceb de en es et eu fa fr gu he hi hr hu hy id it ja jv ka kk km ko lt lv ml mr ms my ne nl pa pl ru si sk sl sr sw ta te th tl ur uz vi zh-hans zh-hant';

function compatible() {
	return function_exists( 'pll_languages_list' ) && function_exists( 'pll_get_post_translations' )
		&& function_exists( 'pll_get_post_language' ) && function_exists( 'pll_is_translated_post_type' )
		&& function_exists( 'pll_insert_post' );
}

add_action( 'admin_notices', static function () {
	if ( current_user_can( 'activate_plugins' ) && ! compatible() ) {
		echo '<div class="notice notice-warning"><p>PLaMo 3 Translation Drafts を使うには Polylang 3.7 以降を有効にし、翻訳する言語を追加してください。</p></div>';
	}
} );

add_action( 'enqueue_block_editor_assets', static function () {
	$screen = get_current_screen();
	if ( ! $screen || ! in_array( $screen->post_type, array( 'post', 'page' ), true ) ) {
		return;
	}
	wp_enqueue_script(
		'plamo3-drafts',
		plugins_url( 'assets/editor.js', __FILE__ ),
		array( 'wp-api-fetch', 'wp-components', 'wp-data', 'wp-editor', 'wp-element', 'wp-plugins' ),
		'1.0.0',
		true
	);
	$config = array(
		'path'        => '/' . API . '/posts/',
		'module'      => plugins_url( 'assets/translator.mjs', __FILE__ ),
		'model'       => MODEL,
		'hasPolylang' => compatible(),
	);
	wp_add_inline_script( 'plamo3-drafts', 'window.plamo3Drafts = ' . wp_json_encode( $config, JSON_HEX_TAG ) . ';', 'before' );
} );

add_action( 'rest_api_init', static function () {
	register_rest_route( API, '/posts/(?P<id>\d+)', array(
		array( 'methods' => 'GET', 'callback' => __NAMESPACE__ . '\prepare_post', 'permission_callback' => __NAMESPACE__ . '\can_translate' ),
		array( 'methods' => 'POST', 'callback' => __NAMESPACE__ . '\create_draft', 'permission_callback' => __NAMESPACE__ . '\can_translate' ),
	) );
} );

function fail( $code, $message, $status = 400 ) {
	return new \WP_Error( 'plamo3_' . $code, $message, array( 'status' => $status ) );
}

function can_translate( $request ) {
	$post = get_post( (int) $request['id'] );
	if ( ! $post || ! in_array( $post->post_type, array( 'post', 'page' ), true ) || in_array( $post->post_status, array( 'auto-draft', 'trash' ), true ) ) {
		return fail( 'post', '元の記事を保存してから翻訳してください。', 404 );
	}
	$type = get_post_type_object( $post->post_type );
	return current_user_can( 'edit_post', $post->ID ) && current_user_can( $type->cap->create_posts );
}

function model_language( $slug, $locale ) {
	$locale = strtolower( str_replace( '_', '-', $locale ) );
	$slug   = strtolower( str_replace( '_', '-', $slug ) );
	if ( strpos( $locale, 'zh' ) === 0 || strpos( $slug, 'zh' ) === 0 ) {
		foreach ( array( $locale, $slug ) as $value ) {
			if ( preg_match( '/^zh-(hant|tw|hk|mo)(-|$)/', $value ) ) {
				return 'zh-hant';
			}
			if ( preg_match( '/^zh-(hans|cn|sg)(-|$)/', $value ) ) {
				return 'zh-hans';
			}
		}
		return null;
	}
	$supported = explode( ' ', CODES );
	foreach ( array( $locale, $slug ) as $value ) {
		$base = explode( '-', $value )[0];
		if ( 'fil' === $base ) {
			$base = 'tl';
		}
		if ( in_array( $base, $supported, true ) ) {
			return $base;
		}
	}
	return null;
}

function post_languages() {
	$slugs   = pll_languages_list( array( 'fields' => 'slug' ) );
	$locales = pll_languages_list( array( 'fields' => 'locale' ) );
	$names   = pll_languages_list( array( 'fields' => 'name' ) );
	$result  = array();
	foreach ( $slugs as $index => $slug ) {
		$code = model_language( $slug, $locales[ $index ] ?? '' );
		if ( $code ) {
			$result[ $slug ] = array( 'slug' => $slug, 'name' => $names[ $index ] ?? $slug, 'code' => $code );
		}
	}
	return $result;
}

function snapshot( $id ) {
	if ( ! compatible() ) {
		return fail( 'polylang', 'Polylang 3.7 以降を有効にしてください。', 409 );
	}
	$post      = get_post( $id );
	if ( ! pll_is_translated_post_type( $post->post_type ) ) {
		return fail( 'post_type', 'Polylangでこの投稿タイプの翻訳を有効にしてください。', 409 );
	}
	$languages = post_languages();
	$source    = pll_get_post_language( $id );
	if ( ! $source || ! isset( $languages[ $source ] ) ) {
		return fail( 'language', 'Polylangで原文の言語を設定し、記事を保存してください。PLaMo 3対応言語が必要です。', 409 );
	}
	$version = hash( 'sha256', serialize( array( $post->post_title, $post->post_content, $post->post_excerpt, $source ) ) );
	$group   = pll_get_post_translations( $id );
	$group[ $source ] = $id;
	return compact( 'post', 'languages', 'source', 'version', 'group' );
}

function draft_link( $id ) {
	return array( 'id' => (int) $id, 'edit' => get_edit_post_link( $id, 'raw' ) ?: '' );
}

function prepare_post( $request ) {
	$state = snapshot( (int) $request['id'] );
	if ( is_wp_error( $state ) ) {
		return $state;
	}
	$source = $state['languages'][ $state['source'] ];
	$targets = array();
	foreach ( $state['languages'] as $slug => $language ) {
		if ( $source['code'] === $language['code'] ) {
			continue;
		}
		$language['existing'] = isset( $state['group'][ $slug ] ) ? draft_link( $state['group'][ $slug ] ) : null;
		$targets[] = $language;
	}
	$plan = new Content( $state['post'] );
	$plan->walk();
	return rest_ensure_response( array(
		'version' => $state['version'], 'source' => $source, 'targets' => $targets,
		'segments' => $plan->segments, 'skipped' => $plan->skipped,
	) );
}

function create_draft( $request ) {
	$id = (int) $request['id'];
	$state = snapshot( $id );
	if ( is_wp_error( $state ) ) {
		return $state;
	}
	// The smallest ID is stable when newly created translations join this group.
	$key = 'plamo3_draft_lock_' . min( array_map( 'intval', $state['group'] ) );
	$lease = acquire_lock( $key );
	if ( ! $lease ) {
		return fail( 'busy', 'この翻訳グループは別の処理で編集中です。少し待ってから再試行してください。', 409 );
	}
	try {
		return save_locked( $id, $request );
	} finally {
		release_lock( $key, $lease );
	}
}

function acquire_lock( $key ) {
	global $wpdb;
	// Use the options table's unique key and a compare-and-swap lease for crash recovery.
	$lease = ( time() + 300 ) . ':' . wp_generate_uuid4();
	$inserted = $wpdb->query( $wpdb->prepare(
		"INSERT IGNORE INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s, %s, 'no')",
		$key, $lease
	) );
	if ( 1 === $inserted ) {
		return $lease;
	}
	$old = $wpdb->get_var( $wpdb->prepare( "SELECT option_value FROM {$wpdb->options} WHERE option_name = %s", $key ) );
	if ( ! is_string( $old ) || (int) $old >= time() ) {
		return false;
	}
	$updated = $wpdb->query( $wpdb->prepare(
		"UPDATE {$wpdb->options} SET option_value = %s WHERE option_name = %s AND option_value = %s",
		$lease, $key, $old
	) );
	return 1 === $updated ? $lease : false;
}

function release_lock( $key, $lease ) {
	global $wpdb;
	$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name = %s AND option_value = %s", $key, $lease ) );
}

function save_locked( $id, $request ) {
	// Re-read after taking the group lock so an earlier request cannot be missed.
	clean_post_cache( $id );
	$state = snapshot( $id );
	if ( is_wp_error( $state ) ) {
		return $state;
	}
	$target = $request->get_param( 'target' );
	if ( ! is_string( $target ) || ! isset( $state['languages'][ $target ] )
		|| $state['languages'][ $state['source'] ]['code'] === $state['languages'][ $target ]['code'] ) {
		return fail( 'target', '翻訳先の言語が無効です。' );
	}
	if ( isset( $state['group'][ $target ] ) ) {
		return rest_ensure_response( array( 'draft' => draft_link( $state['group'][ $target ] ), 'created' => false ) );
	}
	if ( $state['version'] !== $request->get_param( 'version' ) ) {
		return fail( 'changed', '翻訳中に原文が更新されました。翻訳をやり直してください。', 409 );
	}

	$plan = new Content( $state['post'] );
	$plan->walk();
	$translations = $request->get_param( 'translations' );
	if ( ! is_array( $translations ) || count( $translations ) !== count( $plan->segments ) || ! $translations ) {
		return fail( 'segments', '訳文の件数が原文と一致しません。' );
	}
	foreach ( $plan->segments as $index => $segment ) {
		if ( ! isset( $translations[ $index ] ) || ! is_string( $translations[ $index ] ) ) {
			return fail( 'text', '訳文の形式が無効です。' );
		}
		$text = trim( wp_check_invalid_utf8( $translations[ $index ] ) );
		if ( '' === $text || strlen( $text ) > max( 12000, strlen( $segment ) * 12 ) || preg_match( '/\[[\/]?[A-Za-z][^\[\]]*\]/u', $text ) && ! preg_match( '/\[[\/]?[A-Za-z][^\[\]]*\]/u', $segment ) ) {
			return fail( 'text', '空欄、長すぎる訳文、またはショートコードに見える訳文があります。原文と訳文を確認してください。' );
		}
		$translations[ $index ] = $text;
	}

	$post = $state['post'];
	$parts = ( new Content( $post, $translations ) )->walk();
	$parent = $post->post_parent ? (int) pll_get_post( $post->post_parent, $target ) : 0;
	$args = array(
		'post_type'    => $post->post_type,
		'post_status'  => 'draft',
		'post_author'  => get_current_user_id(),
		'post_title'   => $parts['title'],
		'post_content' => $parts['content'],
		'post_excerpt' => $parts['excerpt'],
		'post_parent'  => $parent,
	);
	if ( ! current_user_can( 'unfiltered_html' ) ) {
		$args['post_content'] = wp_kses_post( $args['post_content'] );
		$args['post_excerpt'] = wp_kses_post( $args['post_excerpt'] );
	}
	$args = wp_slash( $args );
	$args['translations'] = $state['group'];
	$new = pll_insert_post( $args, $target );
	if ( is_wp_error( $new ) ) {
		return $new;
	}
	if ( ! $new || (int) pll_get_post( $id, $target ) !== (int) $new ) {
		if ( $new ) {
			wp_delete_post( $new, true );
		}
		return fail( 'link', '訳文を原文に紐づけられませんでした。Polylangの設定を確認してください。', 500 );
	}
	$thumbnail = get_post_thumbnail_id( $id );
	if ( $thumbnail ) {
		set_post_thumbnail( $new, $thumbnail );
	}
	return new \WP_REST_Response( array( 'draft' => draft_link( $new ), 'created' => true ), 201 );
}
