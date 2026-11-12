<?php
/**
 * REST neco/v1/assist/* (design §7.7.3).
 *
 * - POST /assist/chat     (neco_use_assist): send a conversation to OpenAI / Anthropic / Gemini.
 * - POST /assist/consent  (neco_use_assist): record the user's agreement for a provider.
 * - POST /assist/usage    (neco_use_assist): count a browser-side (Ollama) request against the
 *   hourly limit.
 * - GET  /assist/providers (neco_manage_assist): configuration and model lists (no keys).
 * - POST /assist/models   (neco_manage_assist): fetch a provider's model list.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Assist;

use WPNeco\Core\Rest\BaseController;
use WPNeco\Plugin;
use WP_Error;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Assist REST routes.
 */
final class RestController extends BaseController {

	/**
	 * Register the REST routes.
	 */
	public function register_routes(): void {
		$provider = array(
			'type'     => 'string',
			'required' => true,
			'enum'     => Providers::ALL,
		);
		$this->route(
			'/assist/chat',
			WP_REST_Server::CREATABLE,
			array( $this, 'chat' ),
			$this->require_cap( 'neco_use_assist' ),
			array(
				'provider' => array(
					'type'     => 'string',
					'required' => true,
					'enum'     => Providers::SERVER,
				),
				'mode'     => array(
					'type'     => 'string',
					'required' => true,
					'enum'     => Module::MODES,
				),
				'context'  => array(
					'type'      => 'string',
					'maxLength' => Module::MAX_CHARS_H,
				),
				'messages' => array(
					'type'     => 'array',
					'required' => true,
					'minItems' => 1,
					'maxItems' => Module::MAX_TURNS * 2,
					'items'    => array(
						'type'       => 'object',
						'properties' => array(
							'role' => array(
								'type' => 'string',
								'enum' => array( 'user', 'assistant' ),
							),
							'text' => array(
								'type'      => 'string',
								'maxLength' => Module::MAX_CHARS_H,
							),
						),
					),
				),
			)
		);
		$this->route( '/assist/consent', WP_REST_Server::CREATABLE, array( $this, 'consent' ), $this->require_cap( 'neco_use_assist' ), array( 'provider' => $provider ) );
		$this->route( '/assist/usage', WP_REST_Server::CREATABLE, array( $this, 'usage' ), $this->require_cap( 'neco_use_assist' ), array( 'provider' => $provider ) );
		$this->route( '/assist/providers', WP_REST_Server::READABLE, array( $this, 'providers' ), $this->require_cap( 'neco_manage_assist' ) );
		$this->route(
			'/assist/models',
			WP_REST_Server::CREATABLE,
			array( $this, 'models' ),
			$this->require_cap( 'neco_manage_assist' ),
			array(
				'provider' => array(
					'type'     => 'string',
					'required' => true,
					'enum'     => Providers::SERVER,
				),
			)
		);
	}

	/**
	 * Count one request against the user's hourly limit; error when the limit is reached.
	 *
	 * @return true|WP_Error
	 */
	private function take_quota() {
		$limit = Module::settings()['hourly'];
		$key   = 'neco_assist_q_' . get_current_user_id() . '_' . gmdate( 'YmdH' );
		$lock  = Plugin::instance()->lock();
		$lease = $lock->acquire( $key, 10 );
		if ( null === $lease ) {
			return new WP_Error( 'neco_assist_busy', __( '利用回数を確認中です。少し待って再試行してください。', 'wp-neco' ), array( 'status' => 429 ) );
		}
		try {
			$used = (int) get_transient( $key );
			if ( $used >= $limit ) {
				/* translators: %d: requests per hour */
				return new WP_Error( 'neco_assist_quota', sprintf( __( '1時間あたりの利用回数（%d回）に達しました。しばらくしてから試してください。', 'wp-neco' ), $limit ), array( 'status' => 429 ) );
			}
			set_transient( $key, $used + 1, HOUR_IN_SECONDS );
			return true;
		} finally {
			$lock->release( $key, $lease );
		}
	}

	/**
	 * Whether the user agreed to send data to the provider.
	 *
	 * @param string $provider Provider id.
	 */
	private function consented( string $provider ): bool {
		$consent = get_user_meta( get_current_user_id(), Module::CONSENT, true );
		return is_array( $consent ) && ! empty( $consent[ $provider ] );
	}

