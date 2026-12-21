<?php
/**
 * シーンスタジオ — scroll scenes made in their own editor and placed with the
 * "WP-NECO シーン" block (neco/scene).
 *
 * A scene is a private post of type "neco_scene" whose content is the scene as JSON:
 * stage settings, backgrounds that switch along the scroll and freely placed layers
 * (heading, text, image, button, video) with their entrance / exit along the scroll.
 * The editor is an admin screen (WP-NECO → シーンスタジオ); data goes through the REST
 * routes below and is cleaned on save and again when printed.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

use WP_Error;
use WP_Post;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * シーンスタジオ: storage, REST API, admin screen and public markup.
 */
final class SceneStudio {

	public const POST_TYPE = 'neco_scene';
	public const PAGE      = 'wp-neco-scenes';
	public const REST_NS   = 'wp-neco/v1';

	public const LAYER_TYPES = array( 'heading', 'text', 'image', 'button', 'video' );
	public const EFFECTS     = array( 'none', 'fade', 'fade-up', 'fade-down', 'slide-left', 'slide-right', 'zoom-in', 'zoom-out', 'blur', 'rotate', 'flip', 'spacing', 'wipe-up', 'wipe-right' );
	public const LOOPS       = array( 'none', 'float', 'pulse', 'sway' );
	public const BG_KINDS    = array( 'color', 'gradient', 'image', 'video' );
	public const BG_MOTIONS  = array( 'none', 'zoom', 'kenburns', 'parallax' );
	public const TRANSITIONS = array( 'none', 'fade', 'crossfade-zoom', 'zoom-in', 'zoom-out', 'blur', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'push-up', 'push-down', 'push-left', 'push-right', 'wipe-up', 'wipe-down', 'wipe-left', 'wipe-right', 'circle', 'diamond', 'curtain', 'split', 'diagonal', 'blinds', 'rotate-zoom', 'flip', 'iris-out', 'fade-black' );

