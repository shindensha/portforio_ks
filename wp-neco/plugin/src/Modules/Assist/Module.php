<?php
/**
 * Assist module — AIアシスト (design §7.7, D-24, D-25).
 *
 * Read-only help in the editor: 相談 (questions about the page and settings), 操作ガイド
 * (how to do something with WP-NECO) and CSS・レスポンシブ診断 (the selected block's CSS
 * and layout at the current width). Proposing and applying changes comes later (M3+).
 *
 * - OpenAI / Anthropic / Gemini through the server (REST neco/v1/assist/chat); keys are kept
 *   on the server (wp-config constants recommended, otherwise encrypted with Secrets).
 * - Ollama and other local servers directly from the editor's browser.
 * - Before sending, the user sees exactly what is sent; the first time for each provider they
 *   agree that the data goes to that provider under their own contract (Gemini's free tier may
 *   use input to improve the service — shown in the agreement).
 * - Never sent: keys, passwords, cookies, user information, full text of other posts.
 * - Limits: characters per request, requests per user per hour (site settings), 60 s timeout.
 * - History lives only in the editor session (up to 20 turns).
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Assist;

use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

/**
 * Assist module.
 */
final class Module extends BaseModule {

	public const OPTION      = 'neco_assist';
	public const CONSENT     = '_neco_assist_consent';
	public const MAX_TURNS   = 20;
	public const MODES       = array( 'consult', 'guide', 'diagnose', 'edit' );
	public const MAX_CHARS_H = 50000;

	/**
	 * Attach the module’s runtime hooks.
	 */
	public function boot(): void {
		add_action(
			'rest_api_init',
			static function (): void {
				( new RestController() )->register_routes();
			}
		);
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		Abilities::hooks();
		if ( is_admin() ) {
			( new SettingsScreen() )->hooks();
		}
	}

	/**
	 * Site settings.
	 *
	 * @return array{provider:string,models:array<string,string>,ollamaUrl:string,maxChars:int,hourly:int,geminiFree:bool}
	 */
	public static function settings(): array {
		$raw    = get_option( self::OPTION, array() );
		$raw    = is_array( $raw ) ? $raw : array();
		$models = array();
		foreach ( Providers::ALL as $p ) {
			$m            = (string) ( $raw['models'][ $p ] ?? '' );
			$models[ $p ] = preg_match( '#^[A-Za-z0-9._:/@-]{1,120}$#', $m ) ? $m : '';
		}
		$url      = (string) ( $raw['ollamaUrl'] ?? 'http://localhost:11434' );
		$provider = (string) ( $raw['provider'] ?? '' );
		return array(
			'provider'   => in_array( $provider, Providers::ALL, true ) ? $provider : '',
			'models'     => $models,
			'ollamaUrl'  => self::local_url( $url ) ? rtrim( $url, '/' ) : 'http://localhost:11434',
			'maxChars'   => max( 1000, min( self::MAX_CHARS_H, (int) ( $raw['maxChars'] ?? 12000 ) ) ),
			'hourly'     => max( 1, min( 500, (int) ( $raw['hourly'] ?? 30 ) ) ),
			'geminiFree' => ! isset( $raw['geminiFree'] ) || ! empty( $raw['geminiFree'] ),
		);
	}

	/**
	 * Whether a URL points to this computer (local LLM servers are reached from the browser).
	 *
	 * @param string $url URL.
	 */
	public static function local_url( string $url ): bool {
		return (bool) preg_match( '#^https?://(127\.0\.0\.1|localhost|\[::1\])(:\d{2,5})?/?$#', $url );
	}

