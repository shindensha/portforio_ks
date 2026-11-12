<?php
/**
 * Configure M2 dependencies in the disposable CI site.
 *
 * @package WPNeco
 */
wp_set_current_user( (int) get_users( array( 'role' => 'administrator', 'fields' => 'ID', 'number' => 1 ) )[0] );
foreach ( array(
 array( 'name' => '日本語', 'slug' => 'ja', 'locale' => 'ja', 'rtl' => 0 ),
 array( 'name' => 'English', 'slug' => 'en', 'locale' => 'en_US', 'rtl' => 0 ),
) as $language ) {
 if ( ! in_array( $language['slug'], pll_languages_list( array( 'fields' => 'slug' ) ), true ) ) { PLL()->model->add_language( $language ); }
}
$p = WPNeco\Plugin::instance();
foreach ( array( 'code', 'translate', 'assist' ) as $module_id ) {
 $result = $p->modules()->set_enabled( $module_id, true, $p );
 if ( is_wp_error( $result ) ) { WP_CLI::error( $result->get_error_message() ); }
}
