<?php
/**
 * WP-NECO タブの中身 — its blocks only. 「WP-NECO タブ」 puts them in a panel with the title.
 *
 * @package WPNeco
 *
 * @var array<string,mixed> $attributes
 * @var string              $content
 * @var WP_Block            $block
 */

defined( 'ABSPATH' ) || exit;

echo $content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- inner blocks.