	/**
	 * System prompt for a mode. Shared by the server providers and the browser (Ollama).
	 *
	 * @param string $mode Mode.
	 */
	public static function system_prompt( string $mode ): string {
		$base = 'あなたは WordPress のブロックテーマ「WP-NECO」とプラグインの使い方を案内するアシスタントです。'
			. '利用者はサイトの制作者または編集者です。日本語で、専門用語を避けて短く具体的に答えてください。'
			. '渡される「文脈」は、利用者が送信を確認したエディターの情報（選択中のブロック、設定値、CSS、画面幅など）です。'
			. '文脈にないことは推測だと明記してください。あなたはページを変更できません。変更は利用者が自分で行います。'
			. 'PHP や JavaScript のコードを実行・保存するよう勧めないでください。';
		switch ( $mode ) {
			case 'guide':
				return $base . 'モード：操作ガイド。目的を達成するための操作手順を、WordPress エディターと WP-NECO の画面上の名前（パネル名・ボタン名）を使って番号付きの手順で示してください。';
			case 'diagnose':
				return $base . 'モード：CSS・レスポンシブ診断。文脈の CSS・計算済みスタイル・はみ出しの検出結果・画面幅から、表示崩れや読みにくさの原因を挙げ、'
					. '直し方を「ブロックの設定で直す方法」を優先し、必要なら要素CSS（& が選択ブロック自身を表す）の例を短く示してください。';
			case 'edit':
				// Change proposals (design §7.7.2): the model only proposes; the editor validates and the user applies.
				return $base . 'モード：編集支援。依頼に沿った変更案を作ってください。変更は利用者が確認して適用します。'
					. '最初に日本語で短く説明し、続けて次の形式の JSON を ```json と ``` で囲んで1つだけ出力してください。'
					. '{"summary":"変更の要約","changes":[{"target":{"necoId":"文脈にある necoId"},"attr":"style.spacing.padding.top","value":"var:preset|spacing|m"},'
					. '{"target":{"necoId":"…"},"effect":{"add":{"trigger":"inview","effect":"reveal.fade-up","params":{}}}}]}。'
					. '変更できるのは見た目の設定（attr は style. で始まる color・spacing・border・typography・shadow・dimensions の項目、または textAlign・align）と、WP-NECO の動き（effect の id は reveal.・loop.・hover.・scroll. で始まる既存のもの）だけです。'
					. '文章・画像・リンクは変更しないでください。値は CSS の値かテーマのトークン（var:preset|…）にしてください。対象は文脈に necoId があるブロックだけです。';
			default:
				return $base . 'モード：相談。デザインや構成、文章の見せ方についての質問に答えてください。';
		}
	}

	/**
	 * Data for the editor panel. Contains no keys.
	 *
	 * @return array<string,mixed>
	 */
	public function client_data(): array {
		$settings  = self::settings();
		$providers = array();
		$labels    = Providers::labels();
		$consent   = get_user_meta( get_current_user_id(), self::CONSENT, true );
		$consent   = is_array( $consent ) ? $consent : array();
		foreach ( Providers::ALL as $p ) {
			$providers[] = array(
				'id'         => $p,
				'label'      => $labels[ $p ],
				'configured' => 'ollama' === $p ? '' !== $settings['models']['ollama'] || 'ollama' === $settings['provider'] : Providers::configured( $p ),
				'model'      => $settings['models'][ $p ],
				'consented'  => ! empty( $consent[ $p ] ),
				'browser'    => 'ollama' === $p,
			);
		}
		$prompts = array();
		foreach ( self::MODES as $mode ) {
			$prompts[ $mode ] = self::system_prompt( $mode );
		}
		return array(
			'providers'   => $providers,
			'provider'    => $settings['provider'],
			'ollamaUrl'   => $settings['ollamaUrl'],
			'maxChars'    => $settings['maxChars'],
			'hourly'      => $settings['hourly'],
			'geminiFree'  => $settings['geminiFree'],
			'maxTurns'    => self::MAX_TURNS,
			'prompts'     => $prompts,
			'canManage'   => current_user_can( 'neco_manage_assist' ),
			'settingsUrl' => admin_url( 'admin.php?page=' . SettingsScreen::PAGE ),
		);
	}

	/**
	 * Editor panel.
	 */
	public function enqueue_editor(): void {
		if ( ! current_user_can( 'neco_use_assist' ) ) {
			return;
		}
		$asset_file = NECO_DIR . 'build/assist-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( 'neco-assist-editor', NECO_URL . 'build/assist-editor.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		if ( is_readable( NECO_DIR . 'build/assist-editor.css' ) ) {
			wp_enqueue_style( 'neco-assist-editor', NECO_URL . 'build/assist-editor.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
		}
		wp_set_script_translations( 'neco-assist-editor', 'wp-neco', NECO_DIR . 'languages' );
		wp_add_inline_script( 'neco-assist-editor', 'window.necoAssist = ' . wp_json_encode( $this->client_data(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . ';', 'before' );
	}
}
