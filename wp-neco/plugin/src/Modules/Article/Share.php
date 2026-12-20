<?php
/**
 * SNS シェアボタン: X, Facebook, はてなブックマーク, LINE and 「URL をコピー」. Plain links (no
 * script from the services is loaded, nothing is counted). Added before / after the content of
 * single posts (「自動で入れる」) or placed with the block 「WP-NECO シェアボタン」.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

defined( 'ABSPATH' ) || exit;

/**
 * Share buttons.
 */
final class Share {

	public const BLOCK = 'neco/share-buttons';

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_filter( 'the_content', array( self::class, 'insert' ), 25 );
		add_filter( 'neco_hs_block_hero', array( self::class, 'not_over' ), 10, 2 );
	}

	/**
	 * Service labels.
	 *
	 * @return array<string,string>
	 */
	public static function labels(): array {
		return array(
			'x'        => 'X',
			'facebook' => 'Facebook',
			'hatena'   => __( 'はてブ', 'wp-neco' ),
			'line'     => 'LINE',
			'copy'     => __( 'コピー', 'wp-neco' ),
		);
	}

	/**
	 * Share link of a service.
	 *
	 * @param string $service Service.
	 * @param string $url     Page URL.
	 * @param string $title   Page title.
	 */
	public static function link( string $service, string $url, string $title ): string {
		$u = rawurlencode( $url );
		$t = rawurlencode( $title );
		switch ( $service ) {
			case 'x':
				return 'https://x.com/intent/post?text=' . $t . '&url=' . $u;
			case 'facebook':
				return 'https://www.facebook.com/sharer/sharer.php?u=' . $u;
			case 'hatena':
				return 'https://b.hatena.ne.jp/add?mode=confirm&url=' . $u . '&title=' . $t;
			case 'line':
				return 'https://social-plugins.line.me/lineit/share?url=' . $u;
		}
		return '';
	}

	/**
	 * Icon of a service (decorative).
	 *
	 * @param string $service Service.
	 */
	public static function icon( string $service ): string {
		$paths = array(
			'x'        => '<path fill="currentColor" d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.4l-5.8-7.59-6.64 7.59H.47l8.6-9.83L0 1.15h7.6l5.24 6.93Zm-1.29 19.5h2.04L6.49 3.24H4.3Z"/>',
			'facebook' => '<path fill="currentColor" d="M24 12.04C24 5.4 18.63.04 12 .04S0 5.4 0 12.04c0 6 4.39 10.97 10.13 11.87v-8.4H7.08v-3.47h3.05V9.4c0-3.01 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.95h-1.52c-1.49 0-1.96.93-1.96 1.88v2.25h3.33l-.53 3.47h-2.8v8.4C19.61 23.01 24 18.04 24 12.04Z"/>',
			'hatena'   => '<text x="12" y="17.5" text-anchor="middle" font-family="Verdana,Arial,sans-serif" font-size="15" font-weight="700" fill="currentColor">B!</text>',
			'line'     => '<path fill="currentColor" d="M12 2C6.2 2 1.5 5.8 1.5 10.5c0 4.2 3.7 7.7 8.8 8.4.3.1.8.2.9.5.1.3.1.7 0 1l-.2.9c0 .3-.2 1 .9.5 1.1-.5 6.1-3.6 8.3-6.1 1.5-1.7 2.3-3.4 2.3-5.2C22.5 5.8 17.8 2 12 2Z"/><text x="12" y="13.2" text-anchor="middle" font-family="Arial,sans-serif" font-size="5.6" font-weight="700" fill="var(--neco-share-line-text,#fff)">LINE</text>',
			'copy'     => '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/>',
		);
		return '<svg class="neco-share__icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' . ( $paths[ $service ] ?? '' ) . '</svg>';
	}

	/**
	 * Buttons markup.
	 *
	 * @param array{services?:string[],style?:string,title?:string,url?:string,pageTitle?:string,className?:string,wrapper?:string} $args Arguments.
	 */
	public static function markup( array $args ): string {
		$url   = (string) ( $args['url'] ?? '' );
		$title = wp_strip_all_tags( (string) ( $args['pageTitle'] ?? '' ) );
		if ( '' === $url ) {
			return '';
		}
		$labels   = self::labels();
		$services = array_values( array_intersect( (array) ( $args['services'] ?? Settings::SERVICES ), Settings::SERVICES ) );
		if ( ! $services ) {
			return '';
		}
		$style = in_array( $args['style'] ?? '', array( 'color', 'outline', 'icon' ), true ) ? $args['style'] : 'color';
		$items = '';
		foreach ( $services as $service ) {
			$name = $labels[ $service ];
			if ( 'copy' === $service ) {
				$items .= '<li class="neco-share__item"><button type="button" class="neco-share__button is-copy" data-neco-share-copy="' . esc_url( $url ) . '" aria-label="' . esc_attr__( 'この記事の URL をコピー', 'wp-neco' ) . '">' . self::icon( $service ) . '<span class="neco-share__label">' . esc_html( $name ) . '</span></button></li>';
				continue;
			}
			/* translators: %s: service name */
			$aria   = sprintf( __( '%s でシェア（新しいタブで開きます）', 'wp-neco' ), 'hatena' === $service ? __( 'はてなブックマーク', 'wp-neco' ) : $name );
			$items .= '<li class="neco-share__item"><a class="neco-share__button is-' . esc_attr( $service ) . '" href="' . esc_url( self::link( $service, $url, $title ) ) . '" target="_blank" rel="noopener noreferrer nofollow" aria-label="' . esc_attr( $aria ) . '">' . self::icon( $service ) . '<span class="neco-share__label">' . esc_html( $name ) . '</span></a></li>';
		}
		$heading = '' !== (string) ( $args['title'] ?? '' ) ? '<p class="neco-share__title">' . esc_html( (string) $args['title'] ) . '</p>' : '';
		$status  = in_array( 'copy', $services, true ) ? '<span class="neco-share__status" role="status" aria-live="polite" data-copied="' . esc_attr__( 'URL をコピーしました', 'wp-neco' ) . '" data-failed="' . esc_attr__( 'コピーできませんでした', 'wp-neco' ) . '"></span>' : '';
		$wrapper = (string) ( $args['wrapper'] ?? '' );
		if ( '' === $wrapper ) {
			$wrapper = 'class="' . esc_attr( trim( 'wp-block-neco-share-buttons ' . ( $args['className'] ?? '' ) ) ) . '"';
		}
		return '<div ' . $wrapper . ' data-share-style="' . esc_attr( $style ) . '">' . $heading . '<ul class="neco-share__list">' . $items . '</ul>' . $status . '</div>';
	}

	/**
	 * The buttons as a rendered block (loads its stylesheet and copy script).
	 *
	 * @param array<string,mixed> $s     Share settings.
	 * @param string              $where top | bottom.
	 */
	public static function auto_block( array $s, string $where ): string {
		if ( ! \WP_Block_Type_Registry::get_instance()->is_registered( self::BLOCK ) ) {
			return '';
		}
		return render_block(
			array(
				'blockName'    => self::BLOCK,
				'attrs'        => array(
					'services'  => $s['services'],
					'shareStyle' => $s['style'],
					'title'     => $s['title'],
					'className' => 'is-auto is-' . $where,
				),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			)
		);
	}

	/**
	 * Add the buttons before / after the content of a single post.
	 *
	 * @param string $content Content.
	 */
	public static function insert( $content ): string {
		$content = (string) $content;
		$s       = Settings::get()['share'];
		if ( ! $s['auto'] || ! $s['services'] || ! Settings::main_content( $s['postTypes'] ) ) {
			return $content;
		}
		if ( str_contains( $content, 'wp-block-neco-share-buttons' ) || Settings::page_off( (int) get_the_ID(), 'noShare' ) ) {
			return $content;
		}
		$top    = in_array( $s['position'], array( 'top', 'both' ), true ) ? self::auto_block( $s, 'top' ) : '';
		$bottom = in_array( $s['position'], array( 'bottom', 'both' ), true ) ? self::auto_block( $s, 'bottom' ) : '';
		return $top . $content . $bottom;
	}

	/**
	 * Share buttons placed above the content: the page does not start with a hero block.
	 *
	 * @param bool     $yes  Starts with a hero.
	 * @param \WP_Post $post Post shown.
	 */
	public static function not_over( $yes, $post ): bool {
		if ( ! $yes || ! $post instanceof \WP_Post ) {
			return (bool) $yes;
		}
		$s   = Settings::get()['share'];
		$top = $s['auto'] && $s['services'] && in_array( $s['position'], array( 'top', 'both' ), true ) && in_array( $post->post_type, $s['postTypes'], true )
			&& ! str_contains( (string) $post->post_content, 'wp:neco/share-buttons' ) && ! Settings::page_off( (int) $post->ID, 'noShare' );
		return ! $top;
	}
}
