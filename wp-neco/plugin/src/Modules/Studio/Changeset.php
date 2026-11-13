<?php
/**
 * Design studio drafts (design S2 / C2): changes to the site design that are tried in a live
 * preview, shown to others through a time-limited link, and published (now or at a set time)
 * in one step.
 *
 * A draft is a private post of type neco_changeset whose content is a JSON object
 * { setting id: value } for settings of the registry that have a "studio" place. Nothing in
 * it is applied to the site until it is published:
 *
 * - Global Styles settings are merged into the user's Global Styles post (one revision).
 * - Option settings (neco_site, neco_motion_site) are written through the settings store or
 *   merged into their option.
 *
 * While a preview request carries the draft (?neco_studio=ID for editors, plus
 * &neco_share=TOKEN for a shared link), the same values are layered over the site through
 * filters only for that request, and the theme.json caches are cleared before and after so
 * no previewed style can stay in a persistent cache.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Studio;

use WPNeco\Core\Security\Sanitizer;
use WPNeco\Core\Settings\Location;
use WPNeco\Core\Settings\Registry;
use WPNeco\Core\Settings\Store;
use WPNeco\Modules\Motion\SiteMotion;
use WPNeco\Plugin;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Design studio drafts.
 */
final class Changeset {

	public const POST_TYPE = 'neco_changeset';
	public const CRON      = 'neco_studio_publish';
	public const CAP       = 'neco_edit_site_design';

	/** Settings stored in options need this capability too (same as their own screens). */
	public const OPTION_CAP = 'neco_manage_settings';

	private const SHARE_META    = '_neco_share';
	private const SCHEDULE_META = '_neco_scheduled';
	private const MOTION_OPTION = 'neco_motion_site';

	/**
	 * Draft applied to the current request (preview), or null.
	 *
	 * @var array<string,mixed>|null
	 */
	private static ?array $preview = null;

	/**
	 * Preview options of the current request.
	 *
	 * @var array{variant:string,guest:bool}
	 */
	private static array $preview_options = array(
		'variant' => '',
		'guest'   => false,
	);

	/**
	 * Settings registry.
	 *
	 * @var Registry
	 */
	private Registry $registry;

	/**
	 * Settings store.
	 *
	 * @var Store
	 */
	private Store $store;

	/**
	 * Preview patch computed before installing theme filters.
	 *
	 * @var array<string,mixed>
	 */
	private array $preview_patch = array();

	/**
	 * Initialize the dependencies.
	 *
	 * @param Registry $registry Settings registry.
	 * @param Store    $store    Settings store.
	 */
	public function __construct( Registry $registry, Store $store ) {
		$this->registry = $registry;
		$this->store    = $store;
	}

	/**
	 * Attach hooks.
	 */
	public function hooks(): void {
		add_action( 'init', array( self::class, 'register_post_type' ) );
		add_action( self::CRON, array( $this, 'run_scheduled' ) );
		// Before most code reads the current user or the theme data.
		add_action( 'init', array( $this, 'start_preview' ), 0 );
	}

	/**
	 * Private post type for drafts (no UI; managed by the design studio).
	 */
	public static function register_post_type(): void {
		register_post_type(
			self::POST_TYPE,
			array(
				'label'           => __( 'デザインの下書き', 'wp-neco' ),
				'public'          => false,
				'show_ui'         => false,
				'show_in_rest'    => false,
				'rewrite'         => false,
				'query_var'       => false,
				'supports'        => array( 'title', 'author' ),
				'capability_type' => 'post',
				'map_meta_cap'    => true,
			)
		);
	}

	/* ------------------------------------------------------------------ fields */

	/**
	 * Settings that appear in the design studio, by id.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public function fields(): array {
		$out = array();
		foreach ( $this->registry->all() as $id => $definition ) {
			if ( ! empty( $definition['studio'] ) && ! empty( $definition['storage']['site'] ) ) {
				$out[ $id ] = $definition;
			}
		}
		return $out;
	}

	/**
	 * Whether the current user may change a field.
	 *
	 * @param array<string,mixed> $definition Setting definition.
	 */
	public static function can_edit( array $definition ): bool {
		if ( ! current_user_can( self::CAP ) ) {
			return false;
		}
		$location = Location::parse( (string) $definition['storage']['site'] );
		return null !== $location && ( 'globalStyles' === $location->kind || current_user_can( self::OPTION_CAP ) );
	}

