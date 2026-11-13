<?php
/**
 * Stand-alone checks (plain PHP, no WordPress) for the chart table reader and the post
 * cards rows. Run: php tests/php-standalone/blocks-second-half.php [out.html]
 * The optional out.html receives post-card markup for the layout check in the browser.
 */

define( 'ABSPATH', __DIR__ . '/' );
$failures = 0;
function check( string $name, bool $ok, string $detail = '' ): void {
	global $failures;
	echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
	if ( ! $ok ) {
		++$failures;
	}
}

// ---- グラフ: rows from WP-NECO tables and standard table blocks -------------------------
$parsed = array();
function parse_blocks( string $content ): array {
	global $parsed;
	return $parsed;
}
require __DIR__ . '/../../plugin/src/Modules/Blocks/Chart.php';
use WPNeco\Modules\Blocks\Chart;

$core = array(
	'blockName'   => 'core/table',
	'attrs'       => array( 'necoId' => 'tbl00001' ),
	'innerBlocks' => array(),
	'innerHTML'   => '<figure class="wp-block-table"><table><thead><tr><th>項目</th><th>A</th></tr></thead><tbody><tr><td>春</td><td>1,200</td></tr><tr><td>夏&amp;秋</td><td><strong>3</strong><br>件</td></tr></tbody></table></figure>',
);
$neco = array(
	'blockName'   => 'neco/table',
	'attrs'       => array(
		'necoId' => 'tbl00002',
		'data'   => array(
			'cells' => array(
				array( array( 'text' => '月' ), array( 'text' => '売上' ) ),
				array( array( 'text' => '4月' ), null ),
			),
		),
	),
	'innerBlocks' => array(),
	'innerHTML'   => '',
);
$parsed = array(
	array(
		'blockName'   => 'core/group',
		'attrs'       => array(),
		'innerBlocks' => array( $core ),
		'innerHTML'   => '',
	),
	$neco,
);
$rows = Chart::table_rows( 'x', 'tbl00001' );
check( 'core/table rows read from its HTML (nested in a group)', $rows === array( array( '項目', 'A' ), array( '春', '1,200' ), array( '夏&秋', '3 件' ) ), json_encode( $rows, JSON_UNESCAPED_UNICODE ) );
check( 'core/table range A2:B3', Chart::table_rows( 'x', 'tbl00001', 'A2:B3' ) === array( array( '春', '1,200' ), array( '夏&秋', '3 件' ) ) );
check( 'neco/table rows still read from attributes', Chart::table_rows( 'x', 'tbl00002' ) === array( array( '月', '売上' ), array( '4月', '' ) ), json_encode( Chart::table_rows( 'x', 'tbl00002' ), JSON_UNESCAPED_UNICODE ) );
check( 'unknown id gives no rows', Chart::table_rows( 'x', 'nope' ) === array() );
$csv = Chart::parse_csv( "\"項目\",\"A\"\n\"春\",\"1,200\"\n\"引用\"\"符\",\"2\"" );
check( 'quoted CSV from the editor preview keeps commas and quotes', $csv === array( array( '項目', 'A' ), array( '春', '1,200' ), array( '引用"符', '2' ) ), json_encode( $csv, JSON_UNESCAPED_UNICODE ) );
$data = Chart::dataset( $csv );
check( 'dataset reads 1,200 as a number', array( '春', '引用"符' ) === $data['labels'] && 1200.0 === (float) ( $data['values'][0][0] ?? 0 ), json_encode( $data, JSON_UNESCAPED_UNICODE ) );

// ---- 投稿カード: rows ------------------------------------------------------------------
class WP_Query {
	public static array $last = array();
	public int $current_post = -1;
	private int $n;
	public function __construct( array $args ) {
		self::$last = $args;
		$this->n    = min( 10, (int) $args['posts_per_page'] ); // the site has 10 posts.
	}
	public function have_posts(): bool {
		return $this->current_post + 1 < $this->n;
	}
	public function the_post(): void {
		++$this->current_post;
	}
}
function get_block_wrapper_attributes( array $extra ): string {
	return 'class="wp-block-neco-post-cards" style="' . $extra['style'] . '"';
}
function esc_html( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES );
}
function esc_attr( $s ) {
	return htmlspecialchars( (string) $s, ENT_QUOTES );
}
function esc_url( $s ) {
	return (string) $s;
}
function esc_html__( $s ) {
	return $s;
}
function __( $s ) {
	return $s;
}
function is_singular() {
	return false;
}
function get_queried_object_id() {
	return 0;
}
$GLOBALS['neco_post_id'] = 0;
function get_the_ID() {
	return 1;
}
function get_permalink() {
	return 'https://example.test/p';
}
function get_the_title() {
	return '記事';
}
function has_post_thumbnail() {
	return false;
}
function get_the_date() {
	return '2026-11-13';
}
function get_the_category() {
	return array();
}
function get_the_excerpt() {
	return '抜粋';
}
function wp_strip_all_tags( $s ) {
	return strip_tags( (string) $s );
}
function wp_reset_postdata() {
}

function render_cards( array $attributes ): string {
	$content = '';
	$block   = null;
	ob_start();
	include __DIR__ . '/../../packages/blocks/post-cards/render.php';
	return (string) ob_get_clean();
}
$defaults = array(
	'count'         => 6,
	'columns'       => 3,
	'columnsMobile' => 1,
	'rows'          => 0,
	'rowsMobile'    => 0,
	'showExcerpt'   => true,
	'showDate'      => true,
);
$html = render_cards( $defaults );
check( 'rows 0: count decides (6 posts, nothing hidden)', 6 === WP_Query::$last['posts_per_page'] && ! str_contains( $html, 'is-hidden' ) );

$html = render_cards( array_merge( $defaults, array( 'columns' => 4, 'rows' => 2 ) ) );
check( '4 columns × 2 rows → 8 posts', 8 === WP_Query::$last['posts_per_page'] && 8 === substr_count( $html, 'neco-post-cards__item' ) );

$html = render_cards( array_merge( $defaults, array( 'columns' => 3, 'rows' => 2, 'columnsMobile' => 1, 'rowsMobile' => 3 ) ) );
check( 'PC 3×2, phone 1×3 → 6 fetched, 3 hidden on phones', 6 === WP_Query::$last['posts_per_page'] && 3 === substr_count( $html, 'is-hidden-mobile' ) && ! str_contains( $html, 'is-hidden-pc' ) );
$layout = $html;

$html = render_cards( array_merge( $defaults, array( 'columns' => 2, 'rows' => 1, 'columnsMobile' => 2, 'rowsMobile' => 2 ) ) );
check( 'PC 2×1, phone 2×2 → 4 fetched, 2 hidden on PC', 4 === WP_Query::$last['posts_per_page'] && 2 === substr_count( $html, 'is-hidden-pc' ) && ! str_contains( $html, 'is-hidden-mobile' ) );

if ( isset( $argv[1] ) ) {
	file_put_contents( $argv[1], $layout );
}
echo $failures ? "\n{$failures} failed\n" : "\nall passed\n";
exit( $failures ? 1 : 0 );
