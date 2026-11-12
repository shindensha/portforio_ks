<?php
/**
 * Abilities API (WordPress 6.9+) for Assist (design §7.7.1 ToolRegistry). Read-only tools an
 * AI client can call with the user's permissions:
 * - neco/search-settings: settings of the registry matching words, with the current site value;
 * - neco/list-presets: presets usable on a block;
 * - neco/propose-changes: checks a change proposal (§7.7.2) and returns which changes are
 *   allowed. It never applies anything — applying happens in the editor after the user agrees.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Assist;

use WPNeco\Modules\Studio\Presets;
use WPNeco\Plugin;

defined( 'ABSPATH' ) || exit;

/**
 * Ability registration.
 */
final class Abilities {

	/**
	 * Hooks (only when the Abilities API exists).
	 */
	public static function hooks(): void {
		add_action( 'wp_abilities_api_categories_init', array( self::class, 'category' ) );
		add_action( 'wp_abilities_api_init', array( self::class, 'register' ) );
	}

	/**
	 * Category.
	 */
	public static function category(): void {
		if ( function_exists( 'wp_register_ability_category' ) ) {
			wp_register_ability_category(
				'wp-neco',
				array(
					'label'       => __( 'WP-NECO', 'wp-neco' ),
					'description' => __( 'WP-NECO の設定・プリセット・変更案の確認', 'wp-neco' ),
				)
			);
		}
	}

	/**
	 * Abilities.
	 */
	public static function register(): void {
		if ( ! function_exists( 'wp_register_ability' ) ) {
			return;
		}
		$can = static fn(): bool => current_user_can( 'neco_use_assist' );
		wp_register_ability(
			'neco/search-settings',
			array(
				'label'               => __( 'WP-NECO の設定を探す', 'wp-neco' ),
				'description'         => __( '言葉に合う WP-NECO の設定と、サイト全体の現在値を返します。', 'wp-neco' ),
				'category'            => 'wp-neco',
				'input_schema'        => array(
					'type'       => 'object',
					'properties' => array( 'query' => array( 'type' => 'string' ) ),
					'required'   => array( 'query' ),
				),
				'execute_callback'    => array( self::class, 'search_settings' ),
				'permission_callback' => $can,
				'meta'                => array( 'annotations' => array( 'readonly' => true ) ),
			)
		);
		wp_register_ability(
			'neco/list-presets',
			array(
				'label'               => __( 'WP-NECO のプリセット一覧', 'wp-neco' ),
				'description'         => __( 'ブロックに使えるプリセットの名前・分類・説明を返します。', 'wp-neco' ),
				'category'            => 'wp-neco',
				'input_schema'        => array(
					'type'       => 'object',
					'properties' => array( 'block' => array( 'type' => 'string' ) ),
				),
				'execute_callback'    => array( self::class, 'list_presets' ),
				'permission_callback' => $can,
				'meta'                => array( 'annotations' => array( 'readonly' => true ) ),
			)
		);
		wp_register_ability(
			'neco/propose-changes',
			array(
				'label'               => __( 'WP-NECO の変更案を確認', 'wp-neco' ),
				'description'         => __( '変更案（見た目の設定・動き）のうち、適用できるものとできないものを返します。適用はしません。', 'wp-neco' ),
				'category'            => 'wp-neco',
				'input_schema'        => array(
					'type'       => 'object',
					'properties' => array(
						'changes' => array(
							'type'  => 'array',
							'items' => array( 'type' => 'object' ),
						),
					),
					'required'   => array( 'changes' ),
				),
				'execute_callback'    => array( self::class, 'propose_changes' ),
				'permission_callback' => $can,
				'meta'                => array( 'annotations' => array( 'readonly' => true ) ),
			)
		);
	}

