<?php
/** S3/S4: category integrity, responsive sanitization and parts publication. @package WPNeco */
use WPNeco\Core\Settings\Location;
use WPNeco\Core\Style\DeviceSizes;
use WPNeco\Modules\Blocks\Module as Blocks;
use WPNeco\Modules\Studio\Changeset;
use WPNeco\Modules\Studio\PartsStyle;
use WPNeco\Plugin;
$passed = 0;
$failed = array();
$check = static function ( $label, $ok ) use ( &$passed, &$failed ) { if ( $ok ) { ++$passed; } else { $failed[] = $label; } };
$admin = get_users( array( 'role' => 'administrator', 'number' => 1 ) )[0];
wp_set_current_user( $admin->ID );
$p = Plugin::instance();
$c = new Changeset( $p->registry(), $p->store() );
if ( $c->active() ) { throw new RuntimeException( 'Use a disposable site without a studio draft.' ); }
$style = WP_Theme_JSON_Resolver::get_user_data_from_wp_global_styles( wp_get_theme(), true );
$original = get_post( $style['ID'] )->post_content;
$site = get_option( 'neco_site', null );
$draft_id = 0;
try {
 $fields = $c->fields();
 $check( 'compiler flushes before core emits the style store', has_action( 'wp_enqueue_scripts', array( $p->styles(), 'flush' ) ) < has_action( 'wp_enqueue_scripts', 'wp_enqueue_stored_styles' ) );
 $check( '80 design studio fields registered', count( $fields ) === 80 );
 $check( 'focus colour is registered', isset( $fields['studio.button.focusColor'] ) );
 $check( 'focus path allowed', null !== Location::parse( 'globalStyles:styles.elements.button.:focus.outline.color' ) );
 foreach ( array( 'globalStyles:styles.elements.button.:active.color.text', 'option:neco_site.:focus.x', 'globalStyles:styles.elements.button.:hover>body.color.text' ) as $bad ) {
  $check( 'unapproved storage selector rejected: ' . $bad, null === Location::parse( $bad ) );
 }
 $cats = Blocks::category( array( array( 'slug' => 'text', 'title' => 'Text' ) ) );
 $check( 'seven categories precede core categories', array_slice( array_column( $cats, 'slug' ), 0, 7 ) === array_keys( Blocks::CATEGORIES ) );
 if ( ! WP_Block_Type_Registry::get_instance()->is_registered( 'neco/ad-slot' ) ) { WPNeco\Modules\Ads\Module::register_block(); }
 $registry = WP_Block_Type_Registry::get_instance();
 foreach ( Blocks::CATEGORIES as $slug => $cat ) {
  $ok = true;
  foreach ( $cat['blocks'] as $folder ) {
   $type = $registry->get_registered( 'neco/' . $folder );
   if ( ! $type || $type->category !== $slug ) { $ok = false; }
  }
  $check( 'blocks retain their names and are assigned to ' . $slug, $ok );
 }
 $sizes = DeviceSizes::sanitize( array( 'mobile' => array( 'fontSize' => '20px', 'radius' => '12px', 'blockGap' => '99px', 'width' => 'expression(alert(1))' ) ), 'core/image' );
 $check( 'responsive font and radius accepted, unsupported/injected sizes dropped', $sizes === array( 'mobile' => array( 'fontSize' => '20px', 'radius' => '12px' ) ) );
 $check( 'responsive image radius targets image', DeviceSizes::target( 'core/image', 'radius' )['target'] === 'img' );
 $check( 'responsive text size targets wrapper', DeviceSizes::target( 'core/heading', 'fontSize' )['property'] === 'font-size' );
 $compiler = new WPNeco\Core\Style\StyleCompiler();
 $device_sizes = new DeviceSizes( $compiler );
 $rendered = $device_sizes->render( '<p class="has-xl-font-size another">Keep text</p>', array( 'blockName' => 'core/paragraph', 'attrs' => array( 'necoId' => 's3FontPreset', 'fontSize' => 'xl', 'necoSize' => array( 'mobile' => array( 'fontSize' => '20px' ) ) ) ) );
 $check( 'font preset class cannot override the mobile size', ! str_contains( $rendered, 'has-xl-font-size' ) && str_contains( $rendered, 'another' ) );
 $check( 'PC font preset reference is preserved', str_contains( $compiler->compile(), 'font-size:var(--wp--preset--font-size--xl)' ) );
 $changes = array( 'studio.button.focusColor' => '#123456', 'studio.button.hoverText' => '#abcdef', 'studio.parts.headingStyle' => 'bar', 'studio.parts.quoteStyle' => 'box', 'studio.parts.tableStyle' => 'stripe', 'studio.parts.cardStyle' => 'shadow', 'studio.parts.imageRadius' => '16px', 'studio.parts.formRadius' => '8px', 'studio.parts.selectionColor' => '#234567' );
 $d = $c->save( $changes );
 $draft_id = $d->ID;
 $check( 'S4 fields save in a draft', count( json_decode( $d->post_content, true ) ) === count( $changes ) );
 $check( 'S4 fields publish together', true === $c->publish( get_post( $draft_id ) ) );
 $published = json_decode( get_post( $style['ID'] )->post_content, true );
 $check( 'focus colour reaches Global Styles', ( $published['styles']['elements']['button'][':focus']['outline']['color'] ?? '' ) === '#123456' );
 $check( 'hover text reaches Global Styles', ( $published['styles']['elements']['button'][':hover']['color']['text'] ?? '' ) === '#abcdef' );
 $css = PartsStyle::css();
 foreach ( array( 'border-left:5px', '.wp-block-quote', 'nth-child(odd)', '.wp-block-neco-card', 'border-radius:16px', 'border-radius:8px', '::selection{background:#234567' ) as $fragment ) {
  $check( 'published parts CSS includes ' . $fragment, str_contains( $css, $fragment ) );
 }
 foreach ( array( 'underline', 'band', 'dot', 'number' ) as $kind ) {
  update_option( 'neco_site', array( 'design' => array( 'headingStyle' => $kind ) ) );
  $check( 'heading style produces CSS: ' . $kind, '' !== PartsStyle::css() );
 }
 update_option( 'neco_site', array( 'design' => array( 'headingStyle' => 'body{display:none}', 'imageRadius' => 'url(evil)', 'selectionColor' => 'red;}body{display:none' ) ) );
 $check( 'parts CSS rejects invalid values', '' === PartsStyle::css() );
} finally {
 if ( $draft_id ) { wp_delete_post( $draft_id, true ); }
 wp_update_post( array( 'ID' => $style['ID'], 'post_content' => $original ) );
 if ( null === $site ) { delete_option( 'neco_site' ); } else { update_option( 'neco_site', $site ); }
 WP_Theme_JSON_Resolver::clean_cached_data();
}
foreach ( $failed as $label ) { echo "FAIL: $label\n"; }
echo sprintf( "WP-NECO S3/S4 PHP: %d passed, %d failed\n", $passed, count( $failed ) );
if ( $failed ) { exit( 1 ); }
