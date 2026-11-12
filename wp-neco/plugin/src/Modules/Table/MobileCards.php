<?php
/**
 * Mobile card layout of WP-NECO テーブル (design §7.4, M2).
 *
 * With `mobileLayout: "cards"` and a header row, each body cell gets `data-label` with the
 * text of the header above its column, and the figure gets `is-mobile-cards`. Narrow screens
 * then show every row as a card (style.css). This is added when rendering, so the saved
 * markup (format v1) does not change and no deprecation is needed.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Table;

defined( 'ABSPATH' ) || exit;

/**
 * Adds the card-layout labels when rendering tables.
 */
final class MobileCards {

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_filter( 'render_block_neco/table', array( $this, 'render' ), 10, 2 );
	}

	/**
	 * Add labels to the rendered table.
	 *
	 * @param string              $html  Rendered block.
	 * @param array<string,mixed> $block Parsed block.
	 */
	public function render( $html, array $block ): string {
		$html  = (string) $html;
		$attrs = $block['attrs'] ?? array();
		if ( 'cards' !== ( $attrs['mobileLayout'] ?? '' ) || empty( $attrs['headerRow'] ) || '' === $html ) {
			return $html;
		}
		return self::label( $html );
	}

	/**
	 * Markup with data-label on body cells and the card class on the figure.
	 *
	 * @param string $html Saved table markup.
	 */
	public static function label( string $html ): string {
		if ( ! class_exists( '\DOMDocument' ) ) {
			return $html;
		}
		$doc      = new \DOMDocument();
		$previous = libxml_use_internal_errors( true );
		$loaded   = $doc->loadHTML( '<?xml encoding="utf-8"?><div id="neco-root">' . $html . '</div>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD );
		libxml_clear_errors();
		libxml_use_internal_errors( $previous );
		if ( ! $loaded ) {
			return $html;
		}
		$xpath = new \DOMXPath( $doc );
		$rows  = $xpath->query( '//table//tr' );
		if ( ! $rows || $rows->length < 2 ) {
			return $html;
		}

		// Column positions, following rowspan / colspan.
		$labels = array();
		$taken  = array();
		foreach ( $rows as $r => $row ) {
			$c = 0;
			// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Native DOM API property.
			foreach ( $row->childNodes as $cell ) {
				// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Native DOM API property.
				if ( ! $cell instanceof \DOMElement || ! in_array( strtolower( $cell->nodeName ), array( 'td', 'th' ), true ) ) {
					continue;
				}
				while ( ! empty( $taken[ $r ][ $c ] ) ) {
					++$c;
				}
				$rowspan = max( 1, (int) $cell->getAttribute( 'rowspan' ) );
				$colspan = max( 1, (int) $cell->getAttribute( 'colspan' ) );
				for ( $y = $r; $y < $r + $rowspan; $y++ ) {
					for ( $x = $c; $x < $c + $colspan; $x++ ) {
						$taken[ $y ][ $x ] = true;
					}
				}
				// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Native DOM API property.
				$text = trim( preg_replace( '/\s+/u', ' ', (string) $cell->textContent ) );
				if ( 0 === $r ) {
					for ( $x = $c; $x < $c + $colspan; $x++ ) {
						$labels[ $x ] = $text;
					}
				} elseif ( isset( $labels[ $c ] ) && '' !== $labels[ $c ] ) {
					$cell->setAttribute( 'data-label', $labels[ $c ] );
				}
				$c += $colspan;
			}
		}
		$head = $rows->item( 0 );
		if ( $head instanceof \DOMElement ) {
			$head->setAttribute( 'class', trim( $head->getAttribute( 'class' ) . ' neco-table__head-row' ) );
		}

		$root = $doc->getElementById( 'neco-root' );
		if ( ! $root ) {
			return $html;
		}
		// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Native DOM API property.
		$figure = $root->firstChild;
		while ( $figure && ! $figure instanceof \DOMElement ) {
			// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Native DOM API property.
			$figure = $figure->nextSibling;
		}
		if ( $figure instanceof \DOMElement ) {
			$figure->setAttribute( 'class', trim( $figure->getAttribute( 'class' ) . ' is-mobile-cards' ) );
		}
		$out = '';
		// phpcs:ignore WordPress.NamingConventions.ValidVariableName.UsedPropertyNotSnakeCase -- Native DOM API property.
		foreach ( $root->childNodes as $child ) {
			$out .= $doc->saveHTML( $child );
		}
		return $out;
	}
}
