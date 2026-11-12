<?php
/**
 * Resolves the effective value of a setting and where it came from (design §6.2).
 *
 * Layers, lowest to highest priority:
 *   theme (definition default / theme.json) → site → template → page → block
 * Within a layer a device falls back to the next larger one:
 *   mobile → tablet → base
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Settings;

use WPNeco\Core\Security\Sanitizer;

defined( 'ABSPATH' ) || exit;

/**
 * Resolves the effective value of a setting and where it came from (design §6.2).
 */
final class Resolver {

	/** Highest priority first. */
	private const LAYERS = array( 'block', 'page', 'template', 'site' );

	/**
	 * Registry.
	 *
	 * @var Registry
	 */
	private Registry $registry;
	/**
	 * Store.
	 *
	 * @var Store
	 */
	private Store $store;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param Registry $registry Settings registry.
	 * @param Store    $store Settings storage.
	 */
	public function __construct( Registry $registry, Store $store ) {
		$this->registry = $registry;
		$this->store    = $store;
	}

	/**
	 * Resolve a setting through its configured inheritance layers.
	 *
	 * @param string       $id Identifier to look up.
	 * @param Context|null $context Setting resolution context.
	 * @return array{value:mixed,layer:string,device:string,source:array<string,mixed>,overridden:array<int,array{layer:string,device:string,value:mixed}>}|null
	 *         Null when the setting is unknown.
	 */
	public function resolve( string $id, ?Context $context = null ): ?array {
		$definition = $this->registry->get( $id );
		if ( null === $definition ) {
			return null;
		}
		$context = $context ?? new Context();

		$candidates = array();
		foreach ( self::LAYERS as $layer ) {
			if ( ! in_array( $layer, $definition['scopes'], true ) ) {
				continue;
			}
			$raw = $this->read_layer( $definition, $layer, $context );
			if ( null === $raw ) {
				continue;
			}
			$picked = $this->pick_device( $definition, $raw, $context->device );
			if ( null !== $picked ) {
				$candidates[] = array(
					'layer'  => $layer,
					'device' => $picked['device'],
					'value'  => $picked['value'],
				);
			}
		}
		// The theme layer always provides the final fallback: theme.json when the setting maps to it,
		// otherwise the default from the definition.
		$theme_value  = $this->store->read_theme( $id );
		$theme_value  = null === $theme_value ? null : Sanitizer::sanitize( $definition['type'], $theme_value, $definition['spec'] );
		$candidates[] = array(
			'layer'  => 'theme',
			'device' => 'base',
			'value'  => null !== $theme_value ? $theme_value : $definition['default'],
		);

		$winner = array_shift( $candidates );
		return array(
			'value'      => $winner['value'],
			'layer'      => $winner['layer'],
			'device'     => $winner['device'],
			'source'     => array_filter(
				array(
					'settingId'  => $id,
					'postId'     => 'page' === $winner['layer'] ? $context->post_id : 0,
					'templateId' => 'template' === $winner['layer'] ? $context->template_id : '',
					'necoId'     => 'block' === $winner['layer'] ? $context->neco_id : '',
				)
			),
			'overridden' => $candidates,
		);
	}

	/**
	 * Read one setting from the requested inheritance layer.
	 *
	 * @param array<string,mixed> $definition Setting definition.
	 * @param string              $layer Settings inheritance layer.
	 * @param Context             $context Setting resolution context.
	 * @return mixed|null
	 */
	private function read_layer( array $definition, string $layer, Context $context ) {
		$location = isset( $definition['storage'][ $layer ] ) ? Location::parse( $definition['storage'][ $layer ] ) : null;
		if ( null === $location ) {
			return null;
		}
		if ( 'blockAttr' === $location->kind ) {
			$attrs = 'template' === $layer ? $context->template_attrs : $context->block_attrs;
			if ( 'block' === $layer && '*' !== $location->target && '' !== $context->block_name && $location->target !== $context->block_name ) {
				return null;
			}
			return Location::dig( $attrs, $location->path );
		}
		return $this->store->read( $definition['id'], $layer, $context->post_id, $context->template_id );
	}

	/**
	 * Select a device override with the base value as fallback.
	 *
	 * @param array<string,mixed> $definition Setting definition.
	 * @param mixed               $raw Untrusted input value.
	 * @param string              $device Device breakpoint.
	 * @return array{device:string,value:mixed}|null
	 */
	private function pick_device( array $definition, $raw, string $device ): ?array {
		$is_device_map = is_array( $raw ) && array_intersect( array_keys( $raw ), Sanitizer::DEVICES );
		if ( ! $definition['responsive'] || ! $is_device_map ) {
			$value = Sanitizer::sanitize( $definition['type'], $raw, $definition['spec'] );
			return null === $value ? null : array(
				'device' => 'base',
				'value'  => $value,
			);
		}
		$order = array(
			'mobile' => array( 'mobile', 'tablet', 'base' ),
			'tablet' => array( 'tablet', 'base' ),
			'base'   => array( 'base' ),
		);
		foreach ( $order[ $device ] as $candidate ) {
			if ( array_key_exists( $candidate, $raw ) ) {
				$value = Sanitizer::sanitize( $definition['type'], $raw[ $candidate ], $definition['spec'] );
				if ( null !== $value ) {
					return array(
						'device' => $candidate,
						'value'  => $value,
					);
				}
			}
		}
		return null;
	}
}
