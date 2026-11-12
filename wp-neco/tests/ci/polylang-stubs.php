<?php
/**
 * Optional Polylang API signatures for static analysis; never loaded at runtime.
 *
 * @package WPNeco
 */

/**
 * Render or return the language switcher.
 *
 * @param array $args Switcher options.
 * @return array|string|null
 */
function pll_the_languages( $args = array() ) {}

/**
 * Return configured languages.
 *
 * @param array $args Language options.
 * @return string[]
 */
function pll_languages_list( $args = array() ) {}

/**
 * Assign the language of a post.
 *
 * @param int    $post_id Post ID.
 * @param string $lang Language slug.
 * @return void
 */
function pll_set_post_language( $post_id, $lang ) {}

/**
 * Link translated posts.
 *
 * @param array<string,int> $translations Language to post ID map.
 * @return void
 */
function pll_save_post_translations( $translations ) {}
