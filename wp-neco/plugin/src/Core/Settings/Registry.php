<?php
/**
 * Registry of setting definitions (design §6.1).
 *
 * Search, the inspector, direct editing, guides and Assist all read the same definitions.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Settings;

defined( 'ABSPATH' ) || exit;

/**
 * Registry of setting definitions (design §6.1).
 */
final class Registry {

	public const TYPES  = array( 'length', 'color', 'gradient', 'background', 'enum', 'boolean', 'number', 'integer', 'ms', 'font', 'shadow', 'easing', 'url', 'slug', 'text', 'css' );
	public const SCOPES = array( 'site', 'template', 'page', 'block' );
	public const LEVELS = array( 'basic', 'advanced', 'expert' );

	/**
	 * Definitions.
	 *
	 * @var array<string,array<string,mixed>>
	 */
	private array $definitions = array();

	/**
	 * Load definitions from a JSON file: { "settings": [ {...}, ... ] }.
	 *
	 * @param string $file Local file path.
	 * @param string $module Module identifier.
	 * @return int Number of definitions registered.
	 */
	public function load_file( string $file, string $module ): int {
		if ( ! is_readable( $file ) ) {
			return 0;
		}
		$data = json_decode( (string) file_get_contents( $file ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
		if ( ! is_array( $data ) || empty( $data['settings'] ) || ! is_array( $data['settings'] ) ) {
			return 0;
		}
		$count = 0;
		foreach ( $data['settings'] as $definition ) {
			if ( is_array( $definition ) && $this->register( $definition + array( 'module' => $module ) ) ) {
				++$count;
			}
		}
		return $count;
	}

	/**
	 * Register a setting definition and its aliases.
	 *
	 * @param array<string,mixed> $definition Setting definition.
	 */
	public function register( array $definition ): bool {
		$id = $definition['id'] ?? null;
		if ( ! is_string( $id ) || ! preg_match( '/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9-]+){1,5}$/', $id ) ) {
			return false;
		}
		$type = $definition['type'] ?? null;
		if ( ! in_array( $type, self::TYPES, true ) ) {
			return false;
		}
		$strings = static function ( $value ): array {
			return is_array( $value ) ? array_values( array_filter( $value, 'is_string' ) ) : array();
		};

		$scopes = array_values( array_intersect( self::SCOPES, $strings( $definition['scopes'] ?? array() ) ) );
		if ( ! $scopes ) {
			$scopes = array( 'site' );
		}

		$storage = array();
		if ( isset( $definition['storage'] ) && is_array( $definition['storage'] ) ) {
			foreach ( $definition['storage'] as $scope => $location ) {
				if ( in_array( $scope, self::SCOPES, true ) && is_string( $location ) && null !== Location::parse( $location ) ) {
					$storage[ $scope ] = $location;
				}
			}
		}

		$css = array(
			'var'        => '',
			'selectors'  => array(),
			'properties' => array(),
		);
		if ( isset( $definition['css'] ) && is_array( $definition['css'] ) ) {
			$css['var']        = isset( $definition['css']['var'] ) && is_string( $definition['css']['var'] ) && preg_match( '/^--neco-[a-z0-9-]+$/', $definition['css']['var'] ) ? $definition['css']['var'] : '';
			$css['selectors']  = $strings( $definition['css']['selectors'] ?? array() );
			$css['properties'] = $strings( $definition['css']['properties'] ?? array() );
		}

		$search  = isset( $definition['search'] ) && is_array( $definition['search'] ) ? $definition['search'] : array();
		$applies = isset( $definition['appliesTo'] ) && is_array( $definition['appliesTo'] ) ? $definition['appliesTo'] : array();

		$this->definitions[ $id ] = array(
			'id'          => $id,
			'label'       => isset( $definition['label'] ) && is_string( $definition['label'] ) ? $definition['label'] : $id,
			'labelEn'     => isset( $definition['labelEn'] ) && is_string( $definition['labelEn'] ) ? $definition['labelEn'] : '',
			'description' => isset( $definition['description'] ) && is_string( $definition['description'] ) ? $definition['description'] : '',
			'group'       => isset( $definition['group'] ) && is_string( $definition['group'] ) ? $definition['group'] : 'general',
			'level'       => in_array( $definition['level'] ?? '', self::LEVELS, true ) ? $definition['level'] : 'basic',
			'type'        => $type,
			'spec'        => array_intersect_key( $definition, array_flip( array( 'units', 'min', 'max', 'unitRanges', 'options', 'maxLength' ) ) ),
			'default'     => $definition['default'] ?? null,
			'scopes'      => $scopes,
			'responsive'  => ! empty( $definition['responsive'] ),
			'storage'     => $storage,
			'css'         => $css,
			'appliesTo'   => array(
				'blocks' => $strings( $applies['blocks'] ?? array() ),
				'parts'  => $strings( $applies['parts'] ?? array() ),
			),
			'search'      => array(
				'synonyms' => $strings( $search['synonyms'] ?? array() ),
				'cssNames' => $strings( $search['cssNames'] ?? array() ),
			),
			'help'        => isset( $definition['help'] ) && is_string( $definition['help'] ) ? $definition['help'] : '',
			'since'       => isset( $definition['since'] ) && is_string( $definition['since'] ) ? $definition['since'] : '',
			'module'      => isset( $definition['module'] ) && is_string( $definition['module'] ) ? $definition['module'] : 'core',
			'studio'      => self::studio_meta( $definition['studio'] ?? null ),
		);
		return true;
	}

	/**
	 * Where a setting appears in the design studio (design S2 / C6), or null.
	 *
	 * @param mixed $raw Raw "studio" member of a definition.
	 * @return array<string,mixed>|null
	 */
	private static function studio_meta( $raw ): ?array {
		if ( ! is_array( $raw ) || empty( $raw['section'] ) || ! is_string( $raw['section'] ) ) {
			return null;
		}
		$out = array(
			'section' => sanitize_key( $raw['section'] ),
			'control' => isset( $raw['control'] ) && is_string( $raw['control'] ) ? sanitize_key( $raw['control'] ) : 'text',
			'order'   => isset( $raw['order'] ) ? (int) $raw['order'] : 0,
		);
		if ( isset( $raw['slug'] ) && is_string( $raw['slug'] ) ) {
			$out['slug'] = sanitize_key( $raw['slug'] );
		}
		if ( isset( $raw['labels'] ) && is_array( $raw['labels'] ) ) {
			$out['labels'] = array_filter( $raw['labels'], 'is_string' );
		}
		if ( isset( $raw['css'] ) && is_array( $raw['css'] ) ) {
			$css = array();
			if ( isset( $raw['css']['var'] ) && is_string( $raw['css']['var'] ) && preg_match( '/^--[a-z0-9-]+$/', $raw['css']['var'] ) ) {
				$css['var'] = $raw['css']['var'];
			}
			if ( isset( $raw['css']['selector'], $raw['css']['property'] ) && is_string( $raw['css']['selector'] ) && is_string( $raw['css']['property'] ) ) {
				$css['selector'] = $raw['css']['selector'];
				$css['property'] = $raw['css']['property'];
			}
			if ( $css ) {
				$out['css'] = $css;
			}
		}
		return $out;
	}

	/**
	 * Return the entry identified by the supplied key.
	 *
	 * @param string $id Identifier to look up.
	 * @return array<string,mixed>|null
	 */
	public function get( string $id ): ?array {
		return $this->definitions[ $id ] ?? null;
	}

	/**
	 * Return the registered entries.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public function all(): array {
		return $this->definitions;
	}

	/**
	 * Definitions that apply to a block type.
	 *
	 * @param string $block_name Registered block name.
	 * @return array<string,array<string,mixed>>
	 */
	public function for_block( string $block_name ): array {
		return array_filter(
			$this->definitions,
			static fn( array $definition ): bool => in_array( $block_name, $definition['appliesTo']['blocks'], true )
		);
	}

	/**
	 * Server-side search used by REST and tests. The editor builds its own index from all().
	 *
	 * Japanese has no word boundaries, so the query is matched as a whole phrase first and
	 * then by character bigrams; ASCII terms are matched by prefix of each word.
	 *
	 * @param string $query Search query.
	 * @param int    $limit Maximum number of results.
	 * @return array<int,array{id:string,score:float}>
	 */
	public function search( string $query, int $limit = 20 ): array {
		$query = self::normalize( $query );
		if ( '' === $query ) {
			return array();
		}
		$terms   = preg_split( '/\s+/u', $query, -1, PREG_SPLIT_NO_EMPTY );
		$terms   = is_array( $terms ) ? $terms : array( $query );
		$results = array();

		foreach ( $this->definitions as $id => $definition ) {
			$fields = array(
				array( self::normalize( $definition['label'] ), 10.0 ),
				array( self::normalize( $definition['labelEn'] ), 6.0 ),
				array( self::normalize( implode( ' ', $definition['search']['synonyms'] ) ), 7.0 ),
				array( self::normalize( implode( ' ', $definition['search']['cssNames'] ) . ' ' . implode( ' ', $definition['css']['properties'] ) ), 5.0 ),
				array( self::normalize( $definition['description'] ), 2.0 ),
			);
			$score  = 0.0;
			foreach ( $terms as $term ) {
				$best = 0.0;
				foreach ( $fields as [ $text, $weight ] ) {
					if ( '' === $text ) {
						continue;
					}
					if ( false !== mb_strpos( $text, $term ) ) {
						$best = max( $best, $weight );
					} else {
						$best = max( $best, $weight * 0.6 * self::bigram_overlap( $term, $text ) );
					}
				}
				if ( $best < 0.8 ) {
					$score = 0.0;
					break; // Every term must match somewhere.
				}
				$score += $best;
			}
			if ( $score > 0 ) {
				$results[] = array(
					'id'    => $id,
					'score' => round( $score, 3 ),
				);
			}
		}
		usort(
			$results,
			static function ( array $a, array $b ): int {
				$score_order = $b['score'] <=> $a['score'];
				return 0 !== $score_order ? $score_order : strcmp( $a['id'], $b['id'] );
			}
		);
		return array_slice( $results, 0, max( 1, $limit ) );
	}

	/**
	 * Normalize search text, including Japanese kana and whitespace.
	 *
	 * @param string $text Text.
	 */
	private static function normalize( string $text ): string {
		$text = function_exists( 'mb_convert_kana' ) ? mb_convert_kana( $text, 'asKV', 'UTF-8' ) : $text;
		$text = mb_strtolower( $text, 'UTF-8' );
		return trim( (string) preg_replace( '/\s+/u', ' ', $text ) );
	}

	/**
	 * Share of the term's character bigrams found in the text (0..1).
	 *
	 * @param string $term Term.
	 * @param string $text Text.
	 */
	private static function bigram_overlap( string $term, string $text ): float {
		$length = mb_strlen( $term );
		if ( $length < 2 ) {
			return 0.0;
		}
		$hits = 0;
		for ( $i = 0; $i < $length - 1; $i++ ) {
			if ( false !== mb_strpos( $text, mb_substr( $term, $i, 2 ) ) ) {
				++$hits;
			}
		}
		$ratio = $hits / ( $length - 1 );
		return $ratio >= 0.6 ? $ratio : 0.0;
	}
}
