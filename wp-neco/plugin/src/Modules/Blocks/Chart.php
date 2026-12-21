<?php
/**
 * WP-NECO グラフ (neco/chart, design §7.3.1, §7.4): SVG charts made on the server from a
 * WP-NECO table on the same page (necoId + optional range) or from data typed as CSV.
 * Each chart has a title, a description and a data table for screen readers.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Chart data and SVG.
 */
final class Chart {

	public const W = 640;

	/** Colours used when the block has none (theme presets first). */
	public const COLORS = array(
		'var(--wp--preset--color--accent-1, #0f6b5c)',
		'var(--wp--preset--color--accent-2, #d97a3a)',
		'var(--wp--preset--color--accent-3, #3858e9)',
		'var(--wp--preset--color--accent-4, #c2417a)',
		'#8a6d1f',
		'#5b7a3a',
		'#6c4fb6',
		'#2f8ca3',
	);

	/**
	 * Rows of text from CSV (commas or tabs; quotes allowed).
	 *
	 * @param string $csv CSV text.
	 * @return array<int,array<int,string>>
	 */
	public static function parse_csv( string $csv ): array {
		$rows = array();
		foreach ( preg_split( '/\r\n|\r|\n/', trim( $csv ) ) as $line ) {
			if ( '' === trim( $line ) ) {
				continue;
			}
			$delimiter = false !== strpos( $line, "\t" ) ? "\t" : ',';
			$rows[]    = array_map( 'trim', str_getcsv( $line, $delimiter, '"', '\\' ) );
			if ( count( $rows ) >= 200 ) {
				break;
			}
		}
		return $rows;
	}

	/**
	 * Rows of a table block (WP-NECO テーブル or the standard table block) found by necoId in
	 * the given content.
	 *
	 * @param string $content Post content.
	 * @param string $neco_id necoId of the table.
	 * @param string $range   Optional range such as "A1:C6".
	 * @return array<int,array<int,string>>
	 */
	public static function table_rows( string $content, string $neco_id, string $range = '' ): array {
		if ( '' === $neco_id || ! function_exists( 'parse_blocks' ) ) {
			return array();
		}
		$found = null;
		$walk  = static function ( array $blocks ) use ( &$walk, &$found, $neco_id ): void {
			foreach ( $blocks as $block ) {
				if ( null !== $found ) {
					return;
				}
				$name = (string) ( $block['blockName'] ?? '' );
				if ( in_array( $name, array( 'neco/table', 'core/table' ), true ) && ( $block['attrs']['necoId'] ?? '' ) === $neco_id ) {
					$found = self::block_rows( $block );
					return;
				}
				if ( ! empty( $block['innerBlocks'] ) ) {
					$walk( $block['innerBlocks'] );
				}
			}
		};
		$walk( parse_blocks( $content ) );
		if ( ! is_array( $found ) ) {
			return array();
		}
		$rows = $found;
		if ( preg_match( '/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i', trim( $range ), $m ) ) {
			$col  = static function ( string $letters ): int {
				$n = 0;
				foreach ( str_split( strtoupper( $letters ) ) as $ch ) {
					$n = $n * 26 + ( ord( $ch ) - 64 );
				}
				return $n - 1;
			};
			$c1   = $col( $m[1] );
			$c2   = $col( $m[3] );
			$r1   = (int) $m[2] - 1;
			$r2   = (int) $m[4] - 1;
			$rows = array_map(
				static fn( array $row ): array => array_slice( $row, min( $c1, $c2 ), abs( $c2 - $c1 ) + 1 ),
				array_slice( $rows, min( $r1, $r2 ), abs( $r2 - $r1 ) + 1 )
			);
		}
		return $rows;
	}