	/**
	 * Validate one value for a field. Null when invalid.
	 *
	 * @param array<string,mixed> $definition Setting definition.
	 * @param mixed               $value      Untrusted value.
	 * @return mixed|null
	 */
	public static function sanitize( array $definition, $value ) {
		$control = (string) ( $definition['studio']['control'] ?? '' );
		$spec    = $definition['spec'] ?? array();
		switch ( $control ) {
			case 'palette-color':
				return is_string( $value ) && preg_match( '/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i', $value ) ? strtolower( $value ) : null;
			case 'color':
				return Sanitizer::color( $value );
			case 'shadow-preset':
				return Sanitizer::sanitize( 'shadow', $value );
			case 'font-size':
				// A theme size, or a length from the brand kit's size sliders.
				if ( is_string( $value ) && preg_match( '/^var:preset\|font-size\|[a-z0-9-]+$/', $value ) ) {
					return $value;
				}
				return Sanitizer::length(
					$value,
					array(
						'units' => array( 'px', 'rem', 'em' ),
						'min'   => 8,
						'max'   => 200,
					)
				);
			case 'font-family':
			case 'spacing':
			case 'radius-token':
				return is_string( $value ) && preg_match( '/^var:(preset|custom)\|[a-z0-9-]+\|[a-z0-9-]+$/', $value ) ? $value : null;
			case 'length':
				return Sanitizer::length( $value, $spec );
			case 'number':
				$number = Sanitizer::number( $value, $spec );
				return null === $number ? null : (string) $number;
			case 'ms':
				$ms = Sanitizer::number(
					is_string( $value ) && preg_match( '/^\d+(?:ms)?$/', $value ) ? (int) $value : ( is_int( $value ) ? $value : null ),
					array(
						'min'     => $spec['min'] ?? 0,
						'max'     => $spec['max'] ?? 5000,
						'integer' => true,
					)
				);
				return null === $ms ? null : $ms . 'ms';
			case 'boolean':
				return is_bool( $value ) ? $value : null;
			case 'enum':
				return Sanitizer::enum( $value, array_map( 'strval', $spec['options'] ?? array() ) );
		}
		return null;
	}

	/**
	 * Current (published) value of a field, or null when the theme decides.
	 *
	 * @param array<string,mixed> $definition Setting definition.
	 * @return mixed|null
	 */
	public function current( array $definition ) {
		$location = Location::parse( (string) $definition['storage']['site'] );
		if ( null === $location ) {
			return null;
		}
		if ( 'globalStyles' === $location->kind ) {
			$merged = class_exists( '\WP_Theme_JSON_Resolver' ) ? \WP_Theme_JSON_Resolver::get_merged_data()->get_raw_data() : array();
			if ( 'palette-color' === ( $definition['studio']['control'] ?? '' ) ) {
				foreach ( (array) Location::dig( $merged, array( 'settings', 'color', 'palette', 'theme' ) ) as $entry ) {
					if ( is_array( $entry ) && ( $entry['slug'] ?? '' ) === ( $definition['studio']['slug'] ?? '' ) ) {
						return $entry['color'] ?? null;
					}
				}
				return null;
			}
			if ( 'shadow-preset' === ( $definition['studio']['control'] ?? '' ) ) {
				foreach ( (array) Location::dig( $merged, array( 'settings', 'shadow', 'presets', 'theme' ) ) as $entry ) {
					if ( is_array( $entry ) && ( $entry['slug'] ?? '' ) === ( $definition['studio']['slug'] ?? '' ) ) {
						return $entry['shadow'] ?? null;
					}
				}
				return null;
			}
			return Location::dig( $merged, $location->path );
		}
		if ( self::MOTION_OPTION === $location->target ) {
			$settings = class_exists( SiteMotion::class ) ? SiteMotion::settings() : array();
			return $settings[ $location->path[0] ?? '' ] ?? null;
		}
		$value = $this->store->read( (string) $definition['id'], 'site' );
		return null === $value ? ( $definition['default'] ?? null ) : $value;
	}