	/**
	 * Search settings.
	 *
	 * @param array<string,mixed> $input Input.
	 * @return array<int,array<string,mixed>>
	 */
	public static function search_settings( array $input ): array {
		$parts = preg_split( '/[\s、。,]+/u', mb_strtolower( (string) ( $input['query'] ?? '' ) ) );
		$words = array_filter( is_array( $parts ) ? $parts : array() );
		$out   = array();
		foreach ( Plugin::instance()->registry()->all() as $id => $def ) {
			$hay   = mb_strtolower( implode( ' ', array( $def['label'] ?? '', $def['labelEn'] ?? '', $def['description'] ?? '', implode( ' ', (array) ( $def['search']['synonyms'] ?? array() ) ) ) ) );
			$score = 0;
			foreach ( $words as $word ) {
				$score += false !== mb_strpos( $hay, $word ) ? 1 : 0;
			}
			if ( $score ) {
				$resolved = in_array( 'site', (array) ( $def['scopes'] ?? array() ), true ) ? Plugin::instance()->resolver()->resolve( $id ) : null;
				$out[]    = array(
					'id'          => $id,
					'label'       => $def['label'] ?? $id,
					'description' => $def['description'] ?? '',
					'scopes'      => $def['scopes'] ?? array(),
					'value'       => $resolved['value'] ?? null,
					'layer'       => $resolved['layer'] ?? null,
					'score'       => $score,
				);
			}
		}
		usort( $out, static fn( $a, $b ): int => $b['score'] <=> $a['score'] );
		return array_slice( $out, 0, 10 );
	}

	/**
	 * Presets for a block.
	 *
	 * @param array<string,mixed> $input Input.
	 * @return array<int,array<string,mixed>>
	 */
	public static function list_presets( array $input ): array {
		$block = (string) ( $input['block'] ?? '' );
		$list  = array_filter(
			Presets::bundled(),
			static fn( array $p ): bool => '' === $block || in_array( '*', $p['targets'], true ) || in_array( $block, $p['targets'], true )
		);
		return array_values(
			array_map(
				static fn( array $p ): array => array(
					'id'          => $p['id'],
					'name'        => $p['name'],
					'category'    => $p['category'],
					'description' => $p['description'],
					'parts'       => $p['parts'],
				),
				$list
			)
		);
	}

	/**
	 * Check a change proposal (same rules as the editor's ChangeApplier).
	 *
	 * @param array<string,mixed> $input Input.
	 * @return array<int,array<string,mixed>>
	 */
	public static function propose_changes( array $input ): array {
		$effects = Plugin::instance()->modules()->is_enabled( 'motion' ) ? array_column( ( new \WPNeco\Modules\Motion\EffectRegistry( NECO_DIR . 'data/effects/' ) )->all(), 'status', 'id' ) : array();
		$out     = array();
		foreach ( array_slice( (array) ( $input['changes'] ?? array() ), 0, 30 ) as $change ) {
			$change = is_array( $change ) ? $change : array();
			$ok     = false;
			$reason = '';
			if ( isset( $change['effect']['add']['effect'] ) ) {
				$id     = (string) $change['effect']['add']['effect'];
				$ok     = 'ready' === ( $effects[ $id ] ?? '' ) && (bool) preg_match( '/^(reveal|loop|hover|scroll)\./', $id );
				$reason = $ok ? '' : __( 'この動きは使えません。', 'wp-neco' );
			} else {
				$attr   = (string) ( $change['attr'] ?? '' );
				$value  = $change['value'] ?? null;
				$ok     = ( (bool) preg_match( '/^style\.(color|spacing|border|typography|shadow|dimensions)(\.[A-Za-z]+){0,3}$/', $attr ) || in_array( $attr, array( 'textAlign', 'align' ), true ) )
					&& ( is_scalar( $value ) && ! preg_match( '/[<>{};\\\\]|url\s*\(|expression|javascript:/i', (string) $value ) );
				$reason = $ok ? '' : __( '変更できない項目か、値が正しくありません。', 'wp-neco' );
			}
			$out[] = array(
				'change' => $change,
				'ok'     => $ok,
				'reason' => $reason,
			);
		}
		return $out;
	}
}
