<?php
/**
 * Block hashes for source updates (design §7.5.8).
 *
 * The source keeps one hash per top-level block (by position and, when available, necoId).
 * A translation remembers the hashes of the source it was made from. Comparing them tells which
 * blocks changed since; the editor offers only those for re-translation.
 * The translation also remembers a hash of each of its own blocks as the machine produced them:
 * a different hash later means a person edited that block (protected, origin "human").
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

defined( 'ABSPATH' ) || exit;

/**
 * Block hashing helpers.
 */
final class Hashes {

	public const SOURCE_META = '_neco_tr_source';
	public const OWN_META    = '_neco_tr_machine';

	/**
	 * Hash per top-level block.
	 *
	 * @param string $content Post content.
	 * @return string[]
	 */
	public static function blocks( string $content ): array {
		$out = array();
		foreach ( parse_blocks( $content ) as $block ) {
			if ( null === ( $block['blockName'] ?? null ) && '' === trim( (string) ( $block['innerHTML'] ?? '' ) ) ) {
				continue;
			}
			$out[] = sha1( serialize_block( $block ) );
		}
		return $out;
	}

	/**
	 * Hash of the whole source (content and title).
	 *
	 * @param \WP_Post $post Source post.
	 */
	public static function source( \WP_Post $post ): string {
		return sha1( $post->post_title . "\n" . $post->post_excerpt . "\n" . $post->post_content );
	}

	/**
	 * Indexes of source blocks changed since the translation was made.
	 *
	 * @param \WP_Post $source      Source post.
	 * @param int      $translation Translation post id.
	 * @return array{changed:int[],human:int[],stale:bool}
	 */
	public static function updates( \WP_Post $source, int $translation ): array {
		$meta    = get_post_meta( $translation, self::SOURCE_META, true );
		$then    = is_array( $meta ) ? (array) ( $meta['blocks'] ?? array() ) : array();
		$now     = self::blocks( (string) $source->post_content );
		$changed = array();
		foreach ( $now as $i => $hash ) {
			if ( ( $then[ $i ] ?? '' ) !== $hash ) {
				$changed[] = $i;
			}
		}
		$machine = get_post_meta( $translation, self::OWN_META, true );
		$machine = is_array( $machine ) ? $machine : array();
		$own     = self::blocks( (string) get_post_field( 'post_content', $translation ) );
		$human   = array();
		foreach ( $own as $i => $hash ) {
			if ( isset( $machine[ $i ] ) && $machine[ $i ] !== $hash ) {
				$human[] = $i;
			}
		}
		return array(
			'changed' => $changed,
			'human'   => $human,
			'stale'   => ( is_array( $meta ) ? ( $meta['hash'] ?? '' ) : '' ) !== self::source( $source ),
		);
	}
}
