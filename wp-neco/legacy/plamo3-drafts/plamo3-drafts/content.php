<?php

namespace Plamo3Drafts;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Content {
	public $segments = array();
	public $skipped = 0;
	private $post;
	private $translations;
	private const BLOCKS = array(
		null, 'core/freeform', 'core/paragraph', 'core/heading', 'core/list',
		'core/list-item', 'core/quote', 'core/pullquote', 'core/table',
		'core/image', 'core/gallery', 'core/button', 'core/buttons', 'core/group',
		'core/columns', 'core/column', 'core/cover', 'core/media-text', 'core/details',
		'core/audio', 'core/video', 'core/verse',
	);
	private const UNCHANGED = array( 'core/separator', 'core/spacer', 'core/more', 'core/nextpage' );
	private const PROTECTED_TAGS = array( 'CODE', 'KBD', 'PRE', 'SAMP', 'SVG', 'MATH', 'NOSCRIPT' );

	public function __construct( $post, $translations = null ) {
		$this->post = $post;
		$this->translations = $translations;
	}

	public function walk() {
		$title = $this->text( $this->post->post_title );
		$excerpt = $this->html( $this->post->post_excerpt );
		$blocks = parse_blocks( $this->post->post_content );
		foreach ( $blocks as &$block ) {
			$this->block( $block );
		}
		unset( $block );
		return array(
			'title'   => $this->translations === null ? $title : sanitize_text_field( $title ),
			'excerpt' => $excerpt,
			'content' => serialize_blocks( $blocks ),
		);
	}

	private function block( &$block ) {
		$name = $block['blockName'];
		if ( in_array( $name, self::UNCHANGED, true ) ) {
			return;
		}
		if ( ! in_array( $name, self::BLOCKS, true ) || isset( $block['attrs']['metadata']['bindings'] ) ) {
			++$this->skipped;
			return;
		}
		foreach ( $block['innerContent'] as &$fragment ) {
			if ( is_string( $fragment ) ) {
				$fragment = $this->html( $fragment );
			}
		}
		unset( $fragment );
		foreach ( $block['innerBlocks'] as &$child ) {
			$this->block( $child );
		}
		unset( $child );
	}

	private function html( $html ) {
		$processor = new \WP_HTML_Tag_Processor( $html );
		$protected = array();
		while ( $processor->next_token() ) {
			$name = $processor->get_token_name();
			if ( in_array( $name, self::PROTECTED_TAGS, true ) ) {
				if ( $processor->is_tag_closer() ) {
					$protected[ $name ] = max( 0, ( $protected[ $name ] ?? 1 ) - 1 );
				} elseif ( ! $processor->has_self_closing_flag() ) {
					$protected[ $name ] = ( $protected[ $name ] ?? 0 ) + 1;
				}
				continue;
			}
			if ( '#text' !== $name || array_sum( $protected ) ) {
				continue;
			}
			$original = $processor->get_modifiable_text();
			$translated = $this->text( $original );
			if ( $translated !== $original ) {
				$processor->set_modifiable_text( $translated );
			}
		}
		return $processor->get_updated_html();
	}

	private function text( $original ) {
		$trimmed = trim( $original );
		if ( ! preg_match( '/\p{L}/u', $trimmed ) || preg_match( '~^(?:https?://|mailto:)\S+$~iu', $trimmed ) ) {
			return $original;
		}
		if ( strpos( $trimmed, '<|plamo:' ) !== false || preg_match( '/\[[\/]?[A-Za-z][^\[\]]*\]/u', $trimmed ) ) {
			++$this->skipped;
			return $original;
		}
		$index = count( $this->segments );
		$this->segments[] = $trimmed;
		if ( null === $this->translations ) {
			return $original;
		}
		$prefix = substr( $original, 0, strlen( $original ) - strlen( ltrim( $original ) ) );
		$suffix = substr( $original, strlen( rtrim( $original ) ) );
		return $prefix . $this->translations[ $index ] . $suffix;
	}
}
