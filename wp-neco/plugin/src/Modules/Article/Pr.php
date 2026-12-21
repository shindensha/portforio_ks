<?php
/**
 * PR表記: a short notice at the top of the post that it contains advertising (Japan's rules on
 * stealth marketing, in force since October 2023). Shown on every post of the chosen types,
 * or only on the posts where it is switched on in the editor, and hidden per post.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

defined( 'ABSPATH' ) || exit;

/**
 * PR notice.
 */
final class Pr {

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		if ( 'off' === Settings::get()['pr']['mode'] ) {
			return;
		}
		// After the share buttons placed above the content (25), so the notice comes first.
		add_filter( 'the_content', array( self::class, 'insert' ), 27 );
		add_action( 'wp_enqueue_scripts', array( self::class, 'style' ) );
		add_filter( 'neco_hs_block_hero', array( self::class, 'not_over' ), 10, 2 );
	}

	/**
	 * With the notice above the content the page does not start with a hero block, so the
	 * header is not laid over it.
	 *
	 * @param bool     $yes  Starts with a hero.
	 * @param \WP_Post $post Post shown.
	 */
	public static function not_over( $yes, $post ): bool {
		return (bool) $yes && ! ( $post instanceof \WP_Post && self::shows( (int) $post->ID ) );
	}

	/**
	 * Whether the notice is shown on a post.
	 *
	 * @param int $post_id Post.
	 */
	public static function shows( int $post_id ): bool {
		$s = Settings::get()['pr'];
		if ( 'off' === $s['mode'] || ! in_array( get_post_type( $post_id ), $s['postTypes'], true ) ) {
			return false;
		}
		if ( 'chosen' === $s['mode'] ) {
			return Settings::page_off( $post_id, 'pr' );
		}
		return ! Settings::page_off( $post_id, 'noPr' );
	}

	/**
	 * The notice.
	 */
	public static function markup(): string {
		$s     = Settings::get()['pr'];
		$label = '' !== $s['label'] ? '<span class="neco-pr__label">' . esc_html( $s['label'] ) . '</span>' : '';
		$html  = '<p class="neco-pr is-style-' . esc_attr( $s['style'] ) . '">' . $label . '<span class="neco-pr__text">' . esc_html( $s['text'] ) . '</span></p>';
		/**
		 * Filters the PR notice.
		 *
		 * @param string $html     Markup.
		 * @param array  $settings PR settings.
		 */
		return (string) apply_filters( 'neco_pr_html', $html, $s );
	}

	/**
	 * Put the notice above the content of the post being shown.
	 *
	 * @param string $content Content.
	 */
	public static function insert( $content ) {
		if ( ! is_string( $content ) || ! Settings::main_content( Settings::get()['pr']['postTypes'] ) || ! self::shows( (int) get_the_ID() ) || false !== strpos( $content, 'class="neco-pr ' ) ) {
			return $content;
		}
		return self::markup() . $content;
	}

	/**
	 * The notice's look (a few lines, only on pages that show it).
	 */
	public static function style(): void {
		$types = Settings::get()['pr']['postTypes'];
		if ( ! $types || ! is_singular( $types ) || ! self::shows( (int) get_queried_object_id() ) ) {
			return;
		}
		wp_register_style( 'neco-pr', false, array(), NECO_VERSION );
		wp_enqueue_style( 'neco-pr' );
		wp_add_inline_style( 'neco-pr', self::css() );
	}

	/**
	 * CSS.
	 */
	public static function css(): string {
		return '.neco-pr{display:flex;align-items:center;gap:.6em;margin:0 0 1.5em;font-size:.875rem;line-height:1.6}'
			. '.neco-pr__label{flex:none;padding:.1em .6em;border-radius:3px;background:var(--wp--preset--color--contrast,#1e1e1e);color:var(--wp--preset--color--base,#fff);font-size:.75rem;font-weight:700;letter-spacing:.05em}'
			. '.neco-pr.is-style-box{padding:.75em 1em;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:6px;background:color-mix(in srgb,currentColor 4%,transparent)}'
			. '.neco-pr.is-style-line{padding:0 0 .75em;border-bottom:1px solid color-mix(in srgb,currentColor 20%,transparent)}'
			. '.neco-pr.is-style-small{font-size:.75rem;opacity:.85}'
			. '.neco-pr.is-style-small .neco-pr__label{font-size:.6875rem}';
	}
}