	/**
	 * Allowed entrance names (the studio's table, plugin/data/scene-effects.json).
	 *
	 * @return string[]
	 */
	public static function effects(): array {
		static $list = null;
		if ( null === $list ) {
			$file = dirname( __DIR__, 3 ) . '/data/scene-effects.json';
			$data = is_readable( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
			$list = is_array( $data['effects'] ?? null ) ? array_map( 'strval', $data['effects'] ) : self::EFFECTS;
		}
		return $list;
	}

	public const SLIDE_TRANSITIONS = array( 'fade', 'slide', 'slide-up', 'cover', 'zoom-in', 'zoom-out', 'blur', 'wipe', 'circle', 'flip', 'none' );

	/** Phone text size when none is set: this share of the PC size (see model.ts). */
	public const PHONE_TEXT_SCALE = 0.6;

	/**
	 * Attach WordPress hooks.
	 */
	public static function hooks(): void {
		add_action( 'init', array( self::class, 'register_type' ) );
		add_action( 'rest_api_init', array( self::class, 'routes' ) );
		add_action( 'admin_menu', array( self::class, 'menu' ), 22 );
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue' ) );
	}

	/**
	 * The private post type that stores scenes.
	 */
	public static function register_type(): void {
		register_post_type(
			self::POST_TYPE,
			array(
				'label'           => __( 'シーン', 'wp-neco' ),
				'public'          => false,
				'show_ui'         => false,
				'show_in_rest'    => false,
				'rewrite'         => false,
				'query_var'       => false,
				'supports'        => array( 'title', 'revisions' ),
				'capability_type' => 'post',
				'map_meta_cap'    => true,
			)
		);
	}

	/**
	 * REST routes: list / create, read / update / delete.
	 */
	public static function routes(): void {
		register_rest_route(
			self::REST_NS,
			'/scenes',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( self::class, 'rest_list' ),
					'permission_callback' => static fn(): bool => current_user_can( 'edit_posts' ),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( self::class, 'rest_create' ),
					'permission_callback' => static fn(): bool => current_user_can( 'edit_posts' ),
				),
			)
		);
		register_rest_route(
			self::REST_NS,
			'/scenes/(?P<id>\d+)',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( self::class, 'rest_get' ),
					'permission_callback' => array( self::class, 'can_edit' ),
				),
				array(
					'methods'             => WP_REST_Server::EDITABLE,
					'callback'            => array( self::class, 'rest_update' ),
					'permission_callback' => array( self::class, 'can_edit' ),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => array( self::class, 'rest_delete' ),
					'permission_callback' => array( self::class, 'can_edit' ),
				),
			)
		);
	}

	/**
	 * Whether the current user may edit the scene in the request.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public static function can_edit( WP_REST_Request $request ): bool {
		$post = get_post( (int) $request['id'] );
		return $post instanceof WP_Post && self::POST_TYPE === $post->post_type && current_user_can( 'edit_post', $post->ID );
	}

	/**
	 * Scenes for the list and the block's picker.
	 */
	public static function rest_list(): array {
		$posts = get_posts(
			array(
				'post_type'      => self::POST_TYPE,
				'post_status'    => 'publish',
				'posts_per_page' => 200, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- The scene picker displays the latest 200 saved scenes.
				'orderby'        => 'modified',
				'order'          => 'DESC',
			)
		);
		return array_map(
			static fn( WP_Post $post ): array => array(
				'id'       => $post->ID,
				'title'    => '' !== $post->post_title ? $post->post_title : __( '（無題のシーン）', 'wp-neco' ),
				'kind'     => false !== strpos( (string) $post->post_content, '"kind":"slider"' ) ? 'slider' : 'scroll',
				'modified' => mysql_to_rfc3339( $post->post_modified_gmt ),
			),
			$posts
		);
	}

	/**
	 * New scene with the starting content (title from the request).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public static function rest_create( WP_REST_Request $request ) {
		$title = sanitize_text_field( (string) ( $request['title'] ?? '' ) );
		$data  = is_array( $request['data'] ?? null ) ? self::sanitize( $request['data'] ) : self::starting_scene();
		$id    = wp_insert_post(
			array(
				'post_type'    => self::POST_TYPE,
				'post_status'  => 'publish',
				'post_title'   => '' !== $title ? $title : __( '新しいシーン', 'wp-neco' ),
				'post_content' => wp_slash( (string) wp_json_encode( $data ) ),
			),
			true
		);
		if ( is_wp_error( $id ) ) {
			return $id;
		}
		return self::response( (int) $id );
	}

	/**
	 * One scene.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public static function rest_get( WP_REST_Request $request ) {
		return self::response( (int) $request['id'] );
	}

	/**
	 * Save a scene (title and / or data).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public static function rest_update( WP_REST_Request $request ) {
		$id     = (int) $request['id'];
		$change = array( 'ID' => $id );
		if ( isset( $request['title'] ) ) {
			$change['post_title'] = sanitize_text_field( (string) $request['title'] );
		}
		if ( isset( $request['data'] ) ) {
			if ( ! is_array( $request['data'] ) ) {
				return new WP_Error( 'neco_scene_data', __( 'シーンのデータが正しくありません。', 'wp-neco' ), array( 'status' => 400 ) );
			}
			$change['post_content'] = wp_slash( (string) wp_json_encode( self::sanitize( $request['data'] ) ) );
		}
		$result = wp_update_post( $change, true );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		return self::response( $id );
	}

	/**
	 * Move a scene to the trash.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public static function rest_delete( WP_REST_Request $request ): array {
		wp_trash_post( (int) $request['id'] );
		return array( 'deleted' => true );
	}

	/**
	 * REST shape of a scene.
	 *
	 * @param int $id Scene id.
	 * @return array<string,mixed>|WP_Error
	 */
	private static function response( int $id ) {
		$post = get_post( $id );
		if ( ! $post instanceof WP_Post || self::POST_TYPE !== $post->post_type ) {
			return new WP_Error( 'neco_scene_missing', __( 'シーンが見つかりません。', 'wp-neco' ), array( 'status' => 404 ) );
		}
		return array(
			'id'       => $post->ID,
			'title'    => $post->post_title,
			'modified' => mysql_to_rfc3339( $post->post_modified_gmt ),
			'data'     => self::data( $post ),
		);
	}

	/**
	 * Clean scene data of a stored scene.
	 *
	 * @param WP_Post $post Scene post.
	 * @return array<string,mixed>
	 */
	public static function data( WP_Post $post ): array {
		$raw = json_decode( (string) $post->post_content, true );
		return self::sanitize( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * Starting content of a new scene (same as model.ts newScene()).
	 *
	 * @return array<string,mixed>
	 */
	public static function starting_scene(): array {
		return self::sanitize(
			array(
				'backgrounds' => array(
					array(
						'start'    => 0,
						'kind'     => 'gradient',
						'gradient' => 'linear-gradient(160deg, #0f2027, #2c5364)',
					),
				),
				'layers'      => array(
					array(
						'id'     => 'title',
						'type'   => 'heading',
						'text'   => __( 'シーンのタイトル', 'wp-neco' ),
						'level'  => 2,
						'weight' => 700,
						'pc'     => array(
							'x'    => 10,
							'y'    => 35,
							'w'    => 60,
							'size' => 56,
						),
						'in'     => array(
							'effect' => 'fade-up',
							'at'     => 0,
							'dur'    => 15,
						),
					),
					array(
						'id'   => 'lead',
						'type' => 'text',
						'text' => __( 'スクロールに合わせて表示する文章', 'wp-neco' ),
						'pc'   => array(
							'x'    => 10,
							'y'    => 55,
							'w'    => 40,
							'size' => 20,
						),
						'in'   => array(
							'effect' => 'fade-up',
							'at'     => 20,
							'dur'    => 15,
						),
					),
				),
			)
		);
	}

	// ---------------------------------------------------------------- cleaning

	/**
	 * Number within bounds.
	 *
	 * @param mixed $value   Value.
	 * @param float $fallback Default.
	 * @param float $min     Minimum.
	 * @param float $max     Maximum.
	 */
	private static function num( $value, float $fallback, float $min, float $max ): float {
		if ( ! is_numeric( $value ) ) {
			return $fallback;
		}
		return round( max( $min, min( $max, (float) $value ) ), 2 );
	}

	/**
	 * A CSS color (hex, rgb/hsl, a theme variable or a name), else "".
	 *
	 * @param mixed $value Value.
	 */
	public static function color( $value ): string {
		$value = trim( (string) $value );
		return preg_match( '/^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\([0-9.,%\s\/deg]+\)|var\(--[a-z0-9-]+\)|[a-z]{3,20})$/i', $value ) ? $value : '';
	}

	/**
	 * A CSS gradient without urls or breaking characters, else "".
	 *
	 * @param mixed $value Value.
	 */
	public static function gradient( $value ): string {
		$value = trim( (string) $value );
		if ( strlen( $value ) > 400 || ! preg_match( '/^(repeating-)?(linear|radial|conic)-gradient\(/i', $value ) || preg_match( '/url\s*\(|[;{}<>"\\\\]|expression/i', $value ) ) {
			return '';
		}
		return $value;
	}

	/**
	 * Entrance / exit (or null).
	 *
	 * @param mixed $raw Raw value.
	 * @return array{effect:string,at:float,dur:float}|null
	 */
	private static function motion( $raw ): ?array {
		if ( ! is_array( $raw ) ) {
			return null;
		}
		return array(
			'effect' => in_array( $raw['effect'] ?? '', self::effects(), true ) ? (string) $raw['effect'] : 'fade',
			'at'     => self::num( $raw['at'] ?? 0, 0, 0, 100 ),
			'dur'    => self::num( $raw['dur'] ?? 15, 15, 0, 100 ),
		);
	}

	/**
	 * Clean scene data (everything printed later comes from here).
	 *
	 * @param array<string,mixed> $raw Untrusted data.
	 * @return array<string,mixed>
	 */
	public static function sanitize( array $raw ): array {
		$scene = array(
			'v'            => 1,
			'length'       => self::num( $raw['length'] ?? 300, 300, 100, 2000 ),
			'lengthMobile' => self::num( $raw['lengthMobile'] ?? 0, 0, 0, 2000 ),
			'stageHeight'  => preg_match( '/^\d+(\.\d+)?(px|vh|svh|dvh|lvh|rem|%)$/', (string) ( $raw['stageHeight'] ?? '' ) ) ? (string) $raw['stageHeight'] : '100svh',
			'bgTransition' => in_array( $raw['bgTransition'] ?? '', self::TRANSITIONS, true ) ? (string) $raw['bgTransition'] : 'fade',
			'bgDuration'   => self::num( $raw['bgDuration'] ?? 800, 800, 0, 3000 ),
			'backgrounds'  => array(),
			'layers'       => array(),
		);
		foreach ( array_slice( is_array( $raw['backgrounds'] ?? null ) ? $raw['backgrounds'] : array(), 0, 12 ) as $bg ) {
			if ( ! is_array( $bg ) ) {
				continue;
			}
			$clean = array(
				'start'  => self::num( $bg['start'] ?? 0, 0, 0, 100 ),
				'kind'   => in_array( $bg['kind'] ?? '', self::BG_KINDS, true ) ? (string) $bg['kind'] : 'color',
				'motion' => in_array( $bg['motion'] ?? '', self::BG_MOTIONS, true ) ? (string) $bg['motion'] : 'none',
			);
			foreach ( array( 'color', 'overlay' ) as $key ) {
				if ( '' !== self::color( $bg[ $key ] ?? '' ) ) {
					$clean[ $key ] = self::color( $bg[ $key ] );
				}
			}
			if ( '' !== self::gradient( $bg['gradient'] ?? '' ) ) {
				$clean['gradient'] = self::gradient( $bg['gradient'] );
			}
			foreach ( array( 'url', 'mobileUrl' ) as $key ) {
				$url = esc_url_raw( (string) ( $bg[ $key ] ?? '' ) );
				if ( '' !== $url ) {
					$clean[ $key ] = $url;
				}
			}
			foreach ( array( 'id', 'mobileId' ) as $key ) {
				if ( ! empty( $bg[ $key ] ) ) {
					$clean[ $key ] = absint( $bg[ $key ] );
				}
			}
			if ( preg_match( '/^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/', (string) ( $bg['focal'] ?? '' ) ) ) {
				$clean['focal'] = (string) $bg['focal'];
			}
			if ( in_array( $bg['transition'] ?? '', self::TRANSITIONS, true ) ) {
				$clean['transition'] = (string) $bg['transition'];
			}
			if ( isset( $bg['duration'] ) && is_numeric( $bg['duration'] ) ) {
				$clean['duration'] = (int) self::num( $bg['duration'], 800, 0, 3000 );
			}
			$scene['backgrounds'][] = $clean;
		}
		usort( $scene['backgrounds'], static fn( array $a, array $b ): int => $a['start'] <=> $b['start'] );

		foreach ( array_slice( is_array( $raw['layers'] ?? null ) ? $raw['layers'] : array(), 0, 60 ) as $index => $layer ) {
			if ( ! is_array( $layer ) ) {
				continue;
			}
			$type  = in_array( $layer['type'] ?? '', self::LAYER_TYPES, true ) ? (string) $layer['type'] : 'text';
			$pc    = is_array( $layer['pc'] ?? null ) ? $layer['pc'] : array();
			$clean = array(
				'id'       => preg_match( '/^[a-z0-9_-]{1,32}$/i', (string) ( $layer['id'] ?? '' ) ) ? (string) $layer['id'] : 'l' . $index,
				'type'     => $type,
				'pc'       => array(
					'x'    => self::num( $pc['x'] ?? 10, 10, -50, 150 ),
					'y'    => self::num( $pc['y'] ?? 40, 40, -50, 150 ),
					'w'    => self::num( $pc['w'] ?? 40, 40, 1, 200 ),
					'size' => self::num( $pc['size'] ?? 20, 20, 6, 400 ),
				),
				'in'       => array_key_exists( 'in', $layer ) && null === $layer['in'] ? null : ( self::motion( $layer['in'] ?? null ) ?? array(
					'effect' => 'fade-up',
					'at'     => 0,
					'dur'    => 15,
				) ),
				'out'      => self::motion( $layer['out'] ?? null ),
				'loop'     => in_array( $layer['loop'] ?? '', self::LOOPS, true ) ? (string) $layer['loop'] : 'none',
				'parallax' => self::num( $layer['parallax'] ?? 0, 0, -400, 400 ),
				'align'    => in_array( $layer['align'] ?? '', array( 'left', 'center', 'right' ), true ) ? (string) $layer['align'] : 'left',
			);
			if ( ! empty( $pc['hidden'] ) ) {
				$clean['pc']['hidden'] = true;
			}
			if ( is_array( $layer['sp'] ?? null ) ) {
				$sp = array();
				foreach ( array(
					'x'    => array( -50, 150 ),
					'y'    => array( -50, 150 ),
					'w'    => array( 1, 200 ),
					'size' => array( 6, 400 ),
				) as $key => $range ) {
					if ( isset( $layer['sp'][ $key ] ) && is_numeric( $layer['sp'][ $key ] ) ) {
						$sp[ $key ] = self::num( $layer['sp'][ $key ], 0, $range[0], $range[1] );
					}
				}
				if ( ! empty( $layer['sp']['hidden'] ) ) {
					$sp['hidden'] = true;
				}
				if ( $sp ) {
					$clean['sp'] = $sp;
				}
			}
			if ( isset( $layer['name'] ) ) {
				$clean['name'] = mb_substr( sanitize_text_field( (string) $layer['name'] ), 0, 60 );
			}
			if ( in_array( $type, array( 'heading', 'text', 'button' ), true ) ) {
				$clean['text'] = mb_substr( sanitize_textarea_field( (string) ( $layer['text'] ?? '' ) ), 0, 2000 );
			}
			if ( 'heading' === $type ) {
				$clean['level'] = (int) self::num( $layer['level'] ?? 2, 2, 1, 4 );
			}
			if ( in_array( $type, array( 'image', 'video' ), true ) ) {
				$clean['url'] = esc_url_raw( (string) ( $layer['url'] ?? '' ) );
				$clean['alt'] = mb_substr( sanitize_text_field( (string) ( $layer['alt'] ?? '' ) ), 0, 300 );
			}
			if ( 'button' === $type ) {
				$clean['href'] = esc_url_raw( (string) ( $layer['href'] ?? '' ) );
			}
			foreach ( array( 'color', 'bg' ) as $key ) {
				if ( '' !== self::color( $layer[ $key ] ?? '' ) ) {
					$clean[ $key ] = self::color( $layer[ $key ] );
				}
			}
			if ( isset( $layer['weight'] ) ) {
				$clean['weight'] = in_array( (int) $layer['weight'], array( 300, 400, 500, 700, 900 ), true ) ? (int) $layer['weight'] : 400;
			}
			if ( isset( $layer['radius'] ) ) {
				$clean['radius'] = (int) self::num( $layer['radius'], 0, 0, 999 );
			}
			if ( ! empty( $layer['vertical'] ) ) {
				$clean['vertical'] = true;
			}
			if ( ! empty( $layer['shadow'] ) ) {
				$clean['shadow'] = true;
			}
			$scene['layers'][] = $clean;
		}
		if ( 'slider' === ( $raw['kind'] ?? '' ) ) {
			$scene['kind']   = 'slider';
			$settings        = is_array( $raw['slider'] ?? null ) ? $raw['slider'] : array();
			$height          = static fn( $v ): string => preg_match( '/^\d+(\.\d+)?(px|vh|svh|dvh|lvh|rem)$/', (string) $v ) ? (string) $v : '';
			$scene['slider'] = array(
				'transition'   => in_array( $settings['transition'] ?? '', self::SLIDE_TRANSITIONS, true ) ? (string) $settings['transition'] : 'fade',
				'speed'        => (int) self::num( $settings['speed'] ?? 800, 800, 0, 3000 ),
				'interval'     => (int) self::num( $settings['interval'] ?? 6000, 6000, 1500, 30000 ),
				'autoplay'     => ! empty( $settings['autoplay'] ),
				'loop'         => ! isset( $settings['loop'] ) || ! empty( $settings['loop'] ),
				'arrows'       => ! isset( $settings['arrows'] ) || ! empty( $settings['arrows'] ),
				'dots'         => ! isset( $settings['dots'] ) || ! empty( $settings['dots'] ),
				'height'       => '' !== $height( $settings['height'] ?? '' ) ? $height( $settings['height'] ) : '70vh',
				'heightMobile' => $height( $settings['heightMobile'] ?? '' ),
			);
			$scene['slides'] = array();
			foreach ( array_slice( is_array( $raw['slides'] ?? null ) ? $raw['slides'] : array(), 0, 30 ) as $index => $slide ) {
				if ( ! is_array( $slide ) ) {
					continue;
				}
				// Each slide is cleaned as a small scene (one background, its layers).
				$part              = self::sanitize(
					array(
						'backgrounds' => is_array( $slide['bg'] ?? null ) ? array( array_merge( $slide['bg'], array( 'start' => 0 ) ) ) : array(),
						'layers'      => is_array( $slide['layers'] ?? null ) ? $slide['layers'] : array(),
					)
				);
				$scene['slides'][] = array(
					'id'     => preg_match( '/^[a-z0-9_-]{1,32}$/i', (string) ( $slide['id'] ?? '' ) ) ? (string) $slide['id'] : 's' . $index,
					'bg'     => $part['backgrounds'][0] ?? null,
					'layers' => $part['layers'],
				);
			}
			$scene['layers']      = array();
			$scene['backgrounds'] = array();
		}
		return $scene;
	}

	// ---------------------------------------------------------------- public markup

	/**
	 * Markup of a scene for the block (see packages/blocks/scene).
	 *
	 * @param array<string,mixed> $scene   Clean scene data.
	 * @param string              $wrapper Block wrapper attributes (escaped by core).
	 * @param array<string,mixed> $options simplifyMobile, showProgress.
	 */
	public static function render( array $scene, string $wrapper, array $options = array() ): string {
		if ( 'slider' === ( $scene['kind'] ?? '' ) ) {
			return self::render_slider( $scene, $wrapper, $options );
		}
		$layers = '';
		foreach ( $scene['layers'] as $layer ) {
			$layers .= self::layer_html( $layer );
		}
		$mobile = $scene['lengthMobile'] > 0 ? $scene['lengthMobile'] : $scene['length'];
		return sprintf(
			'<section %1$s data-neco-studio-scene="1" data-neco-bg-transition="%2$s" style="--neco-scene-length:%3$dvh;--neco-scene-length-mobile:%4$dvh;--neco-scene-stage:%5$s;--neco-bg-dur:%6$dms"><div class="neco-ss__stage">%7$s<div class="neco-ss__layers">%8$s</div></div>%9$s</section>',
			$wrapper,
			esc_attr( $scene['bgTransition'] ),
			(int) $scene['length'],
			(int) $mobile,
			esc_attr( $scene['stageHeight'] ),
			(int) $scene['bgDuration'],
			self::backgrounds_html( $scene['backgrounds'] ),
			$layers,
			! empty( $options['showProgress'] ) ? '<span class="neco-scene__progress" aria-hidden="true"></span>' : ''
		);
	}

	/**
	 * Markup of a slider: slides stacked as normal stages (readable without the runtime); the
	 * runtime shows one at a time with the chosen transition. Height can be overridden by
	 * the block (options height / heightMobile).
	 *
	 * @param array<string,mixed> $scene   Clean slider data.
	 * @param string              $wrapper Block wrapper attributes (escaped by core).
	 * @param array<string,mixed> $options height, heightMobile, label.
	 */
	public static function render_slider( array $scene, string $wrapper, array $options = array() ): string {
		$settings = $scene['slider'];
		$valid    = static fn( $v ): string => preg_match( '/^\d+(\.\d+)?(px|vh|svh|dvh|lvh|rem)$/', (string) $v ) ? (string) $v : '';
		$height   = '' !== $valid( $options['height'] ?? '' ) ? $valid( $options['height'] ) : $settings['height'];
		$mobile   = '' !== $valid( $options['heightMobile'] ?? '' ) ? $valid( $options['heightMobile'] ) : ( '' !== $settings['heightMobile'] ? $settings['heightMobile'] : $height );
		$count    = count( $scene['slides'] );
		$slides   = '';
		foreach ( $scene['slides'] as $i => $slide ) {
			$layers = '';
			foreach ( $slide['layers'] as $layer ) {
				$layers .= self::layer_html( $layer );
			}
			$slides .= sprintf(
				'<div class="neco-ssl__slide%1$s" role="group" aria-roledescription="%2$s" aria-label="%3$s"><div class="neco-ss__stage">%4$s<div class="neco-ss__layers">%5$s</div></div></div>',
				0 === $i ? ' is-active' : '',
				esc_attr__( 'スライド', 'wp-neco' ),
				esc_attr( sprintf( '%d / %d', $i + 1, $count ) ),
				self::backgrounds_html( $slide['bg'] ? array( $slide['bg'] ) : array() ),
				$layers
			);
		}
		$controls = '';
		if ( $count > 1 ) {
			if ( $settings['arrows'] ) {
				$controls .= sprintf(
					'<button type="button" class="neco-ssl__arrow is-prev" aria-label="%1$s" hidden>‹</button><button type="button" class="neco-ssl__arrow is-next" aria-label="%2$s" hidden>›</button>',
					esc_attr__( '前のスライド', 'wp-neco' ),
					esc_attr__( '次のスライド', 'wp-neco' )
				);
			}
			if ( $settings['dots'] ) {
				$dots = '';
				for ( $i = 0; $i < $count; $i++ ) {
					/* translators: %d: slide number */
					$dots .= sprintf( '<button type="button" class="neco-ssl__dot" aria-label="%s"></button>', esc_attr( sprintf( __( 'スライド %d を表示', 'wp-neco' ), $i + 1 ) ) );
				}
				$controls .= '<div class="neco-ssl__dots" hidden>' . $dots . '</div>';
			}
			if ( $settings['autoplay'] ) {
				$controls .= '<button type="button" class="neco-ssl__pause" aria-pressed="false" hidden>' . esc_html__( '停止', 'wp-neco' ) . '</button>';
			}
		}
		$data = array(
			'transition' => $settings['transition'],
			'speed'      => $settings['speed'],
			'interval'   => $settings['interval'],
			'autoplay'   => $settings['autoplay'],
			'loop'       => $settings['loop'],
		);
		return sprintf(
			'<section %1$s data-neco-studio-slider="%2$s" role="region" aria-roledescription="%3$s" aria-label="%4$s" style="--neco-slider-h:%5$s;--neco-slider-h-sp:%6$s;--neco-slide-speed:%7$dms"><div class="neco-ssl__viewport">%8$s</div>%9$s</section>',
			$wrapper,
			esc_attr( (string) wp_json_encode( $data ) ),
			esc_attr__( 'スライダー', 'wp-neco' ),
			esc_attr( '' !== (string) ( $options['label'] ?? '' ) ? (string) $options['label'] : __( 'スライダー', 'wp-neco' ) ),
			esc_attr( $height ),
			esc_attr( $mobile ),
			(int) $settings['speed'],
			$slides,
			$controls
		);
	}

	/**
	 * Background layers (same markup as the scroll scene, so the shared runtime switches them).
	 *
	 * @param array<int,array<string,mixed>> $list Clean backgrounds.
	 */
	public static function backgrounds_html( array $list ): string { // phpcs:ignore Universal.NamingConventions.NoReservedKeywordParameterNames.listFound -- Preserve the public PHP named argument.
		$out = '';
		foreach ( $list as $i => $bg ) {
			$style = '';
			$media = '';
			if ( 'color' === $bg['kind'] && ! empty( $bg['color'] ) ) {
				$style = $bg['color'];
			} elseif ( 'gradient' === $bg['kind'] && ! empty( $bg['gradient'] ) ) {
				$style = $bg['gradient'];
			} elseif ( ! empty( $bg['url'] ) ) {
				$mobile = ! empty( $bg['mobileUrl'] ) ? esc_url( $bg['mobileUrl'] ) : '';
				if ( 'image' === $bg['kind'] ) {
					$media = sprintf(
						'<picture>%1$s<img class="neco-scene__bg-media" src="%2$s" alt="" loading="%3$s" decoding="async" style="object-position:%4$s"></picture>',
						'' !== $mobile ? '<source media="(max-width: 781px)" srcset="' . $mobile . '">' : '',
						esc_url( $bg['url'] ),
						0 === $i ? 'eager' : 'lazy',
						esc_attr( $bg['focal'] ?? '50% 50%' )
					);
				} else {
					$media = sprintf(
						'<video class="neco-scene__bg-media" muted loop playsinline preload="metadata" data-src="%1$s"%2$s></video>',
						esc_url( $bg['url'] ),
						'' !== $mobile ? ' data-src-mobile="' . $mobile . '"' : ''
					);
				}
			}
			$own = '';
			if ( ! empty( $bg['transition'] ) ) {
				$own .= ' data-transition="' . esc_attr( $bg['transition'] ) . '"';
			}
			if ( isset( $bg['duration'] ) ) {
				$own .= ' data-duration="' . (int) $bg['duration'] . '"';
			}
			$out .= sprintf(
				'<div class="neco-scene__bg is-motion-%1$s%2$s" data-start="%3$s"%4$s%5$s>%6$s%7$s</div>',
				esc_attr( $bg['motion'] ),
				0 === $i ? ' is-active' : '',
				esc_attr( (string) $bg['start'] ),
				'' !== $style ? ' style="background:' . esc_attr( $style ) . '"' : '',
				$own,
				$media,
				! empty( $bg['overlay'] ) ? '<span class="neco-scene__bg-overlay" style="background:' . esc_attr( $bg['overlay'] ) . '"></span>' : ''
			);
		}
		return '' !== $out ? '<div class="neco-scene__bgs" aria-hidden="true">' . $out . '</div>' : '';
	}

	/**
	 * One layer.
	 *
	 * @param array<string,mixed> $layer Clean layer.
	 */
	private static function layer_html( array $layer ): string {
		$pc  = $layer['pc'];
		$sp  = $layer['sp'] ?? array();
		$css = array(
			'--x:' . $pc['x'] . '%',
			'--y:' . $pc['y'] . '%',
			'--w:' . $pc['w'] . '%',
			'--size:' . $pc['size'],
			'--sx:' . ( $sp['x'] ?? $pc['x'] ) . '%',
			'--sy:' . ( $sp['y'] ?? $pc['y'] ) . '%',
			'--sw:' . ( $sp['w'] ?? $pc['w'] ) . '%',
			'--ssize:' . ( $sp['size'] ?? round( $pc['size'] * self::PHONE_TEXT_SCALE, 1 ) ),
			'text-align:' . $layer['align'],
		);
		if ( ! empty( $layer['color'] ) ) {
			$css[] = 'color:' . $layer['color'];
		}
		if ( ! empty( $layer['weight'] ) ) {
			$css[] = 'font-weight:' . (int) $layer['weight'];
		}
		$classes = array( 'neco-ss__layer', 'is-type-' . $layer['type'], 'is-loop-' . $layer['loop'] );
		if ( ! empty( $pc['hidden'] ) ) {
			$classes[] = 'is-pc-hidden';
		}
		if ( ! empty( $sp['hidden'] ) ) {
			$classes[] = 'is-sp-hidden';
		}
		if ( ! empty( $layer['vertical'] ) ) {
			$classes[] = 'is-vertical';
		}
		if ( ! empty( $layer['shadow'] ) ) {
			$classes[] = 'has-shadow';
		}
		$radius = isset( $layer['radius'] ) ? 'border-radius:' . (int) $layer['radius'] . 'px' : '';
		$text   = nl2br( esc_html( (string) ( $layer['text'] ?? '' ) ), false );
		switch ( $layer['type'] ) {
			case 'heading':
				$level = (int) ( $layer['level'] ?? 2 );
				$body  = sprintf( '<h%1$d class="neco-ss__text">%2$s</h%1$d>', $level, $text );
				break;
			case 'button':
				$style = array_filter( array( $radius, ! empty( $layer['bg'] ) ? 'background:' . $layer['bg'] : '' ) );
				$body  = '' !== ( $layer['href'] ?? '' )
					? sprintf( '<a class="neco-ss__button" href="%1$s" style="%2$s">%3$s</a>', esc_url( $layer['href'] ), esc_attr( implode( ';', $style ) ), $text )
					: sprintf( '<span class="neco-ss__button" style="%1$s">%2$s</span>', esc_attr( implode( ';', $style ) ), $text );
				break;
			case 'image':
				$body = '' !== ( $layer['url'] ?? '' ) ? sprintf( '<img class="neco-ss__media" src="%1$s" alt="%2$s" loading="lazy" decoding="async" style="%3$s">', esc_url( $layer['url'] ), esc_attr( $layer['alt'] ?? '' ), esc_attr( $radius ) ) : '';
				break;
			case 'video':
				$body = '' !== ( $layer['url'] ?? '' ) ? sprintf( '<video class="neco-ss__media" src="%1$s" muted loop playsinline autoplay preload="metadata" style="%2$s"%3$s></video>', esc_url( $layer['url'] ), esc_attr( $radius ), '' !== ( $layer['alt'] ?? '' ) ? ' aria-label="' . esc_attr( $layer['alt'] ) . '"' : ' aria-hidden="true"' ) : '';
				break;
			default:
				$body = '<p class="neco-ss__text">' . $text . '</p>';
		}
		if ( '' === $body ) {
			return '';
		}
		$motion = array(
			'in'  => $layer['in'],
			'out' => $layer['out'],
			'px'  => $layer['parallax'],
		);
		return sprintf(
			'<div class="%1$s" style="%2$s" data-ss="%3$s"><div class="neco-ss__inner">%4$s</div></div>',
			esc_attr( implode( ' ', $classes ) ),
			esc_attr( implode( ';', $css ) ),
			esc_attr( (string) wp_json_encode( $motion ) ),
			$body
		);
	}

	// ---------------------------------------------------------------- admin screen

	/**
	 * WP-NECO → シーンスタジオ.
	 */
	public static function menu(): void {
		// Its own entry in the admin menu (no need to open WP-NECO first), and under WP-NECO.
		add_menu_page( __( 'シーンスタジオ', 'wp-neco' ), __( 'シーンスタジオ', 'wp-neco' ), 'edit_posts', self::PAGE, array( self::class, 'screen' ), 'dashicons-format-video', 26 );
		add_submenu_page( self::PAGE, __( 'シーン・スライダーの一覧', 'wp-neco' ), __( '一覧', 'wp-neco' ), 'edit_posts', self::PAGE, array( self::class, 'screen' ) );
		add_submenu_page( \WPNeco\Core\Admin\AdminPage::SLUG, __( 'シーンスタジオ', 'wp-neco' ), __( 'シーンスタジオ', 'wp-neco' ), 'edit_posts', self::PAGE, array( self::class, 'screen' ) );
	}

	/**
	 * Screen root (the studio app renders into it).
	 */
	public static function screen(): void {
		echo '<div class="wrap neco-studio-wrap"><div id="neco-scene-studio" class="neco-studio-root"><p>' . esc_html__( '読み込み中…', 'wp-neco' ) . '</p></div></div>';
	}

	/**
	 * Studio script and data on its screen.
	 *
	 * @param string $hook Admin page hook.
	 */
	public static function enqueue( string $hook ): void {
		if ( false === strpos( $hook, self::PAGE ) ) {
			return;
		}
		$asset_file = NECO_DIR . 'build/scene-studio.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_media();
		wp_enqueue_script( 'neco-scene-studio', NECO_URL . 'build/scene-studio.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		wp_enqueue_style( 'wp-components' );
		if ( is_readable( NECO_DIR . 'build/scene-studio.css' ) ) {
			wp_enqueue_style( 'neco-scene-studio', NECO_URL . 'build/scene-studio.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
		}
		$scene = isset( $_GET['scene'] ) ? absint( wp_unslash( $_GET['scene'] ) ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- only selects what to open.
		wp_add_inline_script(
			'neco-scene-studio',
			'window.necoSceneStudio = ' . wp_json_encode(
				array(
					'scene'    => $scene,
					'listUrl'  => admin_url( 'admin.php?page=' . self::PAGE ),
					'editUrl'  => admin_url( 'admin.php?page=' . self::PAGE . '&scene=' ),
					'palette'  => wp_get_global_settings( array( 'color', 'palette', 'theme' ) ),
					'adminUrl' => admin_url(),
				)
			) . ';',
			'before'
		);
		wp_set_script_translations( 'neco-scene-studio', 'wp-neco', NECO_DIR . 'languages' );
	}
}
