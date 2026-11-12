<?php
/**
 * Translate module — 翻訳 (design §7.5, D-10, D-11, D-37).
 *
 * Machine translation runs in the editor's browser: PLaMo 3 Translate 0.8B (wllama + WebGPU,
 * model from the official distribution, cached by the browser) or, optionally, the 8B model on
 * the editor's PC through its local OpenAI-compatible server. WordPress never sends the text to a
 * third party. Languages, URLs, hreflang and sitemaps come from Polylang.
 *
 * - Editor panel "翻訳（WP-NECO）": translate the post into chosen languages as linked drafts;
 *   show which blocks changed in the source since a translation and re-translate only those,
 *   keeping blocks a person edited (they are shown for review).
 * - "WP-NECO → 翻訳": bulk jobs (resumable leases), glossary, engine settings.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Translate;

use WPNeco\Core\I18n\Languages;
use WPNeco\Core\Module as BaseModule;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/functions.php';

/**
 * Translate module.
 */
final class Module extends BaseModule {

	public const MODEL_URL       = 'https://huggingface.co/pfnet/plamo-3-translate-0.8b-GGUF/resolve/dbeb0856cb0b004b484f190bb71dd65876297013/plamo-3-translate-0.8b-Q4_0.gguf';
	public const LICENSE_URL     = 'https://huggingface.co/pfnet/plamo-3-translate-0.8b-GGUF#license';
	public const SETTINGS_OPTION = 'neco_tr_settings';

	/**
	 * Register the module’s features.
	 */
	public function register(): void {
		add_action( 'init', array( Translatable::class, 'register_defaults' ), 20 );
	}

	/**
	 * Attach the module’s runtime hooks.
	 */
	public function boot(): void {
		add_action( 'admin_init', array( Schema::class, 'maybe_install' ) );
		add_action( 'rest_api_init', array( Schema::class, 'maybe_install' ), 1 );
		add_action(
			'rest_api_init',
			static function (): void {
				( new RestController() )->register_routes();
			}
		);
		add_action( 'save_post', array( self::class, 'on_save' ), 20, 2 );
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_editor' ) );
		if ( is_admin() ) {
			( new BulkScreen( $this ) )->hooks();
		}
	}

	/**
	 * Engine settings (8B local server).
	 *
	 * @return array{localUrl:string,localEnabled:bool}
	 */
	public static function settings(): array {
		$raw = get_option( self::SETTINGS_OPTION, array() );
		$raw = is_array( $raw ) ? $raw : array();
		$url = (string) ( $raw['localUrl'] ?? 'http://127.0.0.1:18763' );
		return array(
			'localUrl'     => preg_match( '#^http://(127\.0\.0\.1|localhost)(:\d{2,5})?$#', $url ) ? $url : 'http://127.0.0.1:18763',
			'localEnabled' => ! empty( $raw['localEnabled'] ),
		);
	}

	/**
	 * A translation saved by hand may make pending links of other drafts resolvable.
	 *
	 * @param int      $post_id Post id.
	 * @param \WP_Post $post    Post.
	 */
	public static function on_save( $post_id, $post ): void {
		if ( wp_is_post_revision( (int) $post_id ) || ! $post instanceof \WP_Post || 'auto-draft' === $post->post_status ) {
			return;
		}
		if ( Languages::available() ) {
			LinkResolver::settle( (int) $post_id );
		}
	}

	/**
	 * Data shared by the editor panel and the bulk screen.
	 *
	 * @return array<string,mixed>
	 */
	public function client_data(): array {
		return array(
			'available'    => Languages::available(),
			'modelUrl'     => self::MODEL_URL,
			'licenseUrl'   => self::LICENSE_URL,
			'wllama'       => array(
				'module' => $this->url() . 'vendor/wllama/wllama.mjs',
				'wasm'   => $this->url() . 'vendor/wllama/wllama.wasm',
			),
			'local'        => self::settings(),
			'translatable' => (object) Translatable::all(),
			'canBulk'      => current_user_can( 'neco_translate_bulk' ),
			'bulkUrl'      => admin_url( 'admin.php?page=' . BulkScreen::PAGE ),
		);
	}

	/**
	 * Editor panel.
	 */
	public function enqueue_editor(): void {
		if ( ! current_user_can( 'neco_translate' ) ) {
			return;
		}
		$asset_file = NECO_DIR . 'build/translate-editor.asset.php';
		if ( ! is_readable( $asset_file ) ) {
			return;
		}
		$asset = require $asset_file;
		wp_enqueue_script( 'neco-translate-editor', NECO_URL . 'build/translate-editor.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
		if ( is_readable( NECO_DIR . 'build/translate-editor.css' ) ) {
			wp_enqueue_style( 'neco-translate-editor', NECO_URL . 'build/translate-editor.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
		}
		wp_set_script_translations( 'neco-translate-editor', 'wp-neco', NECO_DIR . 'languages' );
		wp_add_inline_script( 'neco-translate-editor', 'window.necoTranslate = ' . wp_json_encode( $this->client_data(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . ';', 'before' );
	}
}
