<?php
/**
 * WP-NECO capabilities and their default role assignment (design §10.2).
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Security;

defined( 'ABSPATH' ) || exit;

/**
 * WP-NECO capabilities and their default role assignment (design §10.2).
 */
final class Caps {

	public const OPTION_GRANTED = 'neco_caps_version';
	public const VERSION        = 4;

	/**
	 * Capability => roles that receive it by default.
	 *
	 * @return array<string,string[]>
	 */
	public static function defaults(): array {
		return array(
			'neco_manage_settings'  => array( 'administrator' ),
			'neco_edit_site_design' => array( 'administrator' ),
			'neco_edit_custom_css'  => array( 'administrator' ),
			'neco_manage_presets'   => array( 'administrator', 'editor' ),
			'neco_edit_effects'     => array( 'administrator', 'editor', 'author', 'contributor' ),
			'neco_manage_fonts'     => array( 'administrator' ),
			'neco_manage_ads'       => array( 'administrator' ),
			'neco_place_ads'        => array( 'administrator', 'editor' ),
			'neco_translate'        => array( 'administrator', 'editor', 'author' ),
			'neco_translate_bulk'   => array( 'administrator', 'editor' ),
			'neco_use_assist'       => array( 'administrator', 'editor' ),
			'neco_manage_assist'    => array( 'administrator' ),
			'neco_send_feedback'    => array( 'administrator' ),
			'neco_manage_spam'      => array( 'administrator' ),
			'neco_manage_seo'       => array( 'administrator' ),
			'neco_insert_code'      => array( 'administrator' ),
		);
	}

	/**
	 * Return translated labels for the custom capabilities.
	 *
	 * @return array<string,string> Capability => Japanese label.
	 */
	public static function labels(): array {
		return array(
			'neco_manage_settings'  => __( 'サイト設定・モジュールの管理', 'wp-neco' ),
			'neco_edit_site_design' => __( 'サイト全体のデザイン・ヘッダー設定', 'wp-neco' ),
			'neco_edit_custom_css'  => __( 'ページ・要素CSSの編集', 'wp-neco' ),
			'neco_manage_presets'   => __( 'プリセットの作成・共有', 'wp-neco' ),
			'neco_edit_effects'     => __( 'ブロックへのエフェクト付与', 'wp-neco' ),
			'neco_manage_fonts'     => __( 'フォントの管理', 'wp-neco' ),
			'neco_manage_ads'       => __( '広告コードの登録', 'wp-neco' ),
			'neco_place_ads'        => __( '広告枠の配置', 'wp-neco' ),
			'neco_translate'        => __( '記事の翻訳', 'wp-neco' ),
			'neco_translate_bulk'   => __( '一括翻訳', 'wp-neco' ),
			'neco_use_assist'       => __( 'AIアシストの利用', 'wp-neco' ),
			'neco_manage_assist'    => __( 'AI接続の設定', 'wp-neco' ),
			'neco_send_feedback'    => __( '不具合報告の送信', 'wp-neco' ),
			'neco_manage_spam'      => __( 'スパム対策の設定', 'wp-neco' ),
			'neco_manage_seo'       => __( 'SEO（検索・SNS向けの情報）の設定', 'wp-neco' ),
			'neco_insert_code'      => __( '計測・確認用コードの挿入', 'wp-neco' ),
		);
	}

	/**
	 * Attach WordPress hooks.
	 */
	public function hooks(): void {
		add_filter( 'map_meta_cap', array( $this, 'map_meta_cap' ), 10, 3 );
		add_action( 'admin_init', array( $this, 'maybe_grant' ) );
	}

	/**
	 * Grant defaults once per capability-set version (new capabilities added by updates).
	 */
	public function maybe_grant(): void {
		if ( (int) get_option( self::OPTION_GRANTED, 0 ) < self::VERSION ) {
			$this->grant_defaults();
		}
	}

	/**
	 * Assign the declared default capabilities to existing roles.
	 */
	public function grant_defaults(): void {
		foreach ( self::defaults() as $cap => $roles ) {
			foreach ( $roles as $role_name ) {
				$role = get_role( $role_name );
				if ( $role && ! $role->has_cap( $cap ) ) {
					$role->add_cap( $cap );
				}
			}
		}
		// Version 3: core edit-context access for the content-only client editor.
		ClientEditor::install();
		update_option( self::OPTION_GRANTED, self::VERSION, true );
	}

	/**
	 * Registering ad code or head / body code ships script to every visitor, so it additionally
	 * requires unfiltered_html (on multisite that means super admins only).
	 *
	 * @param string[] $caps Primitive capabilities required.
	 * @param string   $cap Capability being checked.
	 * @param int      $user_id User id.
	 * @return string[]
	 */
	public function map_meta_cap( array $caps, string $cap, int $user_id ): array {
		if ( 'neco_manage_ads' === $cap || 'neco_insert_code' === $cap ) {
			$caps[] = 'unfiltered_html';
			if ( is_multisite() && ! is_super_admin( $user_id ) ) {
				$caps[] = 'do_not_allow';
			}
		}
		return $caps;
	}

	/**
	 * Check the current user’s capability with optional object arguments.
	 *
	 * @param string $cap Cap.
	 * @param mixed  ...$args Arguments for this operation.
	 */
	public static function can( string $cap, ...$args ): bool {
		return current_user_can( $cap, ...$args );
	}
}