	/**
	 * Keep the valid, editable values of a change set.
	 *
	 * @param mixed $changes Untrusted { id: value }.
	 * @return array<string,mixed>
	 */
	public function clean( $changes ): array {
		$fields = $this->fields();
		$out    = array();
		foreach ( is_array( $changes ) ? $changes : array() as $id => $value ) {
			$id = (string) $id;
			if ( ! isset( $fields[ $id ] ) || ! self::can_edit( $fields[ $id ] ) ) {
				continue;
			}
			$clean = self::sanitize( $fields[ $id ], $value );
			if ( null !== $clean ) {
				$out[ $id ] = $clean;
			}
		}
		return $out;
	}

	/* ------------------------------------------------------------------ storage */

	/**
	 * The open draft (newest draft or scheduled change set), or null.
	 */
	public function active(): ?\WP_Post {
		$posts = get_posts(
			array(
				'post_type'      => self::POST_TYPE,
				'post_status'    => array( 'draft', 'future' ),
				'posts_per_page' => 1,
				'orderby'        => 'modified',
				'order'          => 'DESC',
				'no_found_rows'  => true,
			)
		);
		return $posts ? $posts[0] : null;
	}

	/**
	 * Changes stored in a draft.
	 *
	 * @param \WP_Post $post Draft.
	 * @return array<string,mixed>
	 */
	public static function changes( \WP_Post $post ): array {
		$data = json_decode( (string) $post->post_content, true );
		return is_array( $data ) ? $data : array();
	}

	/**
	 * Save the changes as the open draft (created when there is none).
	 *
	 * @param array<string,mixed> $changes Clean changes.
	 * @return \WP_Post|WP_Error
	 */
	public function save( array $changes ) {
		$post    = $this->active();
		$content = wp_slash( (string) wp_json_encode( (object) $changes, JSON_UNESCAPED_UNICODE ) );
		if ( $post ) {
			$result = wp_update_post(
				array(
					'ID'           => $post->ID,
					'post_content' => $content,
				),
				true
			);
		} else {
			$result = wp_insert_post(
				array(
					'post_type'    => self::POST_TYPE,
					'post_status'  => 'draft',
					'post_title'   => __( 'デザインの下書き', 'wp-neco' ),
					'post_content' => $content,
				),
				true
			);
		}
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$saved = get_post( (int) $result );
		return $saved instanceof \WP_Post ? $saved : new WP_Error( 'neco_studio_save', __( '下書きを保存できませんでした。', 'wp-neco' ) );
	}

	/**
	 * Throw the open draft away.
	 */
	public function discard(): void {
		$post = $this->active();
		if ( $post ) {
			wp_clear_scheduled_hook( self::CRON, array( $post->ID ) );
			wp_clear_scheduled_hook( 'publish_future_post', array( $post->ID ) );
			wp_delete_post( $post->ID, true );
		}
	}

	/**
	 * Issue a link that shows the draft without logging in.
	 *
	 * @param \WP_Post $post Draft.
	 * @param int      $days Validity in days (1–14).
	 * @return array{token:string,expires:int}
	 */
	public static function share( \WP_Post $post, int $days ): array {
		$token   = bin2hex( random_bytes( 20 ) );
		$expires = time() + DAY_IN_SECONDS * max( 1, min( 14, $days ) );
		update_post_meta(
			$post->ID,
			self::SHARE_META,
			array(
				'hash'    => hash( 'sha256', $token ),
				'expires' => $expires,
			)
		);
		return array(
			'token'   => $token,
			'expires' => $expires,
		);
	}

	/**
	 * Stop a shared link.
	 *
	 * @param \WP_Post $post Draft.
	 */
	public static function unshare( \WP_Post $post ): void {
		delete_post_meta( $post->ID, self::SHARE_META );
	}

	/**
	 * Expiry of the shared link (0 when none).
	 *
	 * @param \WP_Post $post Draft.
	 */
	public static function share_expires( \WP_Post $post ): int {
		$meta = get_post_meta( $post->ID, self::SHARE_META, true );
		return is_array( $meta ) && ( $meta['expires'] ?? 0 ) > time() ? (int) $meta['expires'] : 0;
	}

