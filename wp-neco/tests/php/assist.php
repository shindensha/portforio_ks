<?php
/**
 * AI adapter contract tests. DNS and WordPress HTTP transport are fixtures: no external calls.
 *
 * @package WPNeco
 */
namespace WPNeco\Core\Http {
 function gethostbynamel( $host ) { return array( '93.184.216.34' ); }
 function dns_get_record( $host, $type ) { return array(); }
}
namespace {
 use WPNeco\Modules\Assist\Providers;
 $pass = 0; $fail = 0;
 $check = static function ( $label, $value ) use ( &$pass, &$fail ) { if ( $value ) { ++$pass; } else { ++$fail; echo "  FAIL  {$label}\n"; } };
 wp_set_current_user( (int) get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID' ) )[0] );
 $modules = get_option( 'neco_modules' );
 $p = WPNeco\Plugin::instance(); $p->modules()->set_enabled( 'assist', true, $p );
 foreach ( Providers::SERVER as $provider ) { define( Providers::constant_name( $provider ), 'audit-' . $provider . '-placeholder' ); }
 $mode = 'models'; $status = 200; $last = array(); $saved = array();
 foreach ( Providers::SERVER as $provider ) { $saved[ $provider ] = get_option( Providers::MODELS . '_' . $provider ); }
 $transport = static function ( $pre, $args, $url ) use ( &$mode, &$status, &$last ) {
  $last = array( 'url' => $url, 'args' => $args );
  $host = wp_parse_url( $url, PHP_URL_HOST );
  $provider = array( 'api.openai.com' => 'openai', 'api.anthropic.com' => 'anthropic', 'generativelanguage.googleapis.com' => 'gemini' )[ $host ] ?? '';
  if ( '' === $provider ) { return new WP_Error( 'test_no_network', 'Outbound network is disabled in this test.' ); }
  if ( 'timeout' === $mode ) { return new WP_Error( 'http_request_failed', 'Operation timed out' ); }
  if ( 200 !== $status ) { $body = array( 'error' => array( 'message' => 'echoed credential audit-' . $provider . '-placeholder' ) ); }
  elseif ( 'models' === $mode ) {
   $body = 'gemini' === $provider ? array( 'models' => array( array( 'name' => 'models/fixture-model', 'supportedGenerationMethods' => array( 'generateContent' ) ) ) ) : array( 'data' => array( array( 'id' => 'fixture-model', 'display_name' => 'Fixture' ) ) );
  } else {
   $body = array( 'choices' => array( array( 'message' => array( 'content' => 'Fixture answer' ) ) ), 'content' => array( array( 'type' => 'text', 'text' => 'Fixture answer' ) ), 'candidates' => array( array( 'content' => array( 'parts' => array( array( 'text' => 'Fixture answer' ) ) ) ) ) );
  }
  return array( 'headers' => array(), 'body' => wp_json_encode( $body ), 'response' => array( 'code' => $status, 'message' => 'Fixture' ), 'cookies' => array() );
 };
 add_filter( 'pre_http_request', $transport, PHP_INT_MIN, 3 );
 try {
  foreach ( Providers::SERVER as $provider ) {
   $mode = 'models'; $status = 200;
   $models = Providers::fetch_models( $provider );
   $check( "{$provider}: model list is parsed", ! is_wp_error( $models ) && 'fixture-model' === ( $models[0]['id'] ?? '' ) );
   $mode = 'chat';
   $answer = Providers::chat( $provider, 'fixture-model', 'System fixture', array( array( 'role' => 'user', 'text' => 'Question fixture' ) ) );
   $check( "{$provider}: answer is parsed", ! is_wp_error( $answer ) && 'Fixture answer' === $answer['text'] );
   $headers = $last['args']['headers'];
   $key = 'openai' === $provider ? ( $headers['Authorization'] ?? '' ) : ( 'anthropic' === $provider ? ( $headers['x-api-key'] ?? '' ) : ( $headers['x-goog-api-key'] ?? '' ) );
   $check( "{$provider}: only its own placeholder credential is used", false !== strpos( $key, 'audit-' . $provider . '-placeholder' ) );
   $check( "{$provider}: credentials are absent from URL", false === strpos( $last['url'], 'placeholder' ) );
   $check( "{$provider}: request has a 60 second timeout", 60 === $last['args']['timeout'] );
   $status = 400;
   $error = Providers::chat( $provider, 'fixture-model', 'System', array( array( 'role' => 'user', 'text' => 'Question' ) ) );
   $check( "{$provider}: provider errors cannot echo credentials to the browser", is_wp_error( $error ) && false === strpos( $error->get_error_message(), 'placeholder' ) );
   $status = 401;
   $error = Providers::chat( $provider, 'fixture-model', 'System', array( array( 'role' => 'user', 'text' => 'Question' ) ) );
   $check( "{$provider}: invalid key has a distinct error", is_wp_error( $error ) && 'neco_assist_unauthorized' === $error->get_error_code() );
   $status = 429;
   $error = Providers::chat( $provider, 'fixture-model', 'System', array( array( 'role' => 'user', 'text' => 'Question' ) ) );
   $check( "{$provider}: provider limit has a distinct error", is_wp_error( $error ) && 'neco_assist_provider_limit' === $error->get_error_code() );
   $mode = 'timeout';
   $error = Providers::chat( $provider, 'fixture-model', 'System', array( array( 'role' => 'user', 'text' => 'Question' ) ) );
   $check( "{$provider}: timeout has a distinct error", is_wp_error( $error ) && 'neco_assist_timeout' === $error->get_error_code() );
  }
 } finally {
  remove_filter( 'pre_http_request', $transport, PHP_INT_MIN ); update_option( 'neco_modules', $modules );
  foreach ( $saved as $provider => $value ) { if ( false === $value ) { delete_option( Providers::MODELS . '_' . $provider ); } else { update_option( Providers::MODELS . '_' . $provider, $value ); } }
 }
 echo "WP-NECO Assist adapter checks: {$pass} passed, {$fail} failed\n";
 if ( $fail ) { WP_CLI::halt( 1 ); }
}
