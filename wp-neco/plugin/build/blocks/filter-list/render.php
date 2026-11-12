<?php
/**
 * WP-NECO 絞り込み一覧 — server render (design §7.3.1, §7.8.4). Posts are listed on the server;
 * the Interactivity store filters by term, keyword and sorts without reloading. Without
 * JavaScript all posts are listed and the controls are hidden.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 */

defined( 'ABSPATH' ) || exit;

$neco_type = post_type_exists( (string) ( $attributes['postType'] ?? 'post' ) ) ? (string) $attributes['postType'] : 'post';
$neco_tax  = taxonomy_exists( (string) ( $attributes['taxonomy'] ?? 'category' ) ) ? (string) $attributes['taxonomy'] : 'category';
$neco_obj  = get_post_type_object( $neco_type );
if ( ! $neco_obj || ! $neco_obj->public ) {
	return;
}
$neco_posts = get_posts(
	array(
		'post_type'           => $neco_type,
		'post_status'         => 'publish',
		'posts_per_page'      => max( 1, min( 100, (int) ( $attributes['count'] ?? 24 ) ) ),
		'ignore_sticky_posts' => true,
		'no_found_rows'       => true,
	)
);
if ( ! $neco_posts ) {
	return;
}
$neco_only  = array_map( 'sanitize_title', (array) ( $attributes['terms'] ?? array() ) );
$neco_terms = array();
$neco_items = array();
foreach ( $neco_posts as $neco_i => $neco_post ) {
	$neco_post_terms = get_the_terms( $neco_post, $neco_tax );
	$neco_slugs      = array();
	foreach ( is_array( $neco_post_terms ) ? $neco_post_terms : array() as $neco_term ) {
		if ( $neco_only && ! in_array( $neco_term->slug, $neco_only, true ) ) {
			continue;
		}
		$neco_slugs[]                   = $neco_term->slug;
		$neco_terms[ $neco_term->slug ] = $neco_term->name;
	}
	$neco_items[] = array(
		'terms' => $neco_slugs,
		'text'  => mb_strtolower( get_the_title( $neco_post ) . ' ' . wp_strip_all_tags( get_the_excerpt( $neco_post ) ) ),
		'title' => get_the_title( $neco_post ),
	);
}
// Title order for the "タイトル順" sort.
$neco_by_title = array_keys( $neco_items );
usort( $neco_by_title, static fn( int $a, int $b ): int => strnatcasecmp( $neco_items[ $a ]['title'], $neco_items[ $b ]['title'] ) );
$neco_rank = array_flip( $neco_by_title );
asort( $neco_terms );

$neco_context = array(
	'term'  => '',
	'q'     => '',
	'sort'  => 'date',
	'ready' => false,
	'items' => array_map(
		static fn( array $item ): array => array(
			'terms' => $item['terms'],
			'text'  => $item['text'],
		),
		$neco_items
	),
	'rank'  => array_values( array_map( static fn( int $i ): int => $neco_rank[ $i ], array_keys( $neco_items ) ) ),
);
$neco_columns = max( 1, min( 4, (int) ( $attributes['columns'] ?? 3 ) ) );
$neco_id      = wp_unique_id( 'neco-filter-' );

