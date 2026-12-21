<?php
/**
 * REST neco/v1/translate/* (design §10.1). Translation itself runs in the editor's browser; the
 * server prepares the source, checks and saves the result, and keeps jobs and memory.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

use WPNeco\Core\I18n\Languages;
use WPNeco\Core\Rest\BaseController;
use WP_Error;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Translate REST routes.
 */
final class RestController extends BaseController {

	public const GLOSSARY_OPTION = 'neco_tr_glossary';

	/**
	 * Register the REST routes.
	 */
	public function register_routes(): void {
		$id      = array(
			'type'     => 'integer',
			'required' => true,
		);
		$payload = array(
			'lang'     => array(
				'type'      => 'string',
				'required'  => true,
				'maxLength' => 20,
			),
			'title'    => array(
				'type'      => 'string',
				'maxLength' => 1000,
			),
			'excerpt'  => array(
				'type'      => 'string',
				'maxLength' => 10000,
			),
			'content'  => array(
				'type'     => 'string',
				'required' => true,
			),
			'segments' => array(
				'type'     => 'array',
				'maxItems' => 2000,
			),
		);
		$this->route( '/translate/prepare/(?P<id>\d+)', WP_REST_Server::READABLE, array( $this, 'prepare' ), array( $this, 'can_translate_post' ), array( 'id' => $id ) );
		$this->route( '/translate/drafts/(?P<id>\d+)', WP_REST_Server::CREATABLE, array( $this, 'draft' ), array( $this, 'can_translate_post' ), array( 'id' => $id ) + $payload );
		$this->route(
			'/translate/memory',
			WP_REST_Server::CREATABLE,
			array( $this, 'memory' ),
			$this->require_cap( 'neco_translate' ),
			array(
				'texts'  => array(
					'type'     => 'array',
					'required' => true,
					'maxItems' => 2000,
				),
				'source' => array(
					'type'     => 'string',
					'required' => true,
				),
				'target' => array(
					'type'     => 'string',
					'required' => true,
				),
			)
		);
		$this->route( '/translate/jobs', WP_REST_Server::READABLE, array( $this, 'jobs' ), $this->require_cap( 'neco_translate_bulk' ) );
		$this->route(
			'/translate/jobs',
			WP_REST_Server::CREATABLE,
			array( $this, 'create_job' ),
			$this->require_cap( 'neco_translate_bulk' ),
			array(
				'scope'   => array(
					'type'    => 'object',
					'default' => array(),
				),
				'targets' => array(
					'type'     => 'array',
					'required' => true,
					'items'    => array( 'type' => 'string' ),
				),
			)
		);
		$this->route( '/translate/jobs/(?P<id>\d+)', WP_REST_Server::READABLE, array( $this, 'job' ), $this->require_cap( 'neco_translate_bulk' ), array( 'id' => $id ) );
		$this->route(
			'/translate/jobs/(?P<id>\d+)/lease',
			WP_REST_Server::CREATABLE,
			array( $this, 'lease' ),
			$this->require_cap( 'neco_translate_bulk' ),
			array(
				'id'    => $id,
				'key'   => array(
					'type'    => 'string',
					'default' => '',
				),
				'lease' => array(
					'type'    => 'string',
					'default' => '',
				),
			)
		);
		$this->route( '/translate/jobs/(?P<id>\d+)/retry', WP_REST_Server::CREATABLE, array( $this, 'retry' ), $this->require_cap( 'neco_translate_bulk' ), array( 'id' => $id ) );
		$this->route(
			'/translate/items/(?P<id>\d+)/complete',
			WP_REST_Server::CREATABLE,
			array( $this, 'complete' ),
			$this->require_cap( 'neco_translate_bulk' ),
			array(
				'id'    => $id,
				'token' => array(
					'type'    => 'string',
					'default' => '',
				),
				'lease' => array(
					'type'    => 'string',
					'default' => '',
				),
			) + $payload
		);
		$this->route(
			'/translate/items/(?P<id>\d+)/renew',
			WP_REST_Server::CREATABLE,
			array( $this, 'renew' ),
			$this->require_cap( 'neco_translate_bulk' ),
			array(
				'id'    => $id,
				'token' => array(
					'type'    => 'string',
					'default' => '',
				),
				'lease' => array(
					'type'    => 'string',
					'default' => '',
				),
			)
		);
		$this->route(
			'/translate/items/(?P<id>\d+)/fail',
			WP_REST_Server::CREATABLE,
			array( $this, 'fail' ),
			$this->require_cap( 'neco_translate_bulk' ),
			array(
				'id'    => $id,
				'token' => array(
					'type'    => 'string',
					'default' => '',
				),
				'lease' => array(
					'type'    => 'string',
					'default' => '',
				),
				'error' => array(
					'type'      => 'string',
					'maxLength' => 500,
					'default'   => '',
				),
			)
		);
		$this->route( '/translate/glossary', WP_REST_Server::READABLE, array( $this, 'glossary' ), $this->require_cap( 'neco_translate' ) );
		$this->route(
			'/translate/glossary',
			WP_REST_Server::CREATABLE,
			array( $this, 'save_glossary' ),
			$this->require_cap( 'neco_translate_bulk' ),
			array(
				'terms' => array(
					'type'     => 'array',
					'required' => true,
					'maxItems' => 500,
				),
			)
		);
	}