	/**
	 * Publish at a time (the draft becomes a scheduled change set).
	 *
	 * @param \WP_Post $post Draft.
	 * @param int      $timestamp Unix time in the future.
	 */
	public static function schedule( \WP_Post $post, int $timestamp ) {
		$result = wp_update_post(
			array(
				'ID'            => $post->ID,
				'post_status'   => 'future',
				'edit_date'     => true,
				'post_date_gmt' => gmdate( 'Y-m-d H:i:s', $timestamp ),
				'post_date'     => get_date_from_gmt( gmdate( 'Y-m-d H:i:s', $timestamp ) ),
			),
			true
		);
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		// Core must not mark this post published before our settings have been applied.
		wp_clear_scheduled_hook( 'publish_future_post', array( $post->ID ) );
		wp_clear_scheduled_hook( self::CRON, array( $post->ID ) );
		$result = wp_schedule_single_event( $timestamp, self::CRON, array( $post->ID ), true );
		if ( is_wp_error( $result ) ) {
			wp_update_post(
				array(
					'ID'          => $post->ID,
					'post_status' => 'draft',
				)
			);
			return $result;
		}
		update_post_meta( $post->ID, self::SCHEDULE_META, $timestamp );
		return true;
	}

	/**
	 * Scheduled time (0 when none).
	 *
	 * @param \WP_Post $post Draft.
	 */
	public static function scheduled( \WP_Post $post ): int {
		return (int) get_post_meta( $post->ID, self::SCHEDULE_META, true );
	}

	/**
	 * Cron: publish a scheduled change set.
	 *
	 * @param int $post_id Change set.
	 */
	public function run_scheduled( $post_id ): void {
		$post = get_post( (int) $post_id );
		if ( $post instanceof \WP_Post && self::POST_TYPE === $post->post_type && 'future' === $post->post_status && self::scheduled( $post ) <= time() ) {
			$this->publish( $post, false );
		}
	}