ob_start();
?>
<div class="neco-filter__controls" hidden data-wp-bind--hidden="!context.ready">
	<?php if ( $neco_terms ) : ?>
		<div class="neco-filter__terms" role="group" aria-label="<?php esc_attr_e( '絞り込み', 'wp-neco' ); ?>">
			<button type="button" class="neco-filter__term" data-wp-context='{"slug":""}' data-wp-on--click="actions.setTerm" data-wp-bind--aria-pressed="state.isPressed"><?php esc_html_e( 'すべて', 'wp-neco' ); ?></button>
			<?php foreach ( $neco_terms as $neco_slug => $neco_name ) : ?>
				<button type="button" class="neco-filter__term" data-wp-context="<?php echo esc_attr( (string) wp_json_encode( array( 'slug' => $neco_slug ) ) ); ?>" data-wp-on--click="actions.setTerm" data-wp-bind--aria-pressed="state.isPressed"><?php echo esc_html( $neco_name ); ?></button>
			<?php endforeach; ?>
		</div>
	<?php endif; ?>
	<div class="neco-filter__tools">
		<?php if ( ! empty( $attributes['search'] ) ) : ?>
			<label class="neco-filter__search"><span class="screen-reader-text"><?php esc_html_e( 'キーワードで探す', 'wp-neco' ); ?></span><input type="search" placeholder="<?php esc_attr_e( 'キーワードで探す', 'wp-neco' ); ?>" data-wp-on--input="actions.search"></label>
		<?php endif; ?>
		<?php if ( ! empty( $attributes['sort'] ) ) : ?>
			<label class="neco-filter__sort"><span class="screen-reader-text"><?php esc_html_e( '並べ替え', 'wp-neco' ); ?></span>
				<select data-wp-on--change="actions.sort">
					<option value="date"><?php esc_html_e( '新しい順', 'wp-neco' ); ?></option>
					<option value="old"><?php esc_html_e( '古い順', 'wp-neco' ); ?></option>
					<option value="title"><?php esc_html_e( 'タイトル順', 'wp-neco' ); ?></option>
				</select>
			</label>
		<?php endif; ?>
	</div>
	<p class="neco-filter__count" aria-live="polite" data-wp-text="state.countText"></p>
</div>
<ul class="neco-filter__list" id="<?php echo esc_attr( $neco_id ); ?>" style="--neco-filter-cols:<?php echo esc_attr( (string) $neco_columns ); ?>">
	<?php foreach ( $neco_posts as $neco_i => $neco_post ) : ?>
		<li class="neco-filter__item" data-wp-context="<?php echo esc_attr( (string) wp_json_encode( array( 'i' => $neco_i ) ) ); ?>" data-wp-bind--hidden="state.isHidden" data-wp-style--order="state.order">
			<a class="neco-filter__link" href="<?php echo esc_url( get_permalink( $neco_post ) ); ?>">
				<?php if ( ! empty( $attributes['showImage'] ) && has_post_thumbnail( $neco_post ) ) : ?>
					<?php
					echo get_the_post_thumbnail(
						$neco_post,
						'medium_large',
						array(
							'class'   => 'neco-filter__image',
							'loading' => 'lazy',
						)
					);
					?>
				<?php endif; ?>
				<span class="neco-filter__body">
					<?php if ( ! empty( $attributes['showDate'] ) ) : ?>
						<time class="neco-filter__date" datetime="<?php echo esc_attr( get_the_date( 'c', $neco_post ) ); ?>"><?php echo esc_html( get_the_date( '', $neco_post ) ); ?></time>
					<?php endif; ?>
					<span class="neco-filter__title"><?php echo esc_html( get_the_title( $neco_post ) ); ?></span>
					<?php if ( ! empty( $attributes['showExcerpt'] ) ) : ?>
						<span class="neco-filter__excerpt"><?php echo esc_html( wp_trim_words( get_the_excerpt( $neco_post ), 40 ) ); ?></span>
					<?php endif; ?>
				</span>
			</a>
		</li>
	<?php endforeach; ?>
</ul>
<p class="neco-filter__none" hidden data-wp-bind--hidden="!state.isEmpty"><?php esc_html_e( '条件に合う記事はありません。', 'wp-neco' ); ?></p>
<?php
$neco_inner = (string) ob_get_clean();
printf(
	'<div %1$s data-wp-interactive="neco/filter-list" data-wp-context="%2$s" data-wp-init="callbacks.init">%3$s</div>',
	get_block_wrapper_attributes(), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by core.
	esc_attr( (string) wp_json_encode( $neco_context ) ),
	$neco_inner // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
);
