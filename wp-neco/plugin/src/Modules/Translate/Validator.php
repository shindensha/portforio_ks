<?php
/**
 * Structure check of a translation (design §7.5.6 step 3).
 *
 * A translation may change text only: the block names, the block tree and every attribute that
 * is not translatable must be the same as in the source. Users without unfiltered_html also get
 * the content through wp_kses_post (WordPress does that on save; checked here so the job item can
 * report it as a structure error instead of silently losing markup).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

use WPNeco\Core\Security\ContentStructure;

defined( 'ABSPATH' ) || exit;

/**
 * Compares a translated post content with its source.
 */
final class Validator {

	/** Attributes core blocks keep their text in (sourced from HTML or plain). */
	private const CORE_TEXT = array( 'content', 'text', 'caption', 'alt', 'citation', 'value', 'title', 'label', 'placeholder', 'body', 'head', 'foot', 'values', 'fileName', 'downloadButtonText', 'mediaAlt', 'buttonText' );

	/**
	 * Why the translation is not acceptable, or null.
	 *
	 * @param string $source     Source post content.
	 * @param string $translated Translated post content.
	 */
	public static function problem( string $source, string $translated ): ?string {
		$a       = self::significant( parse_blocks( $source ) );
		$b       = self::significant( parse_blocks( $translated ) );
		$problem = self::compare( $a, $b, '' );
		if ( null !== $problem ) {
			return $problem;
		}
		if ( ! current_user_can( 'unfiltered_html' ) && wp_kses_post( $translated ) !== $translated ) {
			// Only a difference in markup that kses removes matters: compare the block structure after kses.
			$filtered = self::significant( parse_blocks( wp_kses_post( $translated ) ) );
			if ( null !== self::compare( $a, $filtered, '' ) ) {
				return __( '訳文に許可されていない HTML が含まれています。', 'wp-neco' );
			}
		}
		return null;
	}

	/**
	 * Blocks without whitespace-only freeform pieces.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @return array<int,array<string,mixed>>
	 */
	private static function significant( array $blocks ): array {
		return array_values( array_filter( $blocks, static fn( $b ) => null !== ( $b['blockName'] ?? null ) || '' !== trim( (string) ( $b['innerHTML'] ?? '' ) ) ) );
	}

	/**
	 * Compare two block lists.
	 *
	 * @param array<int,array<string,mixed>> $a    Source.
	 * @param array<int,array<string,mixed>> $b    Translation.
	 * @param string                         $path Position.
	 */
	private static function compare( array $a, array $b, string $path ): ?string {
		if ( count( $a ) !== count( $b ) ) {
			/* translators: %s: block position */
			return sprintf( __( 'ブロックの数が原文と違います（%s）。', 'wp-neco' ), '' === $path ? '最上位' : $path );
		}
		foreach ( $a as $i => $block ) {
			$where = '' === $path ? (string) ( $i + 1 ) : $path . '-' . ( $i + 1 );
			$name  = (string) ( $block['blockName'] ?? '' );
			if ( (string) ( $b[ $i ]['blockName'] ?? '' ) !== $name ) {
				/* translators: %s: block position */
				return sprintf( __( 'ブロックの種類が原文と違います（%s 番目）。', 'wp-neco' ), $where );
			}
			$paths = array_keys( Translatable::all()[ $name ]['attributes'] ?? array() );
			if ( 0 === strpos( $name, 'core/' ) ) {
				$paths = array_merge( $paths, array_diff( self::CORE_TEXT, array( 'body', 'head', 'foot', 'values' ) ) );
				if ( 'core/table' === $name ) {
					$paths = array_merge( $paths, array( 'head[*].cells[*].content', 'body[*].cells[*].content', 'foot[*].cells[*].content' ) );
				}
			}
			$left  = self::canonical( self::without_defaults( $name, ContentStructure::attributes( (array) ( $block['attrs'] ?? array() ), $paths ) ) );
			$right = self::canonical( self::without_defaults( $name, ContentStructure::attributes( (array) ( $b[ $i ]['attrs'] ?? array() ), $paths ) ) );
			if ( $left !== $right ) {
				/* translators: %s: block position */
				return sprintf( __( '翻訳対象でない設定が原文と違います（%s 番目のブロック）。', 'wp-neco' ), $where );
			}
			if ( ContentStructure::html( (string) ( $block['innerHTML'] ?? '' ) ) !== ContentStructure::html( (string) ( $b[ $i ]['innerHTML'] ?? '' ) ) ) {
				return __( '翻訳対象でない HTML 構造や属性が原文と違います。', 'wp-neco' );
			}
			$inner = self::compare( self::significant( (array) ( $block['innerBlocks'] ?? array() ) ), self::significant( (array) ( $b[ $i ]['innerBlocks'] ?? array() ) ), $where );
			if ( null !== $inner ) {
				return $inner;
			}
		}
		return null;
	}

	/**
	 * Attributes without those equal to the block type's default: written or left out, they
	 * mean the same (the editor leaves defaults out when it saves).
	 *
	 * @param string              $name  Block name.
	 * @param array<string,mixed> $attrs Attributes.
	 * @return array<string,mixed>
	 */
	public static function without_defaults( string $name, array $attrs ): array {
		if ( ! class_exists( '\WP_Block_Type_Registry' ) ) {
			return $attrs;
		}
		$type = \WP_Block_Type_Registry::get_instance()->get_registered( $name );
		if ( ! $type || ! is_array( $type->attributes ) ) {
			return $attrs;
		}
		foreach ( $type->attributes as $key => $definition ) {
			if ( array_key_exists( $key, $attrs ) && is_array( $definition ) && array_key_exists( 'default', $definition ) && self::canonical( $attrs[ $key ] ) === self::canonical( $definition['default'] ) ) {
				unset( $attrs[ $key ] );
			}
		}
		return $attrs;
	}

	/**
	 * Keys sorted recursively.
	 *
	 * @param mixed $value Value.
	 * @return mixed
	 */
	private static function canonical( $value ) {
		if ( ! is_array( $value ) ) {
			return $value;
		}
		ksort( $value );
		return array_map( array( self::class, 'canonical' ), $value );
	}
}
