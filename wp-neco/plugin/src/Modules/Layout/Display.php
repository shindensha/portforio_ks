<?php
/**
 * Page-level display switches (F11, design §7.8.3) and header behaviour (§7.8.5).
 *
 * - Header / footer template parts are not rendered at all when hidden.
 * - Logo, site title and navigation inside the header part can be hidden on their own.
 * - The page's own title can be hidden (titles inside query loops are untouched).
 * - The header part's top-level group carries necoHeader (sticky, shrink, transparent,
 *   hide on scroll); the page can force the transparent header on or off.
 *
 * Resolution: page (_neco_page.display) → template default (neco_templates[slug].display)
 * → site default (neco_site.display) → show.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Layout;

use WPNeco\Core\Assets\AssetManager;
use WPNeco\Core\Security\Sanitizer;
use WPNeco\Core\Settings\Context;
use WPNeco\Core\Settings\Resolver;
use WP_HTML_Tag_Processor;

defined( 'ABSPATH' ) || exit;

/**
 * Page-level display switches (F11, design §7.8.3) and header behaviour (§7.8.5).
 */
final class Display {

	/**
	 * Resolver.
	 *
	 * @var Resolver
	 */
	private Resolver $resolver;
	/**
	 * Assets.
	 *
	 * @var AssetManager
	 */
	private AssetManager $assets;

	/**
	 * Stack.
	 *
	 * @var string[] Stack of block names being rendered (with template part areas).
	 */
	private array $stack = array();

	/**
	 * Areas.
	 *
	 * @var array<string,string> Template part id => area.
	 */
	private array $areas = array();

	/**
	 * Switches.
	 *
	 * @var array<string,string>|null Resolved switches for the current request.
	 */
	private ?array $switches = null;

