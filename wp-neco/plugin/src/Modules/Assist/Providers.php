<?php
/**
 * AI providers reached through the server (design §7.7.1, D-24): OpenAI, Anthropic and Gemini.
 * Ollama and other local servers are called from the editor's browser and never pass through
 * here.
 *
 * Keys come from wp-config constants when defined (D-25, recommended) and otherwise from the
 * encrypted Secrets store. Keys are only ever sent to the provider's own API host, never to the
 * browser, logs or REST responses. Model names are not fixed in code: they come from each
 * provider's model list API.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Assist;

use WPNeco\Plugin;
use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Provider adapters.
 */
final class Providers {

	public const SERVER    = array( 'openai', 'anthropic', 'gemini' );
	public const ALL       = array( 'openai', 'anthropic', 'gemini', 'ollama' );
	public const MODELS    = 'neco_assist_models';
	public const TIMEOUT   = 60;
	private const ANTHROPIC_VERSION = '2026-10-21';

	/**
	 * Display names.
	 *
	 * @return array<string,string>
	 */
	public static function labels(): array {
		return array(
			'openai'    => 'OpenAI',
			'anthropic' => 'Anthropic（Claude）',
			'gemini'    => 'Google Gemini',
			'ollama'    => __( 'Ollama 等のローカルLLM（ブラウザから接続）', 'wp-neco' ),
		);
	}

	/**
	 * Name of the wp-config constant for a provider's key.
	 *
	 * @param string $provider Provider id.
	 */
	public static function constant_name( string $provider ): string {
		return 'NECO_ASSIST_' . strtoupper( $provider ) . '_KEY';
	}

	/**
	 * Whether the key is set in wp-config.
	 *
	 * @param string $provider Provider id.
	 */
	public static function from_constant( string $provider ): bool {
		$name = self::constant_name( $provider );
		return defined( $name ) && is_string( constant( $name ) ) && '' !== constant( $name );
	}

	/**
	 * The provider's key, or "" when none is set. Server side only.
	 *
	 * @param string $provider Provider id.
	 */
	private static function key( string $provider ): string {
		if ( ! in_array( $provider, self::SERVER, true ) ) {
			return '';
		}
		if ( self::from_constant( $provider ) ) {
			return (string) constant( self::constant_name( $provider ) );
		}
		return (string) Plugin::instance()->secrets()->get( 'assist.' . $provider );
	}

	/**
	 * Whether a key is available.
	 *
	 * @param string $provider Provider id.
	 */
	public static function configured( string $provider ): bool {
		return self::from_constant( $provider ) || Plugin::instance()->secrets()->has( 'assist.' . $provider );
	}

	/**
	 * Masked key for the settings screen.
	 *
	 * @param string $provider Provider id.
	 */
	public static function masked( string $provider ): string {
		if ( self::from_constant( $provider ) ) {
			return __( 'wp-config.php の定数で設定済み', 'wp-neco' );
		}
		return Plugin::instance()->secrets()->mask( 'assist.' . $provider );
	}

	/**
	 * Store or remove a key.
	 *
	 * @param string $provider Provider id.
	 * @param string $key      Key ("" removes it).
	 */
	public static function save_key( string $provider, string $key ): bool {
		if ( ! in_array( $provider, self::SERVER, true ) ) {
			return false;
		}
		$secrets = Plugin::instance()->secrets();
		if ( '' === $key ) {
			$secrets->delete( 'assist.' . $provider );
			delete_option( self::MODELS . '_' . $provider );
			return true;
		}
		return $secrets->put( 'assist.' . $provider, $key );
	}

	/**
	 * Request headers with the key, for the provider's own host only.
	 *
	 * @param string $provider Provider id.
	 * @param string $key      Key.
	 * @return array<string,string>
	 */
	private static function headers( string $provider, string $key ): array {
		switch ( $provider ) {
			case 'openai':
				return array(
					'Authorization' => 'Bearer ' . $key,
					'Content-Type'  => 'application/json',
				);
			case 'anthropic':
				return array(
					'x-api-key'         => $key,
					'anthropic-version' => self::ANTHROPIC_VERSION,
					'Content-Type'      => 'application/json',
				);
			default:
				return array(
					'x-goog-api-key' => $key,
					'Content-Type'   => 'application/json',
				);
		}
	}

