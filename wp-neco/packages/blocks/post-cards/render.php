<?php
/**
 * WP-NECO 投稿カード — server render.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

$neco_orders  = array(
	'date-desc'     => array( 'date', 'DESC' ),
	'date-asc'      => array( 'date', 'ASC' ),
	'title-asc'     => array( 'title', 'ASC' ),
	'modified-desc' => array( 'modified', 'DESC' ),
	'random'        => array( 'rand', 'ASC' ),
);
$neco_order   = $neco_orders[ (string) ( $attributes['order'] ?? 'date-desc' ) ] ?? $neco_orders['date-desc'];
$neco_columns = max( 1, min( 6, (int) ( $attributes['columns'] ?? 3 ) ) );
$neco_mobile  = max( 1, min( 3, (int) ( $attributes['columnsMobile'] ?? 1 ) ) );
$neco_rows    = max( 0, min( 6, (int) ( $attributes['rows'] ?? 0 ) ) );
$neco_rows_m  = max( 0, min( 12, (int) ( $attributes['rowsMobile'] ?? 0 ) ) );
$neco_count   = max( 1, min( 24, (int) ( $attributes['count'] ?? 6 ) ) );
// Rows (optional): PC shows columns × rows cards, phones columnsMobile × rowsMobile (or the
// same number as PC). One query fetches the larger number; extra cards are hidden per device.
$neco_limit_pc     = $neco_rows ? $neco_columns * $neco_rows : $neco_count;
$neco_limit_mobile = $neco_rows_m ? $neco_mobile * $neco_rows_m : $neco_limit_pc;
if ( $neco_rows || $neco_rows_m ) {
	$neco_count = max( 1, min( 36, max( $neco_limit_pc, $neco_limit_mobile ) ) );
}
$neco_args = array(
	'post_type'           => 'post',
	'post_status'         => 'publish',
	'posts_per_page'      => $neco_count,
	'orderby'             => $neco_order[0],
	'order'               => $neco_order[1],
	'ignore_sticky_posts' => true,
	'no_found_rows'       => true,
);
// 「人気順」: the counts kept by 記事まわり → 閲覧数 (most viewed first, then newest).
if ( 'views-desc' === ( $attributes['order'] ?? '' ) && class_exists( 'WPNeco\\Modules\\Article\\Views' ) ) {
	$neco_args = array_merge( $neco_args, \WPNeco\Modules\Article\Views::popular_args() );
	unset( $neco_args['order'] );
}
if ( ! empty( $attributes['category'] ) ) {
	$neco_args['cat'] = (int) $attributes['category'];
}
if ( ! empty( $attributes['excludeCurrent'] ) && is_singular( 'post' ) ) {
	$neco_args['post__not_in'] = array( (int) get_queried_object_id() );
}
// 「関連記事」: posts sharing categories / tags with the post being shown (on other pages, and
// when nothing is related, the latest posts — or nothing when filling is off).
if ( 'related' === ( $attributes['source'] ?? 'latest' ) ) {
	$neco_current = is_singular() ? (int) get_queried_object_id() : 0;
	if ( ! $neco_current && isset( $block->context['postId'] ) ) {
		$neco_current = (int) $block->context['postId'];
	}
	$neco_related = $neco_current ? \WPNeco\Modules\Article\Related::ids( $neco_current, $neco_count, (string) ( $attributes['relatedBy'] ?? 'both' ), ! empty( $attributes['relatedFill'] ) ) : array();
	if ( $neco_current ) {
		unset( $neco_args['cat'] );
		$neco_args['post_type'] = get_post_type( $neco_current ) ? get_post_type( $neco_current ) : 'post';
		$neco_args['post__in']  = $neco_related ? $neco_related : array( 0 );
		$neco_args['orderby']   = 'post__in';
		unset( $neco_args['order'], $neco_args['post__not_in'] );
	}
}
$neco_query  = new WP_Query( $neco_args );
$neco_level  = max( 2, min( 6, (int) ( $attributes['headingLevel'] ?? 3 ) ) );
$neco_length = max( 10, min( 300, (int) ( $attributes['excerptLength'] ?? 60 ) ) );

// 見せ方: cards, a list (picture on the left) or text only.
$neco_layout = in_array( $attributes['layout'] ?? '', array( 'list', 'text' ), true ) ? (string) $attributes['layout'] : 'card';
$neco_label  = ! empty( $attributes['showCategory'] ) && 'image' === ( $attributes['categoryPlace'] ?? 'meta' ) && 'text' !== $neco_layout;
$neco_more   = trim( wp_strip_all_tags( (string) ( $attributes['moreText'] ?? '' ) ) );

$neco_wrapper = get_block_wrapper_attributes(
	array(
		'class' => 'is-neco-' . $neco_layout,
		'style' => sprintf( '--neco-post-cards-columns:%d;--neco-post-cards-columns-mobile:%d', $neco_columns, $neco_mobile ),
	)
);

if ( ! $neco_query->have_posts() ) {
	printf( '<div %1$s><p class="neco-post-cards__empty">%2$s</p></div>', $neco_wrapper, esc_html( (string) ( $attributes['emptyText'] ?? '' ) ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() is escaped.
	return;
}

echo '<div ' . $neco_wrapper . '><ul class="neco-post-cards__list">'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
while ( $neco_query->have_posts() ) {
	$neco_query->the_post();
	$neco_id     = get_the_ID();
	$neco_link   = get_permalink( $neco_id );
	$neco_title  = get_the_title( $neco_id );
	$neco_index  = (int) $neco_query->current_post;
	$neco_hidden = array();
	if ( $neco_index >= $neco_limit_pc ) {
		$neco_hidden[] = 'is-hidden-pc';
	}
	if ( $neco_index >= $neco_limit_mobile ) {
		$neco_hidden[] = 'is-hidden-mobile';
	}
	echo '<li class="' . esc_attr( trim( 'neco-post-cards__item ' . implode( ' ', $neco_hidden ) ) ) . '"><article class="neco-post-card">';
	// The image comes through get_the_post_thumbnail() so the 「記事まわり」 fallback (first image
	// of the post, NO IMAGE) is used for posts without a featured image.
	$neco_image = ! empty( $attributes['showImage'] ) && 'text' !== $neco_layout ? get_the_post_thumbnail(
		$neco_id,
		'medium_large',
		array(
			'loading' => 'lazy',
			'alt'     => '',
		)
	) : '';
	$neco_terms = ! empty( $attributes['showCategory'] ) ? get_the_category( $neco_id ) : array();
	if ( '' !== $neco_image ) {
		// The category can sit on the picture (「カテゴリーの場所 → 画像の上」).
		$neco_on_image = $neco_label && $neco_terms ? '<span class="neco-post-card__label">' . esc_html( $neco_terms[0]->name ) . '</span>' : '';
		echo '<div class="neco-post-card__media">' . $neco_image . $neco_on_image . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- core markup, escaped above.
	} else {
		$neco_on_image = '';
	}
	echo '<div class="neco-post-card__body">';
	$neco_meta = array();
	if ( ! empty( $attributes['showDate'] ) ) {
		$neco_modified = 'modified' === ( $attributes['dateType'] ?? 'date' );
		$neco_meta[]   = sprintf(
			'<time class="%1$s" datetime="%2$s">%3$s</time>',
			$neco_modified ? 'is-modified' : 'is-published',
			esc_attr( $neco_modified ? (string) get_the_modified_date( 'c', $neco_id ) : (string) get_the_date( 'c', $neco_id ) ),
			esc_html( $neco_modified ? (string) get_the_modified_date( '', $neco_id ) : (string) get_the_date( '', $neco_id ) )
		);
	}
	if ( $neco_terms && '' === $neco_on_image ) {
		$neco_meta[] = '<span class="neco-post-card__category">' . esc_html( $neco_terms[0]->name ) . '</span>';
	}
	if ( $neco_meta ) {
		echo '<p class="neco-post-card__meta">' . implode( '', $neco_meta ) . '</p>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	}
	printf(
		'<h%1$d class="neco-post-card__title"><a href="%2$s">%3$s</a></h%1$d>',
		(int) $neco_level,
		esc_url( (string) $neco_link ),
		esc_html( '' !== $neco_title ? $neco_title : __( '（無題）', 'wp-neco' ) )
	);
	if ( ! empty( $attributes['showExcerpt'] ) ) {
		$neco_excerpt = wp_strip_all_tags( get_the_excerpt( $neco_id ) );
		echo '<p class="neco-post-card__excerpt">' . esc_html( mb_strimwidth( $neco_excerpt, 0, $neco_length * 2, '…' ) ) . '</p>';
	}
	if ( '' !== $neco_more ) {
		// Not a second link: the whole card is the link (the title's).
		echo '<span class="neco-post-card__more" aria-hidden="true">' . esc_html( $neco_more ) . '</span>';
	}
	echo '</div></article></li>';
}
echo '</ul></div>';
wp_reset_postdata();