	/**
	 * Cell texts of a parsed table block, row by row. WP-NECO テーブル keeps its cells in the
	 * block attributes; the standard table block keeps them only in its HTML.
	 *
	 * @param array<string,mixed> $block Parsed block (parse_blocks()).
	 * @return array<int,array<int,string>>
	 */
	public static function block_rows( array $block ): array {
		$text = static fn( string $html ): string => trim( (string) preg_replace( '/\s+/u', ' ', html_entity_decode( wp_strip_all_tags( (string) preg_replace( '#<br\s*/?>#i', ' ', $html ) ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ) );
		$rows = array();
		if ( 'neco/table' === ( $block['blockName'] ?? '' ) ) {
			foreach ( (array) ( $block['attrs']['data']['cells'] ?? array() ) as $r ) {
				$row = array();
				foreach ( (array) $r as $cell ) {
					$row[] = is_array( $cell ) ? $text( (string) ( $cell['text'] ?? '' ) ) : '';
				}
				$rows[] = $row;
			}
			return $rows;
		}
		$html = (string) ( $block['innerHTML'] ?? '' );
		if ( preg_match_all( '#<tr\b[^>]*>(.*?)</tr>#is', $html, $trs ) ) {
			foreach ( $trs[1] as $tr ) {
				preg_match_all( '#<t[hd]\b[^>]*>(.*?)</t[hd]>#is', $tr, $cells );
				$rows[] = array_map( $text, $cells[1] );
			}
		}
		return $rows;
	}

	/**
	 * Number from a cell ("1,200円" → 1200); null when it is not a number.
	 *
	 * @param string $text Cell text.
	 */
	public static function number( string $text ): ?float {
		$clean = preg_replace( '/[^\d.\-]/', '', str_replace( array( '，', '．', '−' ), array( ',', '.', '-' ), $text ) );
		return is_string( $clean ) && is_numeric( $clean ) ? (float) $clean : null;
	}

	/**
	 * Labels, series and values from rows (first row: series names, first column: labels).
	 *
	 * @param array<int,array<int,string>> $rows Rows.
	 * @return array{labels:string[],series:string[],values:array<int,array<int,float>>}
	 */
	public static function dataset( array $rows ): array {
		$out = array(
			'labels' => array(),
			'series' => array(),
			'values' => array(),
		);
		if ( count( $rows ) < 2 ) {
			return $out;
		}
		$head          = array_shift( $rows );
		$out['series'] = array_slice( array_map( 'strval', array_slice( $head, 1 ) ), 0, 8 );
		foreach ( array_slice( $rows, 0, 60 ) as $row ) {
			$out['labels'][] = (string) ( $row[0] ?? '' );
			$values          = array();
			foreach ( array_keys( $out['series'] ) as $i ) {
				$values[] = self::number( (string) ( $row[ $i + 1 ] ?? '' ) ) ?? 0.0;
			}
			$out['values'][] = $values;
		}
		return $out;
	}

	/**
	 * A "nice" axis maximum and step.
	 *
	 * @param float $max Largest value.
	 * @return array{0:float,1:float}
	 */
	private static function nice( float $max ): array {
		if ( $max <= 0 ) {
			return array( 1.0, 0.25 );
		}
		$raw   = $max / 5;
		$power = pow( 10, floor( log10( $raw ) ) );
		$step  = $power * ( $raw / $power <= 1 ? 1 : ( $raw / $power <= 2 ? 2 : ( $raw / $power <= 5 ? 5 : 10 ) ) );
		return array( ceil( $max / $step ) * $step, $step );
	}

	/**
	 * Short number label.
	 *
	 * @param float $n Number.
	 */
	private static function fmt( float $n ): string {
		return number_format_i18n( $n, floor( $n ) === $n ? 0 : 1 );
	}

	/**
	 * SVG for a dataset.
	 *
	 * @param array{labels:string[],series:string[],values:array<int,array<int,float>>} $data   Dataset.
	 * @param string                                                                    $type   Chart type.
	 * @param int                                                                       $height Height.
	 * @param string[]                                                                  $colors Colours.
	 * @param bool                                                                      $values Show values.
	 * @param string                                                                    $id     Unique id for aria.
	 * @param string                                                                    $title  Title.
	 * @param string                                                                    $unit   Unit.
	 */
	public static function svg( array $data, string $type, int $height, array $colors, bool $values, string $id, string $title, string $unit ): string {
		$w      = self::W;
		$h      = max( 160, min( 800, $height ) );
		$colors = $colors ? $colors : self::COLORS;
		$color  = static fn( int $i ): string => esc_attr( $colors[ $i % count( $colors ) ] );
		$labels = $data['labels'];
		$series = $data['series'];
		$rows   = $data['values'];
		$desc   = array();
		foreach ( $series as $s => $name ) {
			$parts = array();
			foreach ( $labels as $l => $label ) {
				$parts[] = $label . ' ' . self::fmt( $rows[ $l ][ $s ] ?? 0 ) . $unit;
			}
			$desc[] = $name . '：' . implode( '、', $parts );
		}
		$svg = sprintf(
			'<svg class="neco-chart__svg" viewBox="0 0 %1$d %2$d" role="img" aria-labelledby="%3$s-t %3$s-d" preserveAspectRatio="xMidYMid meet"><title id="%3$s-t">%4$s</title><desc id="%3$s-d">%5$s</desc>',
			$w,
			$h,
			esc_attr( $id ),
			esc_html( '' !== $title ? $title : __( 'グラフ', 'wp-neco' ) ),
			esc_html( implode( ' ／ ', $desc ) )
		);

		if ( in_array( $type, array( 'pie', 'donut' ), true ) ) {
			$total = 0.0;
			foreach ( $rows as $row ) {
				$total += max( 0, (float) ( $row[0] ?? 0 ) );
			}
			$cx    = $w / 2;
			$cy    = $h / 2;
			$r     = min( $w, $h ) / 2 - 16;
			$angle = -M_PI / 2;
			foreach ( $rows as $l => $row ) {
				$v = max( 0, (float) ( $row[0] ?? 0 ) );
				if ( $total <= 0 || $v <= 0 ) {
					continue;
				}
				$sweep = $v / $total * 2 * M_PI;
				$end   = $angle + $sweep;
				if ( $sweep >= 2 * M_PI - 0.0001 ) {
					$svg .= sprintf( '<circle cx="%1$.1f" cy="%2$.1f" r="%3$.1f" fill="%4$s"/>', $cx, $cy, $r, $color( $l ) );
				} else {
					$svg .= sprintf(
						'<path d="M%1$.1f %2$.1f L%3$.1f %4$.1f A%5$.1f %5$.1f 0 %6$d 1 %7$.1f %8$.1f Z" fill="%9$s"><title>%10$s</title></path>',
						$cx,
						$cy,
						$cx + $r * cos( $angle ),
						$cy + $r * sin( $angle ),
						$r,
						$sweep > M_PI ? 1 : 0,
						$cx + $r * cos( $end ),
						$cy + $r * sin( $end ),
						$color( $l ),
						esc_html( $labels[ $l ] . ' ' . self::fmt( $v ) . $unit )
					);
				}
				if ( $values && $sweep > 0.25 ) {
					$mid  = $angle + $sweep / 2;
					$svg .= sprintf(
						'<text x="%1$.1f" y="%2$.1f" class="neco-chart__on" text-anchor="middle">%3$s</text>',
						$cx + $r * 0.68 * cos( $mid ),
						$cy + $r * 0.68 * sin( $mid ) + 4,
						esc_html( round( $v / $total * 100 ) . '%' )
					);
				}
				$angle = $end;
			}
			if ( 'donut' === $type ) {
				$svg .= sprintf( '<circle cx="%1$.1f" cy="%2$.1f" r="%3$.1f" class="neco-chart__hole"/>', $cx, $cy, $r * 0.58 );
				$svg .= sprintf( '<text x="%1$.1f" y="%2$.1f" class="neco-chart__total" text-anchor="middle">%3$s</text>', $cx, $cy + 6, esc_html( self::fmt( $total ) . $unit ) );
			}
			return $svg . '</svg>';
		}

		$stacked = 'stacked' === $type;
		$max     = 0.0;
		foreach ( $rows as $row ) {
			$max = max( $max, $stacked ? array_sum( array_map( static fn( $v ) => max( 0, $v ), $row ) ) : ( $row ? max( $row ) : 0 ) );
		}
		[ $top, $step ] = self::nice( $max );
		$left           = 56;
		$right          = 16;
		$top_pad        = 16;
		$bottom         = 36;
		$horizontal     = 'hbar' === $type;
		if ( $horizontal ) {
			$left = 96;
		}
		$pw    = $w - $left - $right;
		$ph    = $h - $top_pad - $bottom;
		$count = max( 1, count( $labels ) );

		// Grid and axis labels.
		for ( $t = 0; $t <= $top + 0.0001; $t += $step ) {
			if ( $horizontal ) {
				$x    = $left + $t / $top * $pw;
				$svg .= sprintf( '<line x1="%1$.1f" y1="%2$d" x2="%1$.1f" y2="%3$d" class="neco-chart__grid"/><text x="%1$.1f" y="%4$d" text-anchor="middle" class="neco-chart__axis">%5$s</text>', $x, $top_pad, $top_pad + $ph, $h - 12, esc_html( self::fmt( $t ) ) );
			} else {
				$y    = $top_pad + $ph - $t / $top * $ph;
				$svg .= sprintf( '<line x1="%1$d" y1="%2$.1f" x2="%3$d" y2="%2$.1f" class="neco-chart__grid"/><text x="%4$d" y="%5$.1f" text-anchor="end" class="neco-chart__axis">%6$s</text>', $left, $y, $w - $right, $left - 8, $y + 4, esc_html( self::fmt( $t ) ) );
			}
		}
		$band = ( $horizontal ? $ph : $pw ) / $count;
		foreach ( $labels as $l => $label ) {
			$center = ( $horizontal ? $top_pad : $left ) + $band * ( $l + 0.5 );
			if ( $horizontal ) {
				$svg .= sprintf( '<text x="%1$d" y="%2$.1f" text-anchor="end" class="neco-chart__axis">%3$s</text>', $left - 8, $center + 4, esc_html( mb_strimwidth( $label, 0, 14, '…' ) ) );
			} elseif ( $count <= 24 || 0 === $l % (int) ceil( $count / 12 ) ) {
				$svg .= sprintf( '<text x="%1$.1f" y="%2$d" text-anchor="middle" class="neco-chart__axis">%3$s</text>', $center, $h - 14, esc_html( mb_strimwidth( $label, 0, 10, '…' ) ) );
			}
		}

		if ( in_array( $type, array( 'line', 'area' ), true ) ) {
			foreach ( array_keys( $series ) as $s ) {
				$points = array();
				foreach ( $rows as $l => $row ) {
					$points[] = array( $left + $band * ( $l + 0.5 ), $top_pad + $ph - ( $row[ $s ] ?? 0 ) / $top * $ph );
				}
				$path = implode( ' ', array_map( static fn( $p ): string => sprintf( '%.1f,%.1f', $p[0], $p[1] ), $points ) );
				if ( 'area' === $type && $points ) {
					$svg .= sprintf( '<polygon points="%1$.1f,%2$d %3$s %4$.1f,%2$d" fill="%5$s" opacity="0.18"/>', $points[0][0], $top_pad + $ph, $path, end( $points )[0], $color( $s ) );
				}
				$svg .= sprintf( '<polyline points="%1$s" fill="none" stroke="%2$s" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>', $path, $color( $s ) );
				foreach ( $points as $l => $p ) {
					$svg .= sprintf( '<circle cx="%1$.1f" cy="%2$.1f" r="4" fill="%3$s"><title>%4$s</title></circle>', $p[0], $p[1], $color( $s ), esc_html( $series[ $s ] . ' ' . $labels[ $l ] . ' ' . self::fmt( $rows[ $l ][ $s ] ?? 0 ) . $unit ) );
					if ( $values ) {
						$svg .= sprintf( '<text x="%1$.1f" y="%2$.1f" text-anchor="middle" class="neco-chart__value">%3$s</text>', $p[0], $p[1] - 10, esc_html( self::fmt( $rows[ $l ][ $s ] ?? 0 ) ) );
					}
				}
			}
			return $svg . '</svg>';
		}

		// Bars.
		$n     = max( 1, count( $series ) );
		$inner = $band * 0.72;
		foreach ( $rows as $l => $row ) {
			$offset = 0.0;
			foreach ( array_keys( $series ) as $s ) {
				$v    = max( 0, (float) ( $row[ $s ] ?? 0 ) );
				$size = $v / $top * ( $horizontal ? $pw : $ph );
				$tip  = esc_html( $series[ $s ] . ' ' . $labels[ $l ] . ' ' . self::fmt( $v ) . $unit );
				if ( $horizontal ) {
					$bh   = $inner / $n;
					$y    = $top_pad + $band * $l + ( $band - $inner ) / 2 + $bh * $s;
					$svg .= sprintf( '<rect x="%1$d" y="%2$.1f" width="%3$.1f" height="%4$.1f" rx="3" fill="%5$s"><title>%6$s</title></rect>', $left, $y, $size, max( 1, $bh - 2 ), $color( $s ), $tip );
					if ( $values ) {
						$svg .= sprintf( '<text x="%1$.1f" y="%2$.1f" class="neco-chart__value">%3$s</text>', $left + $size + 4, $y + $bh / 2 + 4, esc_html( self::fmt( $v ) ) );
					}
				} elseif ( $stacked ) {
					$x       = $left + $band * $l + ( $band - $inner ) / 2;
					$y       = $top_pad + $ph - $offset - $size;
					$svg    .= sprintf( '<rect x="%1$.1f" y="%2$.1f" width="%3$.1f" height="%4$.1f" fill="%5$s"><title>%6$s</title></rect>', $x, $y, $inner, $size, $color( $s ), $tip );
					$offset += $size;
				} else {
					$bw   = $inner / $n;
					$x    = $left + $band * $l + ( $band - $inner ) / 2 + $bw * $s;
					$y    = $top_pad + $ph - $size;
					$svg .= sprintf( '<rect x="%1$.1f" y="%2$.1f" width="%3$.1f" height="%4$.1f" rx="3" fill="%5$s"><title>%6$s</title></rect>', $x, $y, max( 1, $bw - 2 ), $size, $color( $s ), $tip );
					if ( $values ) {
						$svg .= sprintf( '<text x="%1$.1f" y="%2$.1f" text-anchor="middle" class="neco-chart__value">%3$s</text>', $x + $bw / 2, $y - 6, esc_html( self::fmt( $v ) ) );
					}
				}
			}
		}
		return $svg . '</svg>';
	}

	/**
	 * Screen-reader table of the data.
	 *
	 * @param array{labels:string[],series:string[],values:array<int,array<int,float>>} $data Dataset.
	 * @param string                                                                    $unit Unit.
	 */
	public static function table( array $data, string $unit ): string {
		$html = '<table class="screen-reader-text"><thead><tr><th scope="col"></th>';
		foreach ( $data['series'] as $name ) {
			$html .= '<th scope="col">' . esc_html( $name ) . '</th>';
		}
		$html .= '</tr></thead><tbody>';
		foreach ( $data['labels'] as $l => $label ) {
			$html .= '<tr><th scope="row">' . esc_html( $label ) . '</th>';
			foreach ( array_keys( $data['series'] ) as $s ) {
				$html .= '<td>' . esc_html( self::fmt( $data['values'][ $l ][ $s ] ?? 0 ) . $unit ) . '</td>';
			}
			$html .= '</tr>';
		}
		return $html . '</tbody></table>';
	}
}