	/**
	 * Permission: translate one post (edit it, and create posts of its type; authors only their own).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function can_translate_post( WP_REST_Request $request ) {
		$post = get_post( (int) $request['id'] );
		$type = $post ? get_post_type_object( $post->post_type ) : null;
		if ( $post && $type && current_user_can( 'neco_translate' ) && current_user_can( 'edit_post', $post->ID ) && current_user_can( $type->cap->create_posts ) ) {
			return true;
		}
		return new WP_Error( 'neco_forbidden', __( 'この記事を翻訳する権限がありません。', 'wp-neco' ), array( 'status' => rest_authorization_required_code() ) );
	}

	/**
	 * Source, languages, existing translations and their update state.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>
	 */
	public function prepare( WP_REST_Request $request ): array {
		$post         = get_post( (int) $request['id'] );
		$translations = array();
		foreach ( Languages::translations( $post->ID ) as $lang => $id ) {
			if ( $id === $post->ID || ! get_post( $id ) ) {
				continue;
			}
			$translations[ $lang ] = array(
				'id'      => $id,
				'title'   => get_the_title( $id ),
				'status'  => get_post_status( $id ),
				'editUrl' => current_user_can( 'edit_post', $id ) ? (string) get_edit_post_link( $id, 'raw' ) : '',
				'preview' => current_user_can( 'edit_post', $id ) ? (string) get_preview_post_link( $id ) : '',
				'content' => current_user_can( 'edit_post', $id ) ? (string) get_post_field( 'post_content', $id ) : '',
				'updates' => Hashes::updates( $post, $id ),
			);
		}
		$languages = array();
		if ( function_exists( 'pll_languages_list' ) ) {
			$slugs   = (array) pll_languages_list( array( 'fields' => 'slug' ) );
			$names   = (array) pll_languages_list( array( 'fields' => 'name' ) );
			$locales = (array) pll_languages_list( array( 'fields' => 'locale' ) );
			foreach ( $slugs as $i => $slug ) {
				$languages[] = array(
					'slug'   => (string) $slug,
					'name'   => (string) ( $names[ $i ] ?? $slug ),
					'locale' => (string) ( $locales[ $i ] ?? '' ),
				);
			}
		}
		return array(
			'post'         => array(
				'id'      => $post->ID,
				'title'   => $post->post_title,
				'excerpt' => $post->post_excerpt,
				'content' => $post->post_content,
				'lang'    => Languages::of_post( $post->ID ),
				'preview' => (string) get_preview_post_link( $post->ID ),
				'type'    => $post->post_type,
			),
			'languages'    => $languages,
			'translations' => (object) $translations,
			'glossary'     => self::terms(),
		);
	}

	/**
	 * Save one translation draft.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function draft( WP_REST_Request $request ) {
		return Drafts::save(
			get_post( (int) $request['id'] ),
			(string) $request['lang'],
			array(
				'title'    => (string) $request['title'],
				'excerpt'  => (string) $request['excerpt'],
				'content'  => (string) $request['content'],
				'segments' => (array) $request['segments'],
			)
		);
	}

	/**
	 * Translation memory lookup.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>
	 */
	public function memory( WP_REST_Request $request ): array {
		$texts = array_values( array_filter( (array) $request['texts'], 'is_string' ) );
		return array( 'hits' => (object) Memory::lookup( $texts, sanitize_key( (string) $request['source'] ), sanitize_key( (string) $request['target'] ) ) );
	}

