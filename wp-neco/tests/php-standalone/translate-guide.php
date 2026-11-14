<?php
/**
 * Stand-alone check of the translation page's guide: the state list and the steps from
 * installing Polylang to a multilingual site.
 * Run: php tests/php-standalone/translate-guide.php
 */

define( 'ABSPATH', __DIR__ . '/' );
define( 'WP_PLUGIN_DIR', sys_get_temp_dir() . '/neco-no-plugins' );
$failures = 0;
function check( string $name, bool $ok, string $detail = '' ): void {
	global $failures;
	echo ( $ok ? 'ok   ' : 'FAIL ' ) . $name . ( $ok ? '' : ' ' . $detail ) . "\n";
	if ( ! $ok ) {
		++$failures;
	}
}
require __DIR__ . '/wp-stubs.php';
function admin_url( $p = '' ) {
	return 'https://example.test/wp-admin/' . $p;
}
require __DIR__ . '/../../plugin/src/Modules/Translate/BulkScreen.php';

ob_start();
WPNeco\Modules\Translate\BulkScreen::guide();
$html = (string) ob_get_clean();
check( 'state list shows Polylang not installed yet', str_contains( $html, 'Polylang をインストール <strong>（まだ）' ) );
check( 'steps are open while not ready', str_contains( $html, '<details open>' ) );
check( 'install button goes to the plugin search', str_contains( $html, 'plugin-install.php?s=polylang' ) );
foreach ( array( '言語を追加する', 'URL の形を決める', '1ページずつ翻訳する', '翻訳の下書きを作成・更新', 'まとめて翻訳する', '言語切替', '公開ページで確かめる' ) as $text ) {
	check( 'guide explains: ' . $text, str_contains( $html, $text ) );
}
echo $failures ? "\n{$failures} failed\n" : "\nall passed\n";
exit( $failures ? 1 : 0 );