	/**
	 * POST /assist/chat.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function chat( WP_REST_Request $request ) {
		$provider = (string) $request['provider'];
		$mode     = (string) $request['mode'];
		$settings = Module::settings();
		if ( ! $this->consented( $provider ) ) {
			return new WP_Error( 'neco_assist_consent', __( '送信先への同意が必要です。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		if ( ! Providers::configured( $provider ) ) {
			return new WP_Error( 'neco_assist_not_configured', __( 'この接続先の API キーが設定されていません。管理者に設定を依頼してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$messages = array();
		$total    = mb_strlen( (string) $request['context'] );
		foreach ( (array) $request['messages'] as $m ) {
			$text = trim( (string) ( $m['text'] ?? '' ) );
			if ( '' === $text ) {
				continue;
			}
			$total     += mb_strlen( $text );
			$messages[] = array(
				'role' => 'assistant' === ( $m['role'] ?? '' ) ? 'assistant' : 'user',
				'text' => $text,
			);
		}
		$messages = array_slice( $messages, -Module::MAX_TURNS * 2 );
		if ( ! $messages || 'user' !== end( $messages )['role'] ) {
			return new WP_Error( 'neco_assist_input', __( '質問を入力してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		if ( $total > $settings['maxChars'] ) {
			/* translators: 1: characters sent, 2: limit */
			return new WP_Error( 'neco_assist_too_long', sprintf( __( '送信する内容が長すぎます（%1$d文字／上限 %2$d文字）。文脈の項目を減らすか、履歴を消してください。', 'wp-neco' ), $total, $settings['maxChars'] ), array( 'status' => 400 ) );
		}
		$quota = $this->take_quota();
		if ( is_wp_error( $quota ) ) {
			return $quota;
		}
		// The confirmed context goes in front of the latest question.
		$context = trim( (string) $request['context'] );
		if ( '' !== $context ) {
			$last                      = count( $messages ) - 1;
			$messages[ $last ]['text'] = "【文脈】\n" . $context . "\n\n【質問】\n" . $messages[ $last ]['text'];
		}
		$result = Providers::chat( $provider, $settings['models'][ $provider ], Module::system_prompt( $mode ), $messages );
		Plugin::instance()->logger()->log(
			'assist.chat',
			array(
				'provider' => $provider,
				'mode'     => $mode,
				'chars'    => $total,
				'status'   => is_wp_error( $result ) ? $result->get_error_code() : 'ok',
			)
		);
		return $result;
	}

	/**
	 * POST /assist/consent.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,bool>
	 */
	public function consent( WP_REST_Request $request ): array {
		$user    = get_current_user_id();
		$consent = get_user_meta( $user, Module::CONSENT, true );
		$consent = is_array( $consent ) ? $consent : array();

		$consent[ (string) $request['provider'] ] = time();
		update_user_meta( $user, Module::CONSENT, $consent );
		return array( 'ok' => true );
	}

	/**
	 * POST /assist/usage — browser-side providers share the hourly limit.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,bool>|WP_Error
	 */
	public function usage( WP_REST_Request $request ) {
		if ( 'ollama' !== $request['provider'] ) {
			return new WP_Error( 'neco_assist_provider_id', __( 'ブラウザから接続する接続先だけが対象です。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		if ( ! $this->consented( 'ollama' ) ) {
			return new WP_Error( 'neco_assist_consent', __( '送信先への同意が必要です。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$quota = $this->take_quota();
		return is_wp_error( $quota ) ? $quota : array( 'ok' => true );
	}

	/**
	 * GET /assist/providers.
	 *
	 * @return array<string,mixed>
	 */
	public function providers(): array {
		$out = array();
		foreach ( Providers::SERVER as $p ) {
			$out[ $p ] = array(
				'configured' => Providers::configured( $p ),
				'masked'     => Providers::masked( $p ),
				'constant'   => Providers::from_constant( $p ),
				'models'     => Providers::models( $p ),
			);
		}
		return array(
			'settings'  => Module::settings(),
			'providers' => $out,
		);
	}

	/**
	 * POST /assist/models.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function models( WP_REST_Request $request ) {
		$models = Providers::fetch_models( (string) $request['provider'] );
		return is_wp_error( $models ) ? $models : array( 'models' => $models );
	}
}
