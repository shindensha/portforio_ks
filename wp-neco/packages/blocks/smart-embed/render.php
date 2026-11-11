<?php
/**
 * WP-NECO 埋め込み — server render (F02, design §7.3.4).
 *
 * Uses only what the editor stored in the attributes. No request leaves the server here,
 * except for other oEmbed providers, which WordPress renders and caches like core embeds.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

$neco_url = isset( $attributes['url'] ) ? esc_url( (string) $attributes['url'], array( 'http', 'https' ) ) : '';
if ( '' === $neco_url ) {
	return;
}
$neco_kind     = (string) ( $attributes['kind'] ?? 'link' );
$neco_title    = (string) ( $attributes['title'] ?? '' );
$neco_provider = (string) ( $attributes['provider'] ?? '' );
$neco_caption  = (string) ( $attributes['caption'] ?? '' );
$neco_ratio    = in_array( $attributes['aspectRatio'] ?? '16/9', array( '16/9', '4/3', '1/1', '9/16', '21/9' ), true ) ? $attributes['aspectRatio'] : '16/9';
$neco_video_id = (string) ( $attributes['videoId'] ?? '' );

$neco_src = '';
if ( 'youtube' === $neco_kind && preg_match( '/^[A-Za-z0-9_-]{11}$/', $neco_video_id ) ) {
	$neco_src = 'https://www.youtube-nocookie.com/embed/' . $neco_video_id;
} elseif ( 'vimeo' === $neco_kind && preg_match( '/^[0-9]{6,12}$/', $neco_video_id ) ) {
	$neco_src = 'https://player.vimeo.com/video/' . $neco_video_id . '?dnt=1';
}

$neco_figure_open = static function ( string $extra ) use ( $neco_ratio ): string {
	return '<figure ' . get_block_wrapper_attributes(
		array(
			'class' => 'neco-embed ' . $extra,
			'style' => '--neco-embed-ratio:' . str_replace( '/', ' / ', $neco_ratio ),
		)
	) . '>';
};
$neco_caption_html = '' !== $neco_caption ? '<figcaption class="neco-embed__caption">' . wp_kses_post( $neco_caption ) . '</figcaption>' : '';

/* ---------- Video ---------- */
if ( '' !== $neco_src ) {
	$neco_label = '' !== $neco_title ? $neco_title : sprintf( /* translators: %s: provider name */ __( '%s の動画', 'wp-neco' ), $neco_provider );
	echo $neco_figure_open( 'is-video is-' . esc_attr( $neco_kind ) . ( ! empty( $attributes['facade'] ) ? ' is-facade' : '' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts.

	if ( ! empty( $attributes['facade'] ) ) {
		$neco_poster = ! empty( $attributes['posterId'] ) ? wp_get_attachment_image( (int) $attributes['posterId'], 'large', false, array( 'class' => 'neco-embed__poster', 'alt' => '', 'loading' => 'lazy' ) ) : '';
		$neco_play   = add_query_arg( 'autoplay', '1', $neco_src );
		// Without JavaScript this is a normal link to the original page.
		printf(
			'<a class="neco-embed__facade" href="%1$s" data-neco-embed-src="%2$s" data-neco-embed-title="%3$s" target="_blank" rel="noopener">%4$s<span class="neco-embed__play" aria-hidden="true"></span><span class="neco-embed__label"><span class="neco-embed__provider">%5$s</span><span class="neco-embed__title">%6$s</span><span class="neco-embed__notice">%7$s</span></span></a>',
			esc_url( $neco_url ),
			esc_url( $neco_play ),
			esc_attr( $neco_label ),
			$neco_poster, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_get_attachment_image().
			esc_html( $neco_provider ),
			esc_html( '' !== $neco_title ? $neco_title : __( '動画を再生', 'wp-neco' ) ),
			esc_html__( 'クリックすると配信元から動画を読み込みます', 'wp-neco' )
		);
	} else {
		printf(
			'<div class="neco-embed__frame"><iframe src="%1$s" title="%2$s" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>',
			esc_url( $neco_src ),
			esc_attr( $neco_label )
		);
	}
	echo $neco_caption_html . '</figure>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	return;
}

/* ---------- Other oEmbed providers (rendered and cached by WordPress) ---------- */
if ( 'oembed' === $neco_kind && isset( $GLOBALS['wp_embed'] ) ) {
	$neco_html = $GLOBALS['wp_embed']->shortcode( array(), $neco_url );
	if ( is_string( $neco_html ) && '' !== $neco_html && false === strpos( $neco_html, '<a href="' . $neco_url . '">' . $neco_url . '</a>' ) ) {
		echo $neco_figure_open( 'is-oembed' ) . '<div class="neco-embed__oembed">' . $neco_html . '</div>' . $neco_caption_html . '</figure>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- oEmbed HTML from WordPress' allowed providers.
		return;
	}
	$neco_kind = 'link';
}

/* ---------- Link card ---------- */
if ( 'card' === $neco_kind && '' !== $neco_title ) {
	$neco_image = ( ! empty( $attributes['showImage'] ) && ! empty( $attributes['image'] ) ) ? esc_url( (string) $attributes['image'], array( 'https' ) ) : '';
	echo $neco_figure_open( 'is-card' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped parts.
	printf(
		'<a class="neco-embed__card" href="%1$s" target="_blank" rel="noopener">%2$s<span class="neco-embed__body"><span class="neco-embed__title">%3$s</span>%4$s<span class="neco-embed__site">%5$s</span></span></a>',
		esc_url( $neco_url ),
		'' !== $neco_image ? '<img class="neco-embed__image" src="' . $neco_image . '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '',
		esc_html( $neco_title ),
		! empty( $attributes['description'] ) ? '<span class="neco-embed__description">' . esc_html( (string) $attributes['description'] ) . '</span>' : '',
		esc_html( (string) ( $attributes['siteName'] ?? wp_parse_url( $neco_url, PHP_URL_HOST ) ) )
	);
	echo $neco_caption_html . '</figure>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	return;
}

/* ---------- Plain link (unsupported URL or failed lookup) ---------- */
echo $neco_figure_open( 'is-link' ) . '<a class="neco-embed__link" href="' . esc_url( $neco_url ) . '" target="_blank" rel="noopener">' . esc_html( $neco_url ) . '</a>' . $neco_caption_html . '</figure>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