	/**
	 * Recent jobs.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public function jobs(): array {
		return Jobs::recent();
	}

	/**
	 * Create a job.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function create_job( WP_REST_Request $request ) {
		return Jobs::create( (array) $request['scope'], array_map( 'sanitize_key', (array) $request['targets'] ) );
	}

	/**
	 * One job.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function job( WP_REST_Request $request ) {
		return Jobs::summary( (int) $request['id'] );
	}

	/**
	 * Lease the next item, with its source.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function lease( WP_REST_Request $request ) {
		$key  = '' !== (string) $request['lease'] ? (string) $request['lease'] : (string) $request['key'];
		$item = Jobs::lease( (int) $request['id'], $key );
		if ( is_wp_error( $item ) ) {
			return $item;
		}
		if ( null === $item ) {
			return array( 'done' => true );
		}
		$post = get_post( $item['postId'] );
		// The lease key is not sent back: some security functions on the way rewrite values
		// named like "token" in answers. The screen keeps its own key; the answer only says
		// whether that key was recorded as the item's token.
		$accepted = '' !== $key && hash_equals( (string) $item['token'], $key );
		unset( $item['token'] );
		return array(
			'done'        => false,
			'item'        => $item,
			'keyAccepted' => $accepted,
			'keyReceived' => '' !== $key,
			'source'      => $post ? array(
				'id'      => $post->ID,
				'title'   => $post->post_title,
				'excerpt' => $post->post_excerpt,
				'content' => $post->post_content,
				'lang'    => Languages::of_post( $post->ID ),
				'preview' => (string) get_preview_post_link( $post->ID ),
				'type'    => $post->post_type,
			) : null,
		);
	}

	/**
	 * Complete an item.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function complete( WP_REST_Request $request ) {
		return Jobs::complete(
			(int) $request['id'],
			self::lease_key( $request ),
			array(
				'title'    => (string) $request['title'],
				'excerpt'  => (string) $request['excerpt'],
				'content'  => (string) $request['content'],
				'segments' => (array) $request['segments'],
			)
		);
	}

	/**
	 * The lease key a request carries: "lease" (current screens) or "token" (older screens).
	 *
	 * @param WP_REST_Request $request Request.
	 */
	private static function lease_key( WP_REST_Request $request ): string {
		$key = (string) $request['lease'];
		return '' !== $key ? $key : (string) $request['token'];
	}

	/**
	 * Extend the lease of an item being translated.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function renew( WP_REST_Request $request ) {
		return Jobs::renew( (int) $request['id'], self::lease_key( $request ) );
	}

	/**
	 * Fail an item.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function fail( WP_REST_Request $request ) {
		return Jobs::fail( (int) $request['id'], self::lease_key( $request ), (string) $request['error'] );
	}

	/**
	 * Retry failed items.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function retry( WP_REST_Request $request ) {
		return Jobs::retry_failed( (int) $request['id'] );
	}

	/**
	 * Glossary terms: { source, target, lang, noTranslate }.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public static function terms(): array {
		$terms = get_option( self::GLOSSARY_OPTION, array() );
		return is_array( $terms ) ? array_values( $terms ) : array();
	}

	/**
	 * Read the glossary.
	 *
	 * @return array<int,array<string,mixed>>
	 */
	public function glossary(): array {
		return self::terms();
	}

	/**
	 * Save the glossary.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<int,array<string,mixed>>
	 */
	public function save_glossary( WP_REST_Request $request ): array {
		$out = array();
		foreach ( (array) $request['terms'] as $term ) {
			if ( ! is_array( $term ) ) {
				continue;
			}
			$source = mb_substr( sanitize_text_field( (string) ( $term['source'] ?? '' ) ), 0, 100 );
			if ( '' === $source ) {
				continue;
			}
			$out[] = array(
				'source'      => $source,
				'target'      => mb_substr( sanitize_text_field( (string) ( $term['target'] ?? '' ) ), 0, 100 ),
				'lang'        => sanitize_key( (string) ( $term['lang'] ?? '' ) ),
				'noTranslate' => ! empty( $term['noTranslate'] ),
			);
		}
		update_option( self::GLOSSARY_OPTION, $out, false );
		return $out;
	}
}