	/**
	 * Send a request to a provider and decode the JSON answer, with errors told apart.
	 *
	 * @param string                   $provider Provider id.
	 * @param string                   $method   GET or POST.
	 * @param string                   $url      URL.
	 * @param array<string,mixed>|null $body     JSON body.
	 * @return array<string,mixed>|WP_Error
	 */
	private static function call( string $provider, string $method, string $url, ?array $body = null ) {
		$key = self::key( $provider );
		if ( '' === $key ) {
			return new WP_Error( 'neco_assist_not_configured', __( 'この接続先の API キーが設定されていません。管理者に設定を依頼してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		$args = array(
			'headers'   => self::headers( $provider, $key ),
			'timeout'   => self::TIMEOUT,
			'max_bytes' => 4 * MB_IN_BYTES,
		);
		if ( null !== $body ) {
			$args['body'] = wp_json_encode( $body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
		}
		$response = Plugin::instance()->http()->request( 'assist', $method, $url, $args );
		sodium_memzero( $key );
		if ( is_wp_error( $response ) ) {
			$message = $response->get_error_message();
			if ( false !== stripos( $message, 'timed out' ) || false !== stripos( $message, 'timeout' ) ) {
				return new WP_Error( 'neco_assist_timeout', __( 'AI の応答が 60 秒以内に返りませんでした。質問を短くするか、時間をおいて試してください。', 'wp-neco' ), array( 'status' => 504 ) );
			}
			return new WP_Error( 'neco_assist_network', __( 'AI の接続先に接続できませんでした。', 'wp-neco' ), array( 'status' => 502 ) );
		}
		$status = (int) $response['status'];
		$data   = json_decode( $response['body'], true );
		$data   = is_array( $data ) ? $data : array();
		if ( 401 === $status || 403 === $status ) {
			return new WP_Error( 'neco_assist_unauthorized', __( 'API キーが無効か失効しています。管理者に確認を依頼してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		if ( 429 === $status ) {
			return new WP_Error( 'neco_assist_provider_limit', __( '接続先の利用上限に達しました（契約の上限や混雑）。時間をおいて試してください。', 'wp-neco' ), array( 'status' => 429 ) );
		}
		if ( 404 === $status ) {
			return new WP_Error( 'neco_assist_model', __( '選んだモデルが見つかりません。設定でモデル一覧を取り直してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		if ( $status < 200 || $status >= 300 ) {
			$detail = '';
			if ( isset( $data['error']['message'] ) && is_string( $data['error']['message'] ) ) {
				$detail = wp_strip_all_tags( $data['error']['message'] );
			}
			/* translators: 1: HTTP status, 2: message from the provider */
			return new WP_Error( 'neco_assist_provider', sprintf( __( 'AI の接続先がエラーを返しました（%1$d）。%2$s', 'wp-neco' ), $status, mb_substr( $detail, 0, 300 ) ), array( 'status' => 502 ) );
		}
		return $data;
	}

	/**
	 * Fetch the provider's model list and remember it.
	 *
	 * @param string $provider Provider id.
	 * @return array<int,array{id:string,label:string,caps:array<string,bool|null>}>|WP_Error
	 */
	public static function fetch_models( string $provider ) {
		$models = array();
		switch ( $provider ) {
			case 'openai':
				$data = self::call( $provider, 'GET', 'https://api.openai.com/v1/models' );
				if ( is_wp_error( $data ) ) {
					return $data;
				}
				foreach ( (array) ( $data['data'] ?? array() ) as $row ) {
					if ( is_array( $row ) && isset( $row['id'] ) && is_string( $row['id'] ) ) {
						$models[] = array(
							'id'    => $row['id'],
							'label' => $row['id'],
							'caps'  => array(),
						);
					}
				}
				break;
			case 'anthropic':
				$data = self::call( $provider, 'GET', 'https://api.anthropic.com/v1/models?limit=100' );
				if ( is_wp_error( $data ) ) {
					return $data;
				}
				foreach ( (array) ( $data['data'] ?? array() ) as $row ) {
					if ( ! is_array( $row ) || ! isset( $row['id'] ) || ! is_string( $row['id'] ) ) {
						continue;
					}
					$models[] = array(
						'id'    => $row['id'],
						'label' => is_string( $row['display_name'] ?? null ) ? $row['display_name'] : $row['id'],
						'caps'  => self::anthropic_caps( is_array( $row['capabilities'] ?? null ) ? $row['capabilities'] : array() ),
					);
				}
				break;
			case 'gemini':
				$data = self::call( $provider, 'GET', 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200' );
				if ( is_wp_error( $data ) ) {
					return $data;
				}
				foreach ( (array) ( $data['models'] ?? array() ) as $row ) {
					if ( ! is_array( $row ) || ! is_string( $row['name'] ?? null ) ) {
						continue;
					}
					$methods = array_map( 'strval', (array) ( $row['supportedGenerationMethods'] ?? array() ) );
					if ( ! in_array( 'generateContent', $methods, true ) ) {
						continue;
					}
					$models[] = array(
						'id'    => preg_replace( '#^models/#', '', $row['name'] ),
						'label' => is_string( $row['displayName'] ?? null ) ? $row['displayName'] : $row['name'],
						'caps'  => array(),
					);
				}
				break;
			default:
				return new WP_Error( 'neco_assist_provider_id', __( '不明な接続先です。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		usort(
			$models,
			static function ( array $a, array $b ): int {
				return strcmp( $a['id'], $b['id'] );
			}
		);
		update_option(
			self::MODELS . '_' . $provider,
			array(
				'fetched' => time(),
				'models'  => $models,
			),
			false
		);
		return $models;
	}

	/**
	 * Image input, tool use and structured output, as reported by the Models API. Unknown
	 * values stay null (shown as "不明").
	 *
	 * @param array<string,mixed> $caps Capabilities object.
	 * @return array<string,bool|null>
	 */
	private static function anthropic_caps( array $caps ): array {
		$flag = static function ( $value ): ?bool {
			if ( is_bool( $value ) ) {
				return $value;
			}
			if ( is_array( $value ) && array_key_exists( 'supported', $value ) ) {
				return (bool) $value['supported'];
			}
			return null;
		};
		return array(
			'image'      => $flag( $caps['image_input'] ?? null ),
			'tools'      => $flag( $caps['tool_use'] ?? ( $caps['tools'] ?? null ) ),
			'structured' => $flag( $caps['structured_outputs'] ?? null ),
		);
	}

	/**
	 * The remembered model list.
	 *
	 * @param string $provider Provider id.
	 * @return array{fetched:int,models:array<int,array<string,mixed>>}
	 */
	public static function models( string $provider ): array {
		$stored = get_option( self::MODELS . '_' . $provider, array() );
		return array(
			'fetched' => (int) ( $stored['fetched'] ?? 0 ),
			'models'  => is_array( $stored['models'] ?? null ) ? $stored['models'] : array(),
		);
	}

	/**
	 * Send a conversation and return the answer text.
	 *
	 * @param string                                   $provider Provider id.
	 * @param string                                   $model    Model id.
	 * @param string                                   $system   System prompt.
	 * @param array<int,array{role:string,text:string}> $messages Turns (user/assistant, user last).
	 * @return array{text:string,model:string}|WP_Error
	 */
	public static function chat( string $provider, string $model, string $system, array $messages ) {
		if ( '' === $model || ! preg_match( '#^[A-Za-z0-9._:/@-]{1,120}$#', $model ) ) {
			return new WP_Error( 'neco_assist_model', __( 'モデルが選ばれていません。管理者に設定を依頼してください。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		switch ( $provider ) {
			case 'openai':
				$turns = array(
					array(
						'role'    => 'system',
						'content' => $system,
					),
				);
				foreach ( $messages as $m ) {
					$turns[] = array(
						'role'    => $m['role'],
						'content' => $m['text'],
					);
				}
				$data = self::call(
					$provider,
					'POST',
					'https://api.openai.com/v1/chat/completions',
					array(
						'model'    => $model,
						'messages' => $turns,
					)
				);
				if ( is_wp_error( $data ) ) {
					return $data;
				}
				$text = (string) ( $data['choices'][0]['message']['content'] ?? '' );
				break;
			case 'anthropic':
				$turns = array();
				foreach ( $messages as $m ) {
					$turns[] = array(
						'role'    => $m['role'],
						'content' => $m['text'],
					);
				}
				$data = self::call(
					$provider,
					'POST',
					'https://api.anthropic.com/v1/messages',
					array(
						'model'      => $model,
						'max_tokens' => 4096,
						'system'     => $system,
						'messages'   => $turns,
					)
				);
				if ( is_wp_error( $data ) ) {
					return $data;
				}
				if ( 'refusal' === ( $data['stop_reason'] ?? '' ) ) {
					return new WP_Error( 'neco_assist_refused', __( 'AI がこの質問への回答を断りました。内容を変えて試してください。', 'wp-neco' ), array( 'status' => 422 ) );
				}
				$text = '';
				foreach ( (array) ( $data['content'] ?? array() ) as $block ) {
					if ( is_array( $block ) && 'text' === ( $block['type'] ?? '' ) ) {
						$text .= (string) ( $block['text'] ?? '' );
					}
				}
				break;
			case 'gemini':
				$contents = array();
				foreach ( $messages as $m ) {
					$contents[] = array(
						'role'  => 'assistant' === $m['role'] ? 'model' : 'user',
						'parts' => array( array( 'text' => $m['text'] ) ),
					);
				}
				$data = self::call(
					$provider,
					'POST',
					'https://generativelanguage.googleapis.com/v1beta/models/' . rawurlencode( $model ) . ':generateContent',
					array(
						'systemInstruction' => array( 'parts' => array( array( 'text' => $system ) ) ),
						'contents'          => $contents,
					)
				);
				if ( is_wp_error( $data ) ) {
					return $data;
				}
				$text = '';
				foreach ( (array) ( $data['candidates'][0]['content']['parts'] ?? array() ) as $part ) {
					if ( is_array( $part ) && isset( $part['text'] ) ) {
						$text .= (string) $part['text'];
					}
				}
				if ( '' === $text && isset( $data['promptFeedback']['blockReason'] ) ) {
					return new WP_Error( 'neco_assist_refused', __( 'AI がこの質問への回答を断りました。内容を変えて試してください。', 'wp-neco' ), array( 'status' => 422 ) );
				}
				break;
			default:
				return new WP_Error( 'neco_assist_provider_id', __( 'この接続先はサーバーを経由しません。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		if ( '' === trim( $text ) ) {
			return new WP_Error( 'neco_assist_empty', __( 'AI から回答が返りませんでした。', 'wp-neco' ), array( 'status' => 502 ) );
		}
		return array(
			'text'  => $text,
			'model' => $model,
		);
	}
}
