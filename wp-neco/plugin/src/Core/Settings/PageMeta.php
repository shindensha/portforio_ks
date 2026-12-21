<?php
/**
 * Registers the _neco_page post meta for the block editor (design §6.2, §15.2).
 *
 * Page-level settings from several modules live in one object. Keys this class does not
 * know are kept as they are, so a module that is switched off does not lose its data when
 * the page is saved from the editor.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Settings;

use WPNeco\Core\Security\Sanitizer;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the _neco_page post meta for the block editor (design §6.2, §15.2).
 */
final class PageMeta {

	public const KEY = Store::PAGE_META;

	public const DISPLAY = array(
		'header'            => array( 'inherit', 'show', 'hide' ),
		'logo'              => array( 'inherit', 'show', 'hide' ),
		'nav'               => array( 'inherit', 'show', 'hide' ),
		'footer'            => array( 'inherit', 'show', 'hide' ),
		'title'             => array( 'inherit', 'show', 'hide' ),
		'transparentHeader' => array( 'inherit', 'on', 'off' ),
	);

	/** "ページ内の画像の効果" (Motion module): choices per kind, '' = none. */
	public const IMAGES = array(
		'hover'  => array( '', 'zoom', 'lift', 'tilt', 'glow', 'shine-sweep', 'lens' ),
		'click'  => array( '', 'lightbox' ),
		'reveal' => array( '', 'fade', 'fade-up', 'zoom-in', 'blur-up', 'clip-up', 'mask-up' ),
	);

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_action( 'init', array( $this, 'register' ), 20 );
	}

	/**
	 * Register the page settings metadata with WordPress.
	 */
	public function register(): void {
		$display_properties = array();
		foreach ( self::DISPLAY as $key => $options ) {
			$display_properties[ $key ] = array(
				'type' => 'string',
				'enum' => $options,
			);
		}
		$images = array();
		foreach ( self::IMAGES as $key => $options ) {
			$images[ $key ] = array(
				'type' => 'string',
				'enum' => $options,
			);
		}
		$length = array(
			'type'      => 'string',
			'maxLength' => 200,
		);

		register_post_meta(
			'',
			self::KEY,
			array(
				'type'              => 'object',
				'single'            => true,
				'default'           => array(),
				'sanitize_callback' => array( self::class, 'sanitize' ),
				'auth_callback'     => static function ( $allowed, $meta_key, $post_id ) {
					return current_user_can( 'edit_post', (int) $post_id );
				},
				'show_in_rest'      => array(
					'schema' => array(
						'type'                 => 'object',
						'additionalProperties' => true,
						'properties'           => array(
							'schema'  => array( 'type' => 'integer' ),
							'display' => array(
								'type'                 => 'object',
								'additionalProperties' => false,
								'properties'           => $display_properties,
							),
							'images'  => array(
								'type'                 => 'object',
								'additionalProperties' => false,
								'properties'           => $images,
							),
							'seo'     => array(
								'type'                 => 'object',
								'additionalProperties' => false,
								'properties'           => array(
									'title'       => array(
										'type'      => 'string',
										'maxLength' => 200,
									),
									'description' => array(
										'type'      => 'string',
										'maxLength' => 400,
									),
									'noindex'     => array( 'type' => 'boolean' ),
									'ogImage'     => array( 'type' => 'integer' ),
								),
							),
							'toc'     => array(
								'type'                 => 'object',
								'additionalProperties' => false,
								'properties'           => array(
									'off' => array( 'type' => 'boolean' ),
								),
							),
							'article' => array(
								'type'                 => 'object',
								'additionalProperties' => false,
								'properties'           => array(
									'noRelated' => array( 'type' => 'boolean' ),
									'noShare'   => array( 'type' => 'boolean' ),
									'pr'        => array( 'type' => 'boolean' ),
									'noPr'      => array( 'type' => 'boolean' ),
									'noAuthor'  => array( 'type' => 'boolean' ),
								),
							),
							'header'  => array(
								'type'                 => 'object',
								'additionalProperties' => false,
								'properties'           => array(
									'height' => array(
										'type'       => array( 'string', 'object' ),
										'maxLength'  => 200,
										'additionalProperties' => false,
										'properties' => array(
											'base'   => $length,
											'tablet' => $length,
											'mobile' => $length,
										),
									),
								),
							),
						),
					),
				),
			)
		);
	}

	/**
	 * Validate the page settings metadata before storage.
	 *
	 * @param mixed $value Value to process.
	 * @return array<string,mixed>
	 */
	public static function sanitize( $value ): array {
		if ( ! is_array( $value ) ) {
			return array();
		}
		$out = $value;

		if ( isset( $value['display'] ) ) {
			$display = array();
			if ( is_array( $value['display'] ) ) {
				foreach ( self::DISPLAY as $key => $options ) {
					$clean = Sanitizer::enum( $value['display'][ $key ] ?? '', $options );
					// "inherit" is the absence of an override.
					if ( null !== $clean && 'inherit' !== $clean ) {
						$display[ $key ] = $clean;
					}
				}
			}
			if ( $display ) {
				$out['display'] = $display;
			} else {
				unset( $out['display'] );
			}
		}

		if ( isset( $value['header'] ) ) {
			$height = isset( $value['header']['height'] )
				? Sanitizer::sanitize_responsive(
					'length',
					$value['header']['height'],
					array(
						'units' => array( 'px', 'rem', 'vh' ),
						'min'   => 32,
						'max'   => 240,
					)
				)
				: null;
			if ( null !== $height ) {
				$out['header'] = array( 'height' => $height );
			} else {
				unset( $out['header'] );
			}
		}

		if ( isset( $value['images'] ) ) {
			$images = array();
			if ( is_array( $value['images'] ) ) {
				foreach ( self::IMAGES as $key => $options ) {
					$clean = Sanitizer::enum( $value['images'][ $key ] ?? '', $options );
					if ( null !== $clean && '' !== $clean ) {
						$images[ $key ] = $clean;
					}
				}
			}
			if ( $images ) {
				$out['images'] = $images;
			} else {
				unset( $out['images'] );
			}
		}

		if ( isset( $value['seo'] ) ) {
			$seo = self::sanitize_seo( $value['seo'] );
			if ( $seo ) {
				$out['seo'] = $seo;
			} else {
				unset( $out['seo'] );
			}
		}

		if ( isset( $value['toc'] ) ) {
			if ( is_array( $value['toc'] ) && ! empty( $value['toc']['off'] ) ) {
				$out['toc'] = array( 'off' => true );
			} else {
				unset( $out['toc'] );
			}
		}

		if ( isset( $value['article'] ) ) {
			$article = array();
			foreach ( array( 'noRelated', 'noShare', 'pr', 'noPr', 'noAuthor' ) as $key ) {
				if ( is_array( $value['article'] ) && ! empty( $value['article'][ $key ] ) ) {
					$article[ $key ] = true;
				}
			}
			if ( $article ) {
				$out['article'] = $article;
			} else {
				unset( $out['article'] );
			}
		}

		unset( $out['schema'] );
		if ( $out ) {
			$out['schema'] = Store::SCHEMA;
		}
		return $out;
	}

	/**
	 * 「SEO」 page settings: search title / description, noindex, and SNS image.
	 * Empty values are dropped so an untouched page stores nothing.
	 *
	 * @param mixed $value Raw value.
	 * @return array<string,mixed>
	 */
	public static function sanitize_seo( $value ): array {
		if ( ! is_array( $value ) ) {
			return array();
		}
		$out   = array();
		$title = trim( sanitize_text_field( (string) ( $value['title'] ?? '' ) ) );
		if ( '' !== $title ) {
			$out['title'] = mb_substr( $title, 0, 200 );
		}
		$description = trim( (string) preg_replace( '/\s+/u', ' ', sanitize_textarea_field( (string) ( $value['description'] ?? '' ) ) ) );
		if ( '' !== $description ) {
			$out['description'] = mb_substr( $description, 0, 400 );
		}
		if ( ! empty( $value['noindex'] ) ) {
			$out['noindex'] = true;
		}
		$image = absint( $value['ogImage'] ?? 0 );
		if ( $image ) {
			$out['ogImage'] = $image;
		}
		return $out;
	}
}
