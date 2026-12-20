<?php
/**
 * WP-NECO パンくず — server render.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

$neco_items = array(); // Each item contains a label and an optional URL.

if ( ! empty( $attributes['showHome'] ) ) {
	$neco_items[] = array( (string) ( $attributes['homeLabel'] ?? 'ホーム' ), home_url( '/' ) );
}

$neco_term_chain = static function ( WP_Term $term ) use ( &$neco_items ): void {
	foreach ( array_reverse( get_ancestors( $term->term_id, $term->taxonomy, 'taxonomy' ) ) as $neco_ancestor_id ) {
		$ancestor = get_term( $neco_ancestor_id, $term->taxonomy );
		if ( $ancestor instanceof WP_Term ) {
			$neco_items[] = array( $ancestor->name, (string) get_term_link( $ancestor ) );
		}
	}
};

$neco_is_editor_preview = defined( 'REST_REQUEST' ) && REST_REQUEST;

if ( $neco_is_editor_preview ) {
	$neco_items[] = array( __( '親ページ', 'wp-neco' ), '#' );
	$neco_items[] = array( __( 'このページ', 'wp-neco' ), '' );
} elseif ( is_front_page() ) {
	// Only the home link.
	$neco_items = array_slice( $neco_items, 0, 1 );
	if ( $neco_items ) {
		$neco_items[0][1] = '';
	}
} elseif ( is_home() ) {
	$neco_items[] = array( single_post_title( '', false ), '' );
} elseif ( is_singular() ) {
	$neco_post = get_queried_object();
	if ( $neco_post instanceof WP_Post ) {
		if ( is_post_type_hierarchical( $neco_post->post_type ) ) {
			foreach ( array_reverse( get_post_ancestors( $neco_post ) ) as $neco_ancestor_id ) {
				$neco_items[] = array( get_the_title( $neco_ancestor_id ), (string) get_permalink( $neco_ancestor_id ) );
			}
		} elseif ( 'post' === $neco_post->post_type ) {
			$neco_categories = get_the_category( $neco_post->ID );
			if ( $neco_categories ) {
				$neco_term_chain( $neco_categories[0] );
				$neco_items[] = array( $neco_categories[0]->name, (string) get_term_link( $neco_categories[0] ) );
			}
		} else {
			$neco_type = get_post_type_object( $neco_post->post_type );
			if ( $neco_type && $neco_type->has_archive ) {
				$neco_items[] = array( $neco_type->labels->name, (string) get_post_type_archive_link( $neco_post->post_type ) );
			}
		}
		$neco_items[] = array( get_the_title( $neco_post ), '' );
	}
} elseif ( is_category() || is_tag() || is_tax() ) {
	$neco_term = get_queried_object();
	if ( $neco_term instanceof WP_Term ) {
		$neco_term_chain( $neco_term );
		$neco_items[] = array( $neco_term->name, '' );
	}
} elseif ( is_post_type_archive() ) {
	$neco_items[] = array( post_type_archive_title( '', false ), '' );
} elseif ( is_search() ) {
	/* translators: %s: search query */
	$neco_items[] = array( sprintf( __( '「%s」の検索結果', 'wp-neco' ), get_search_query() ), '' );
} elseif ( is_author() ) {
	$neco_items[] = array( get_the_author_meta( 'display_name', (int) get_query_var( 'author' ) ), '' );
} elseif ( is_date() ) {
	$neco_items[] = array( get_the_archive_title(), '' );
} elseif ( is_404() ) {
	$neco_items[] = array( __( 'ページが見つかりません', 'wp-neco' ), '' );
}

if ( empty( $attributes['showCurrent'] ) && count( $neco_items ) > 1 && '' === end( $neco_items )[1] ) {
	array_pop( $neco_items );
}
if ( count( $neco_items ) < 1 ) {
	return;
}

$neco_separator = in_array( $attributes['separator'] ?? '›', array( '›', '/', '>', '・', '→' ), true ) ? $attributes['separator'] : '›';
$neco_last      = count( $neco_items ) - 1;
$neco_list      = '';
$neco_ld        = array();
foreach ( $neco_items as $neco_index => $neco_item ) {
	[ $neco_label, $neco_url ] = $neco_item;
	$neco_current              = $neco_index === $neco_last && '' === $neco_url;
	$neco_list                .= '<li class="neco-breadcrumbs__item">';
	if ( '' !== $neco_url && ! $neco_current ) {
		$neco_list .= '<a href="' . esc_url( $neco_url ) . '">' . esc_html( $neco_label ) . '</a>';
	} else {
		$neco_list .= '<span' . ( $neco_current ? ' aria-current="page"' : '' ) . '>' . esc_html( $neco_label ) . '</span>';
	}
	if ( $neco_index < $neco_last ) {
		$neco_list .= '<span class="neco-breadcrumbs__separator" aria-hidden="true">' . esc_html( $neco_separator ) . '</span>';
	}
	$neco_list .= '</li>';

	$neco_entry = array(
		'@type'    => 'ListItem',
		'position' => $neco_index + 1,
		'name'     => wp_strip_all_tags( $neco_label ),
	);
	if ( '' !== $neco_url && '#' !== $neco_url ) {
		$neco_entry['item'] = $neco_url;
	}
	$neco_ld[] = $neco_entry;
}

echo '<nav ' . get_block_wrapper_attributes( array( 'aria-label' => __( 'パンくずリスト', 'wp-neco' ) ) ) . '><ol class="neco-breadcrumbs__list">' . $neco_list . '</ol></nav>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts.

if ( ! empty( $attributes['structuredData'] ) && ! $neco_is_editor_preview && count( $neco_ld ) > 1 ) {
	echo '<script type="application/ld+json">' . wp_json_encode(
		array(
			'@context'        => 'https://schema.org',
			'@type'           => 'BreadcrumbList',
			'itemListElement' => $neco_ld,
		),
		JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG
	) . '</script>';
	/** Lets the SEO module know the breadcrumbs are already described on this page. */
	do_action( 'neco_breadcrumbs_structured_data' );
}
