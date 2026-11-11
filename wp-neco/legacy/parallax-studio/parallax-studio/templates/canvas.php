<?php
/**
 * テンプレート: Parallax Studio キャンバス（テーマのヘッダー・フッターを表示しない全画面テンプレート）
 *
 * @package ParallaxStudio
 */

defined( 'ABSPATH' ) || exit;
?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
<style>html,body{margin:0;padding:0}.pxs-canvas-main>*{margin-top:0;margin-bottom:0}</style>
</head>
<body <?php body_class( 'pxs-canvas-template' ); ?>>
<?php wp_body_open(); ?>
<main class="pxs-canvas-main">
<?php
while ( have_posts() ) {
	the_post();
	the_content();
}
?>
</main>
<?php wp_footer(); ?>
</body>
</html>