	/**
	 * Initialize the dependencies and stored context.
	 *
	 * @param Resolver     $resolver Settings resolver.
	 * @param AssetManager $assets Asset manager.
	 */
	public function __construct( Resolver $resolver, AssetManager $assets ) {
		$this->resolver = $resolver;
		$this->assets   = $assets;
	}

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_filter( 'pre_render_block', array( $this, 'skip_parts' ), 10, 2 );
		add_filter( 'render_block_data', array( $this, 'enter' ), 10, 1 );
		add_filter( 'render_block', array( $this, 'leave' ), 5, 2 );
		add_filter( 'body_class', array( $this, 'body_class' ) );
	}

	/**
	 * Effective switches for the current request.
	 *
	 * @return array<string,string> key => show|hide (transparentHeader => on|off|inherit)
	 */
	public function switches(): array {
		if ( null !== $this->switches ) {
			return $this->switches;
		}
		$post_id = is_singular() ? (int) get_queried_object_id() : 0;
		$context = new Context(
			array(
				'post_id'     => $post_id,
				'template_id' => self::current_template(),
			)
		);
		$out     = array();
		foreach ( array( 'header', 'logo', 'nav', 'footer', 'title', 'transparentHeader' ) as $key ) {
			$resolved    = $this->resolver->resolve( 'page.display.' . $key, $context );
			$value       = is_array( $resolved ) ? (string) $resolved['value'] : 'inherit';
			$out[ $key ] = 'transparentHeader' === $key ? $value : ( 'hide' === $value ? 'hide' : 'show' );
		}
		// Before the template is known (early hooks), do not keep the result: the template layer is missing.
		if ( '' !== $context->template_id ) {
			$this->switches = $out;
		}
		return $out;
	}

	/**
	 * Id of the block template rendering this request ("theme//slug"), or "" before it is known.
	 */
	public static function current_template(): string {
		global $_wp_current_template_id;
		return is_string( $_wp_current_template_id ) ? $_wp_current_template_id : '';
	}

	/**
	 * Reset between requests (tests render several pages in one process).
	 */
	public function reset(): void {
		$this->switches = null;
		$this->stack    = array();
	}

	/**
	 * Hidden header/footer parts are skipped before anything inside them renders.
	 *
	 * @param string|null         $pre Short-circuit value.
	 * @param array<string,mixed> $block Parsed block.
	 * @return string|null
	 */
	public function skip_parts( $pre, array $block ) {
		if ( null !== $pre || 'core/template-part' !== ( $block['blockName'] ?? '' ) ) {
			return $pre;
		}
		$area     = $this->area( $block['attrs'] ?? array() );
		$switches = $this->switches();
		if ( ( 'header' === $area && 'hide' === $switches['header'] ) || ( 'footer' === $area && 'hide' === $switches['footer'] ) ) {
			return '';
		}
		return $pre;
	}

	/**
	 * Track the block currently being rendered.
	 *
	 * @param array<string,mixed> $block Block being processed.
	 * @return array<string,mixed>
	 */
	public function enter( array $block ): array {
		$name = (string) ( $block['blockName'] ?? '' );
		if ( 'core/template-part' === $name ) {
			$name .= ':' . $this->area( $block['attrs'] ?? array() );
		}
		$this->stack[] = $name;
		return $block;
	}

	/**
	 * Restore the parent block rendering context.
	 *
	 * @param string              $html Rendered HTML.
	 * @param array<string,mixed> $block Block being processed.
	 */
	public function leave( string $html, array $block ): string {
		$name = (string) ( $block['blockName'] ?? '' );
		// Some blocks render children without the render_block_data filter (for example the
		// Navigation block's page-list fallback). Only pop what was pushed for this block.
		$top = end( $this->stack );
		if ( false !== $top && explode( ':', $top, 2 )[0] === $name ) {
			array_pop( $this->stack );
		}

		switch ( $name ) {
			case 'core/site-logo':
			case 'core/site-title':
				return ( $this->inside( 'core/template-part:header' ) && 'hide' === $this->switches()['logo'] ) ? '' : $html;
			case 'core/navigation':
				return ( $this->inside( 'core/template-part:header' ) && 'hide' === $this->switches()['nav'] ) ? '' : $html;
			case 'core/post-title':
				if ( 'hide' === $this->switches()['title'] && ! $this->inside( 'core/query' ) && ! $this->inside( 'core/post-template' ) && ! $this->inside( 'core/template-part:header' ) ) {
					return '';
				}
				return $html;
			case 'core/group':
				return isset( $block['attrs']['necoHeader'] ) || $this->inside( 'core/template-part:header' )
					? $this->header_group( $html, $block )
					: $html;
		}
		return $html;
	}

	/**
	 * Adds header behaviour classes to the header part's top-level group.
	 *
	 * @param string              $html Rendered HTML.
	 * @param array<string,mixed> $block Block being processed.
	 */
	private function header_group( string $html, array $block ): string {
		$settings = self::header_settings( $block['attrs']['necoHeader'] ?? null );
		$page     = $this->switches()['transparentHeader'];
		if ( 'on' === $page ) {
			$settings['transparent'] = true;
		} elseif ( 'off' === $page ) {
			$settings['transparent'] = false;
		}
		// Only the outermost group of the header part (its parent is the part), never nested groups.
		$is_top = 'core/template-part:header' === end( $this->stack );
		if ( ! $is_top || ! array_filter( $settings ) ) {
			return $html;
		}

		$processor = new WP_HTML_Tag_Processor( $html );
		if ( ! $processor->next_tag() ) {
			return $html;
		}
		$processor->add_class( 'neco-header' );
		$modes = array();
		foreach ( array( 'sticky', 'shrink', 'transparent' ) as $flag ) {
			if ( ! empty( $settings[ $flag ] ) ) {
				$processor->add_class( 'neco-header--' . $flag );
				$modes[] = $flag;
			}
		}
		if ( $settings['hideOnScroll'] ) {
			$processor->add_class( 'neco-header--hide-on-scroll' );
			$modes[] = 'hide-' . $settings['hideOnScroll'];
		}
		$processor->set_attribute( 'data-neco-header', implode( ' ', $modes ) );
		$this->assets->use( 'layout:header' );
		return $processor->get_updated_html();
	}

	/**
	 * Resolve header settings in the current rendering context.
	 *
	 * @param mixed $raw Untrusted input value.
	 * @return array{sticky:bool,shrink:bool,transparent:bool,hideOnScroll:string}
	 */
	public static function header_settings( $raw ): array {
		$raw = is_array( $raw ) ? $raw : array();
		return array(
			'sticky'       => (bool) Sanitizer::boolean( $raw['sticky'] ?? false ),
			'shrink'       => (bool) Sanitizer::boolean( $raw['shrink'] ?? false ),
			'transparent'  => (bool) Sanitizer::boolean( $raw['transparent'] ?? false ),
			'hideOnScroll' => (string) ( Sanitizer::enum( $raw['hideOnScroll'] ?? '', array( 'mobile', 'all' ) ) ?? '' ),
		);
	}

	/**
	 * Add body classes for the active display settings.
	 *
	 * @param string[] $classes Classes.
	 * @return string[]
	 */
	public function body_class( array $classes ): array {
		$switches = $this->switches();
		if ( 'hide' === $switches['header'] ) {
			$classes[] = 'neco-no-header';
		}
		if ( 'on' === $switches['transparentHeader'] ) {
			$classes[] = 'neco-transparent-header';
		}
		return $classes;
	}

	/**
	 * Check whether a post occurs within the selected hierarchy.
	 *
	 * @param string $name Registered name.
	 */
	private function inside( string $name ): bool {
		return in_array( $name, $this->stack, true );
	}

	/**
	 * Area of a template part block: from its attributes, or from the stored template part.
	 *
	 * @param array<string,mixed> $attrs Block attributes.
	 */
	private function area( array $attrs ): string {
		if ( ! empty( $attrs['area'] ) && is_string( $attrs['area'] ) ) {
			return $attrs['area'];
		}
		$slug = isset( $attrs['slug'] ) && is_string( $attrs['slug'] ) ? $attrs['slug'] : '';
		if ( '' === $slug ) {
			return '';
		}
		$theme = isset( $attrs['theme'] ) && is_string( $attrs['theme'] ) ? $attrs['theme'] : get_stylesheet();
		$id    = $theme . '//' . $slug;
		if ( ! isset( $this->areas[ $id ] ) ) {
			$part               = get_block_template( $id, 'wp_template_part' );
			$this->areas[ $id ] = $part && is_string( $part->area ) ? $part->area : '';
		}
		return $this->areas[ $id ];
	}
}