	/**
	 * Validate the entire draft before publication or scheduling; never silently drop fields.
	 *
	 * @param \WP_Post $post Draft.
	 * @param bool     $check_caps Check the acting user's capabilities.
	 * @return array<string,mixed>|WP_Error
	 */
	public function publication_changes( \WP_Post $post, bool $check_caps = true ) {
		if ( self::POST_TYPE !== $post->post_type || ! in_array( $post->post_status, array( 'draft', 'future' ), true ) ) {
			return new WP_Error( 'neco_studio_draft', __( '有効な下書きがありません。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$fields = $this->fields();
		$out    = array();
		foreach ( self::changes( $post ) as $id => $value ) {
			$clean = isset( $fields[ $id ] ) ? self::sanitize( $fields[ $id ], $value ) : null;
			if ( null === $clean ) {
				return new WP_Error( 'neco_studio_value', __( '下書きに無効な設定があります。', 'wp-neco' ), array( 'status' => 400 ) );
			}
			if ( $check_caps && ! self::can_edit( $fields[ $id ] ) ) {
				return new WP_Error( 'neco_studio_forbidden', __( 'この下書きのすべての項目を公開する権限がありません。', 'wp-neco' ), array( 'status' => 403 ) );
			}
			$out[ $id ] = $clean;
		}
		return $out;
	}

	/* ------------------------------------------------------------------ apply */

	/**
	 * Partial theme.json (user origin) for the Global Styles changes.
	 *
	 * @param array<string,mixed> $changes Changes.
	 * @param string              $variant Preview-only style variation slug.
	 * @return array<string,mixed>
	 */
	public function theme_json_patch( array $changes, string $variant = '' ): array {
		$fields  = $this->fields();
		$patch   = array();
		$palette = array();
		$shadows = array();
		foreach ( $changes as $id => $value ) {
			if ( ! isset( $fields[ $id ] ) ) {
				continue;
			}
			$location = Location::parse( (string) $fields[ $id ]['storage']['site'] );
			if ( null === $location || 'globalStyles' !== $location->kind ) {
				continue;
			}
			if ( 'palette-color' === ( $fields[ $id ]['studio']['control'] ?? '' ) ) {
				$palette[ (string) ( $fields[ $id ]['studio']['slug'] ?? '' ) ] = $value;
				continue;
			}
			if ( 'shadow-preset' === ( $fields[ $id ]['studio']['control'] ?? '' ) ) {
				$shadows[ (string) ( $fields[ $id ]['studio']['slug'] ?? '' ) ] = $value;
				continue;
			}
			$patch = Location::put( $patch, $location->path, $value );
		}
		// Shadow presets: the theme's list with the changed entries (the list is replaced as a whole).
		if ( $shadows && class_exists( '\WP_Theme_JSON_Resolver' ) ) {
			$merged  = \WP_Theme_JSON_Resolver::get_merged_data()->get_raw_data();
			$entries = (array) Location::dig( $merged, array( 'settings', 'shadow', 'presets', 'theme' ) );
			foreach ( $entries as $index => $entry ) {
				if ( is_array( $entry ) && isset( $shadows[ $entry['slug'] ?? '' ] ) ) {
					$entries[ $index ]['shadow'] = $shadows[ $entry['slug'] ];
				}
			}
			$patch = Location::put( $patch, array( 'settings', 'shadow', 'presets', 'theme' ), array_values( $entries ) );
		}
		if ( $palette && class_exists( '\WP_Theme_JSON_Resolver' ) ) {
			$merged  = \WP_Theme_JSON_Resolver::get_merged_data()->get_raw_data();
			$entries = (array) Location::dig( $merged, array( 'settings', 'color', 'palette', 'theme' ) );
			if ( '' !== $variant ) {
				foreach ( \WP_Theme_JSON_Resolver::get_style_variations() as $variation ) {
					$slug = sanitize_title( (string) ( $variation['slug'] ?? $variation['title'] ?? '' ) );
					if ( $slug !== $variant ) {
						continue;
					}
					$base = (array) Location::dig( $variation, array( 'settings', 'color', 'palette' ) );
					$base = $base['theme'] ?? $base['custom'] ?? $base;
					foreach ( $entries as $index => $entry ) {
						foreach ( $base as $color ) {
							if ( is_array( $entry ) && is_array( $color ) && ( $entry['slug'] ?? '' ) === ( $color['slug'] ?? '' ) ) {
								$entries[ $index ] = array_replace( $entry, $color );
							}
						}
					}
					break;
				}
			}

			foreach ( $entries as $index => $entry ) {
				if ( is_array( $entry ) && isset( $palette[ $entry['slug'] ?? '' ] ) ) {
					$entries[ $index ]['color'] = $palette[ $entry['slug'] ];
				}
			}
			$patch = Location::put( $patch, array( 'settings', 'color', 'palette', 'theme' ), array_values( $entries ) );
		}
		return $patch;
	}

	/**
	 * Option changes, grouped by option name: [ option => [ path => value ] ].
	 *
	 * @param array<string,mixed> $changes Changes.
	 * @return array<string,array<string,mixed>>
	 */
	private function option_changes( array $changes ): array {
		$fields = $this->fields();
		$out    = array();
		foreach ( $changes as $id => $value ) {
			if ( ! isset( $fields[ $id ] ) ) {
				continue;
			}
			$location = Location::parse( (string) $fields[ $id ]['storage']['site'] );
			if ( null !== $location && 'option' === $location->kind ) {
				$out[ $location->target ][ $id ] = array(
					'path'  => $location->path,
					'value' => $value,
				);
			}
		}
		return $out;
	}

	/**
	 * Apply a change set to the site.
	 *
	 * @param \WP_Post $post       Change set.
	 * @param bool     $check_caps Check the current user's capabilities (off for cron).
	 * @return true|WP_Error
	 */
	public function publish( \WP_Post $post, bool $check_caps = true ) {
		$changes = $this->publication_changes( $post, $check_caps );
		if ( is_wp_error( $changes ) ) {
			return $changes;
		}

		// 1. Global Styles: one update of the user's Global Styles post (keeps a revision).
		$patch = $this->theme_json_patch( $changes );
		if ( $patch && class_exists( '\WP_Theme_JSON_Resolver' ) ) {
			$user = \WP_Theme_JSON_Resolver::get_user_data_from_wp_global_styles( wp_get_theme(), true );
			if ( empty( $user['ID'] ) ) {
				return new WP_Error( 'neco_studio_styles', __( 'サイトのスタイルを保存できませんでした。', 'wp-neco' ) );
			}
			$content = json_decode( (string) ( $user['post_content'] ?? '' ), true );
			$content = is_array( $content ) ? $content : array();
			$content = array_replace_recursive( $content, $patch );
			// Lists (the palette, shadow presets) are replaced as a whole, not merged by index.
			if ( isset( $patch['settings']['shadow']['presets']['theme'] ) ) {
				$content['settings']['shadow']['presets']['theme'] = $patch['settings']['shadow']['presets']['theme'];
			}
			if ( isset( $patch['settings']['color']['palette']['theme'] ) ) {
				$content['settings']['color']['palette']['theme'] = $patch['settings']['color']['palette']['theme'];
			}
			$content['isGlobalStylesUserThemeJSON'] = true;
			$content['version']                     = $content['version'] ?? ( class_exists( '\WP_Theme_JSON' ) ? \WP_Theme_JSON::LATEST_SCHEMA : 3 );
			$result                                 = wp_update_post(
				array(
					'ID'           => (int) $user['ID'],
					'post_content' => wp_slash( (string) wp_json_encode( $content ) ),
				),
				true
			);
			if ( is_wp_error( $result ) ) {
				return $result;
			}
		}

		// 2. Options.
		foreach ( $this->option_changes( $changes ) as $option => $items ) {
			if ( self::MOTION_OPTION === $option ) {
				$raw = get_option( $option, array() );
				$raw = is_array( $raw ) ? $raw : array();
				foreach ( $items as $item ) {
					$raw = Location::put( $raw, $item['path'], $item['value'] );
				}
				update_option( $option, $raw, true );
				continue;
			}
			foreach ( $items as $id => $item ) {
				$result = $this->store->write( (string) $id, 'site', $item['value'] );
				if ( is_wp_error( $result ) ) {
					return $result;
				}
			}
		}

		if ( function_exists( 'wp_clean_theme_json_cache' ) ) {
			wp_clean_theme_json_cache();
		}
		wp_clear_scheduled_hook( self::CRON, array( $post->ID ) );
		delete_post_meta( $post->ID, self::SHARE_META );
		delete_post_meta( $post->ID, self::SCHEDULE_META );
		wp_update_post(
			array(
				'ID'            => $post->ID,
				'post_status'   => 'publish',
				'edit_date'     => true,
				'post_date'     => current_time( 'mysql' ),
				'post_date_gmt' => current_time( 'mysql', true ),
			)
		);
		Plugin::instance()->logger()->log(
			'studio.publish',
			array(
				'changeset' => $post->ID,
				'settings'  => array_keys( $changes ),
			)
		);
		return true;
	}

	/* ------------------------------------------------------------------ preview */

	/**
	 * Recognize a preview request and layer the draft over the site for it.
	 */
	public function start_preview(): void {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- read-only preview, authorized below.
		if ( is_admin() || wp_doing_ajax() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || empty( $_GET['neco_studio'] ) ) {
			return;
		}
		$post = get_post( absint( $_GET['neco_studio'] ) );
		if ( ! $post instanceof \WP_Post || self::POST_TYPE !== $post->post_type || ! in_array( $post->post_status, array( 'draft', 'future' ), true ) ) {
			return;
		}
		$token = isset( $_GET['neco_share'] ) ? sanitize_text_field( wp_unslash( $_GET['neco_share'] ) ) : '';
		$allow = current_user_can( self::CAP );
		if ( ! $allow && '' !== $token ) {
			$meta  = get_post_meta( $post->ID, self::SHARE_META, true );
			$allow = is_array( $meta ) && ( $meta['expires'] ?? 0 ) > time() && hash_equals( (string) ( $meta['hash'] ?? '' ), hash( 'sha256', $token ) );
		}
		if ( ! $allow ) {
			return;
		}
		$instant = ! empty( $_GET['neco_instant'] );
		$variant = isset( $_GET['neco_variant'] ) ? sanitize_title( wp_unslash( $_GET['neco_variant'] ) ) : '';
		$guest   = ! empty( $_GET['neco_guest'] );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended

		$changes = self::changes( $post );
		// A posted draft may hold fields the current visitor cannot edit; only validated values are shown.
		$fields = $this->fields();
		foreach ( $changes as $id => $value ) {
			if ( ! isset( $fields[ $id ] ) || null === self::sanitize( $fields[ $id ], $value ) ) {
				unset( $changes[ $id ] );
			}
		}
		// The iframe supplies mapped CSS over postMessage; a clean baseline allows
		// removing an override without leaving previously saved draft styles behind.
		// Standalone shared previews render all values on the server.
		if ( $instant ) {
			$changes = array_filter( $changes, static fn( $id ): bool => empty( $fields[ $id ]['studio']['css'] ), ARRAY_FILTER_USE_KEY );
		}
		$this->preview_patch   = $this->theme_json_patch( $changes, $variant );
		self::$preview         = $changes;
		self::$preview_options = array(
			'variant' => $variant,
			'guest'   => $guest,
		);

		if ( $guest ) {
			wp_set_current_user( 0 );
		}
		if ( function_exists( 'wp_clean_theme_json_cache' ) ) {
			wp_clean_theme_json_cache();
			add_action( 'shutdown', 'wp_clean_theme_json_cache' );
		}
		add_filter( 'wp_theme_json_data_user', array( $this, 'preview_theme_json' ) );
		foreach ( array_keys( $this->option_changes( $changes ) ) as $option ) {
			add_filter( 'option_' . $option, array( $this, 'preview_option' ), 10, 2 );
			add_filter( 'default_option_' . $option, array( $this, 'preview_option' ), 10, 2 );
		}
		add_filter( 'show_admin_bar', '__return_false' );
		add_filter( 'wp_robots', 'wp_robots_no_robots' );
		nocache_headers();
		add_action( 'wp_enqueue_scripts', array( $this, 'preview_script' ) );
	}

	/**
	 * The draft's Global Styles, layered over the user's (and a style variation, when asked).
	 *
	 * @param \WP_Theme_JSON_Data $data User data.
	 * @return \WP_Theme_JSON_Data
	 */
	public function preview_theme_json( $data ) {
		if ( null === self::$preview || ! is_object( $data ) || ! method_exists( $data, 'get_data' ) ) {
			return $data;
		}
		$raw = $data->get_data();
		if ( '' !== self::$preview_options['variant'] ) {
			foreach ( \WP_Theme_JSON_Resolver::get_style_variations() as $variation ) {
				$slug = sanitize_title( (string) ( $variation['slug'] ?? $variation['title'] ?? '' ) );
				if ( $slug === self::$preview_options['variant'] ) {
					$raw = array_replace_recursive( $raw, array_intersect_key( $variation, array_flip( array( 'settings', 'styles' ) ) ) );
					break;
				}
			}
		}
		$patch = $this->preview_patch;
		$raw   = array_replace_recursive( $raw, $patch );
		if ( isset( $patch['settings']['shadow']['presets']['theme'] ) ) {
			$raw['settings']['shadow']['presets']['theme'] = $patch['settings']['shadow']['presets']['theme'];
		}
		if ( isset( $patch['settings']['color']['palette']['theme'] ) ) {
			$raw['settings']['color']['palette']['theme'] = $patch['settings']['color']['palette']['theme'];
		}
		$raw['version'] = $raw['version'] ?? \WP_Theme_JSON::LATEST_SCHEMA;
		return $data->update_with( $raw );
	}

	/**
	 * The draft's values of an option.
	 *
	 * @param mixed  $value  Stored value.
	 * @param string $option Option name.
	 * @return mixed
	 */
	public function preview_option( $value, $option ) {
		$items = $this->option_changes( self::$preview ?? array() )[ $option ] ?? array();
		$value = is_array( $value ) ? $value : array();
		foreach ( $items as $item ) {
			$value = Location::put( $value, $item['path'], $item['value'] );
		}
		return $value;
	}

	/**
	 * Helper script in the previewed page: instant CSS from the studio, keeping the preview
	 * while following links, the scroll position across reloads, and "click an element to
	 * find its settings".
	 */
	public function preview_script(): void {
		wp_enqueue_script(
			'neco-studio-preview',
			NECO_URL . 'modules/studio/assets/studio-preview.js',
			array(),
			NECO_VERSION,
			true
		);
		wp_add_inline_script(
			'neco-studio-preview',
			'window.necoStudioPreview = ' . wp_json_encode(
				array(
					'origin' => ( wp_parse_url( admin_url(), PHP_URL_SCHEME ) ?? 'https' ) . '://' . wp_parse_url( admin_url(), PHP_URL_HOST ) . ( wp_parse_url( admin_url(), PHP_URL_PORT ) ? ':' . wp_parse_url( admin_url(), PHP_URL_PORT ) : '' ),
					'keep'   => array( 'neco_studio', 'neco_share', 'neco_variant', 'neco_guest', 'neco_instant' ),
				)
			) . ';',
			'before'
		);
	}

	/**
	 * Whether the current request shows a draft.
	 */
	public static function is_preview(): bool {
		return null !== self::$preview;
	}
}
