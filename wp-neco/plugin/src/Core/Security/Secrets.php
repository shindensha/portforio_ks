<?php
/**
 * Encrypted storage for API keys and other secrets (design §11.4, D-25).
 *
 * Values are encrypted with libsodium secretbox and stored in a non-autoloaded option.
 * The key comes from the NECO_SECRET_KEY constant in wp-config.php; when it is not defined
 * it is derived from the WordPress salts. Secrets never leave through REST, logs or exports.
 *
 * @package WPNeco
 */

namespace WPNeco\Core\Security;

defined( 'ABSPATH' ) || exit;

/**
 * Encrypted storage for API keys and other secrets (design §11.4, D-25).
 */
final class Secrets {

	public const OPTION = 'neco_secrets';

	/**
	 * Whether encryption is possible on this server.
	 */
	public function available(): bool {
		return function_exists( 'sodium_crypto_secretbox' ) && '' !== $this->key_material();
	}

	/**
	 * True when the dedicated constant is used instead of the WordPress salts.
	 */
	public function uses_dedicated_key(): bool {
		$key = defined( 'NECO_SECRET_KEY' ) ? constant( 'NECO_SECRET_KEY' ) : null;
		return is_string( $key ) && strlen( $key ) >= 32;
	}

	/**
	 * Resolve the encryption key material.
	 */
	private function key_material(): string {
		if ( $this->uses_dedicated_key() ) {
			return (string) constant( 'NECO_SECRET_KEY' );
		}
		$auth = defined( 'AUTH_KEY' ) ? (string) AUTH_KEY : '';
		$salt = defined( 'SECURE_AUTH_SALT' ) ? (string) SECURE_AUTH_SALT : '';
		if ( strlen( $auth ) < 32 || strlen( $salt ) < 32 || false !== strpos( $auth, 'put your unique phrase here' ) ) {
			return '';
		}
		return $auth . '|' . $salt;
	}

	/**
	 * Derive the secretbox encryption key from the configured key material.
	 */
	private function key(): string {
		return sodium_crypto_generichash( 'wp-neco-secrets-v1|' . $this->key_material(), '', SODIUM_CRYPTO_SECRETBOX_KEYBYTES );
	}

	/**
	 * Return the stored encrypted secrets.
	 *
	 * @return array<string,string> name => base64( nonce . ciphertext )
	 */
	private function all(): array {
		$stored = get_option( self::OPTION, array() );
		return is_array( $stored ) ? $stored : array();
	}

	/**
	 * Encrypt and store a secret.
	 *
	 * @param string $name Registered name.
	 * @param string $value Value to process.
	 */
	public function put( string $name, string $value ): bool {
		if ( ! $this->available() || ! preg_match( '/^[a-z0-9_.-]{1,80}$/', $name ) ) {
			return false;
		}
		$nonce           = random_bytes( SODIUM_CRYPTO_SECRETBOX_NONCEBYTES );
		$cipher          = sodium_crypto_secretbox( $value, $nonce, $this->key() );
		$stored          = $this->all();
		$stored[ $name ] = base64_encode( $nonce . $cipher ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode -- binary-safe storage.
		sodium_memzero( $value );
		return update_option( self::OPTION, $stored, false ) || get_option( self::OPTION ) === $stored;
	}

	/**
	 * Decrypt and return a stored secret.
	 *
	 * @param string $name Registered name.
	 */
	public function get( string $name ): ?string {
		if ( ! $this->available() ) {
			return null;
		}
		$stored = $this->all();
		if ( ! isset( $stored[ $name ] ) || ! is_string( $stored[ $name ] ) ) {
			return null;
		}
		$raw = base64_decode( $stored[ $name ], true ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode
		if ( false === $raw || strlen( $raw ) <= SODIUM_CRYPTO_SECRETBOX_NONCEBYTES ) {
			return null;
		}
		$nonce  = substr( $raw, 0, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES );
		$cipher = substr( $raw, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES );
		$plain  = sodium_crypto_secretbox_open( $cipher, $nonce, $this->key() );
		return false === $plain ? null : $plain;
	}

	/**
	 * Check whether a stored secret exists.
	 *
	 * @param string $name Registered name.
	 */
	public function has( string $name ): bool {
		$stored = $this->all();
		return isset( $stored[ $name ] );
	}

	/**
	 * Delete a stored secret.
	 *
	 * @param string $name Registered name.
	 */
	public function delete( string $name ): void {
		$stored = $this->all();
		if ( isset( $stored[ $name ] ) ) {
			unset( $stored[ $name ] );
			update_option( self::OPTION, $stored, false );
		}
	}

	/**
	 * Masked form for the admin UI, e.g. "••••••••3f9a". Never returns the secret itself.
	 *
	 * @param string $name Registered name.
	 */
	public function mask( string $name ): string {
		$value = $this->get( $name );
		if ( null === $value || '' === $value ) {
			return '';
		}
		$tail = strlen( $value ) >= 12 ? substr( $value, -4 ) : '';
		sodium_memzero( $value );
		return str_repeat( '•', 8 ) . $tail;
	}

	/**
	 * Keys that must never appear in REST responses, logs, diagnostics or exports.
	 *
	 * @param mixed $data Data to process.
	 * @return mixed
	 */
	public static function redact( $data ) {
		if ( ! is_array( $data ) ) {
			return $data;
		}
		foreach ( $data as $key => $value ) {
			if ( is_string( $key ) && preg_match( '/(secret|password|passwd|token|api[_-]?key|authorization|cookie|nonce|purchase[_-]?id)/i', $key ) ) {
				$data[ $key ] = '[redacted]';
			} elseif ( is_array( $value ) ) {
				$data[ $key ] = self::redact( $value );
			}
		}
		return $data;
	}
}
