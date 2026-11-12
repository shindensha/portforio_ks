<?php
/**
 * Effect dictionary (design §7.2.2). Reads data/effects/*.json.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Motion;

defined( 'ABSPATH' ) || exit;

/**
 * Effect dictionary (design §7.2.2). Reads data/effects/*.json.
 */
final class EffectRegistry {

	public const LAYERS   = array( 'static', 'interact', 'anim' );
	public const STATUSES = array( 'planned', 'ready', 'core', 'site' );

	/**
	 * Dir.
	 *
	 * @var string
	 */
	private string $dir;

	/**
	 * Effects.
	 *
	 * @var array<string,array<string,mixed>>|null
	 */
	private ?array $effects = null;

	/**
	 * Easings.
	 *
	 * @var array<int,array{id:string,label:string,css:string}>|null
	 */
	private ?array $easings = null;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param string $dir Local directory path.
	 */
	public function __construct( string $dir ) {
		$this->dir = trailingslashit( $dir );
	}

	/**
	 * Return the registered entries.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public function all(): array {
		if ( null !== $this->effects ) {
			return $this->effects;
		}
		$this->effects = array();
		$files         = glob( $this->dir . '*.json' );
		foreach ( is_array( $files ) ? $files : array() as $file ) {
			if ( '_' === basename( $file )[0] ) {
				continue;
			}
			$data = json_decode( (string) file_get_contents( $file ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
			if ( ! is_array( $data ) || empty( $data['effects'] ) || ! is_array( $data['effects'] ) ) {
				continue;
			}
			foreach ( $data['effects'] as $effect ) {
				$clean = $this->normalize( $effect );
				if ( null !== $clean ) {
					$this->effects[ $clean['id'] ] = $clean;
				}
			}
		}

		/**
		 * Filters the effect dictionary.
		 *
		 * @param array<string,array<string,mixed>> $effects Effects keyed by id.
		 */
		// phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores -- Preserve the public slash-namespaced hook API.
		$this->effects = (array) apply_filters( 'neco/motion/effects', $this->effects );
		return $this->effects;
	}

	/**
	 * Return the entry identified by the supplied key.
	 *
	 * @param string $id Identifier to look up.
	 * @return array<string,mixed>|null
	 */
	public function get( string $id ): ?array {
		return $this->all()[ $id ] ?? null;
	}

	/**
	 * Return the supported motion easing definitions.
	 *
	 * @return array<int,array{id:string,label:string,css:string}>
	 */
	public function easings(): array {
		if ( null !== $this->easings ) {
			return $this->easings;
		}
		$this->easings = array();
		$file          = $this->dir . '_easings.json';
		if ( is_readable( $file ) ) {
			$data = json_decode( (string) file_get_contents( $file ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
			foreach ( is_array( $data ) && isset( $data['easings'] ) && is_array( $data['easings'] ) ? $data['easings'] : array() as $easing ) {
				if ( is_array( $easing ) && isset( $easing['id'], $easing['label'], $easing['css'] ) ) {
					$this->easings[] = array(
						'id'    => (string) $easing['id'],
						'label' => (string) $easing['label'],
						'css'   => (string) $easing['css'],
					);
				}
			}
		}
		return $this->easings;
	}

	/**
	 * Normalize and validate the supplied values.
	 *
	 * @param mixed $effect Effect definition.
	 * @return array<string,mixed>|null
	 */
	private function normalize( $effect ): ?array {
		if ( ! is_array( $effect ) || empty( $effect['id'] ) || ! is_string( $effect['id'] ) ) {
			return null;
		}
		if ( ! preg_match( '/^[a-z][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/', $effect['id'] ) ) {
			return null;
		}
		$layer = $effect['layer'] ?? '';
		if ( ! in_array( $layer, self::LAYERS, true ) ) {
			return null;
		}
		$strings = static fn( $value ): array => is_array( $value ) ? array_values( array_filter( $value, 'is_string' ) ) : array();

		return array(
			'id'            => $effect['id'],
			'layer'         => $layer,
			'label'         => isset( $effect['label'] ) && is_string( $effect['label'] ) ? $effect['label'] : $effect['id'],
			'labelExit'     => isset( $effect['labelExit'] ) && is_string( $effect['labelExit'] ) ? $effect['labelExit'] : '',
			'category'      => isset( $effect['category'] ) && is_string( $effect['category'] ) ? $effect['category'] : '',
			'triggers'      => $strings( $effect['triggers'] ?? array() ),
			'targets'       => $strings( $effect['targets'] ?? array( '*' ) ),
			'params'        => isset( $effect['params'] ) && is_array( $effect['params'] ) ? $effect['params'] : array(),
			'reducedMotion' => in_array( $effect['reducedMotion'] ?? '', array( 'none', 'fade-only', 'static' ), true ) ? $effect['reducedMotion'] : 'static',
			'cost'          => isset( $effect['cost'] ) ? max( 0, min( 5, (int) $effect['cost'] ) ) : 1,
			'status'        => in_array( $effect['status'] ?? '', self::STATUSES, true ) ? $effect['status'] : 'planned',
			'flags'         => $strings( $effect['flags'] ?? array() ),
			'source'        => isset( $effect['source'] ) && is_string( $effect['source'] ) ? $effect['source'] : '',
		);
	}
}
