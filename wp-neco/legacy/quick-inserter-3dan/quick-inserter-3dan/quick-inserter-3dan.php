<?php
/**
 * Plugin Name:       Quick Inserter 3段 (ブロック追加パネル拡張)
 * Description:       ブロック追加パネル（クイックインサーター）を 横4×縦3 の12個表示に拡張し、最上段4つを設定画面から固定できるようにします。
 * Version:           1.0.0
 * Requires at least: 6.2
 * Requires PHP:      7.4
 * Author:            ShibataKohei
 * License:           GPL-2.0-or-later
 * Text Domain:       quick-inserter-3dan
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'QI3DAN_VERSION', '1.0.0' );
define( 'QI3DAN_OPTION', 'qi3dan_fixed_blocks' );
define( 'QI3DAN_SLOTS', 4 );

/**
 * 保存されている固定ブロック（最大4件）を取得。
 *
 * @return string[]
 */
function qi3dan_get_fixed_blocks() {
	$value = get_option( QI3DAN_OPTION, array() );
	if ( ! is_array( $value ) ) {
		$value = array();
	}
	$value = array_slice( array_values( $value ), 0, QI3DAN_SLOTS );
	return array_pad( $value, QI3DAN_SLOTS, '' );
}

/**
 * 入力値のサニタイズ。ブロック名（namespace/name）またはバリエーション（namespace/name/variation）を許可。
 *
 * @param mixed $input
 * @return string[]
 */
function qi3dan_sanitize( $input ) {
	$out = array();
	if ( ! is_array( $input ) ) {
		$input = array();
	}
	for ( $i = 0; $i < QI3DAN_SLOTS; $i++ ) {
		$v = isset( $input[ $i ] ) ? trim( sanitize_text_field( wp_unslash( $input[ $i ] ) ) ) : '';
		// 「タイトル (core/paragraph)」形式で入力された場合は括弧内を採用。
		if ( preg_match( '/\(([^()]+)\)\s*$/', $v, $m ) ) {
			$v = trim( $m[1] );
		}
		$v = preg_replace( '#[^A-Za-z0-9_\-/]#', '', $v );
		if ( '' !== $v && ! preg_match( '#^[A-Za-z0-9_\-]+/[A-Za-z0-9_\-]+(/[A-Za-z0-9_\-]+)?$#', $v ) ) {
			$v = '';
		}
		$out[] = $v;
	}
	return $out;
}

add_action(
	'admin_init',
	function () {
		register_setting(
			'qi3dan',
			QI3DAN_OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => 'qi3dan_sanitize',
				'default'           => array(),
			)
		);
	}
);

add_action(
	'admin_menu',
	function () {
		add_options_page(
			'ブロック追加パネル',
			'ブロック追加パネル',
			'manage_options',
			'qi3dan',
			'qi3dan_render_settings_page'
		);
	}
);

add_filter(
	'plugin_action_links_' . plugin_basename( __FILE__ ),
	function ( $links ) {
		array_unshift( $links, '<a href="' . esc_url( admin_url( 'options-general.php?page=qi3dan' ) ) . '">設定</a>' );
		return $links;
	}
);

/**
 * サーバー側に登録されているブロック（＋バリエーション）の候補一覧。
 *
 * @return array<string,string> name => title
 */
function qi3dan_block_choices() {
	$choices = array();
	foreach ( WP_Block_Type_Registry::get_instance()->get_all_registered() as $name => $type ) {
		if ( isset( $type->supports['inserter'] ) && false === $type->supports['inserter'] ) {
			continue;
		}
		$title            = $type->title ? $type->title : $name;
		$choices[ $name ] = $title;

		$variations = method_exists( $type, 'get_variations' ) ? $type->get_variations() : ( isset( $type->variations ) ? $type->variations : array() );
		if ( ! is_array( $variations ) ) {
			continue;
		}
		foreach ( $variations as $variation ) {
			if ( empty( $variation['name'] ) ) {
				continue;
			}
			$scope = isset( $variation['scope'] ) ? (array) $variation['scope'] : array( 'block', 'inserter' );
			if ( ! in_array( 'inserter', $scope, true ) ) {
				continue;
			}
			$choices[ $name . '/' . $variation['name'] ] = ( isset( $variation['title'] ) ? $variation['title'] : $variation['name'] ) . '（' . $title . '）';
		}
	}
	asort( $choices, SORT_NATURAL | SORT_FLAG_CASE );
	return $choices;
}

function qi3dan_render_settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	$fixed   = qi3dan_get_fixed_blocks();
	$choices = qi3dan_block_choices();
	?>
	<div class="wrap">
		<h1>ブロック追加パネル</h1>
		<p>
			ブロック追加パネル（「＋」ボタンで開く小さなパネル）を <strong>横4 × 縦3</strong> に拡張します。<br>
			最上段の4つはここで指定したブロックが常に表示され、2段目・3段目にはよく使うブロックが使用頻度順に並びます。
		</p>
		<form method="post" action="options.php">
			<?php settings_fields( 'qi3dan' ); ?>
			<table class="form-table" role="presentation">
				<?php for ( $i = 0; $i < QI3DAN_SLOTS; $i++ ) : ?>
					<tr>
						<th scope="row"><label for="qi3dan-slot-<?php echo esc_attr( $i ); ?>">最上段 <?php echo esc_html( $i + 1 ); ?> 番目</label></th>
						<td>
							<input
								type="text"
								class="regular-text code"
								id="qi3dan-slot-<?php echo esc_attr( $i ); ?>"
								name="<?php echo esc_attr( QI3DAN_OPTION ); ?>[<?php echo esc_attr( $i ); ?>]"
								value="<?php echo esc_attr( $fixed[ $i ] ); ?>"
								list="qi3dan-blocks"
								placeholder="例: core/paragraph"
								autocomplete="off"
							>
							<?php if ( $fixed[ $i ] && isset( $choices[ $fixed[ $i ] ] ) ) : ?>
								<span class="description">（<?php echo esc_html( $choices[ $fixed[ $i ] ] ); ?>）</span>
							<?php endif; ?>
						</td>
					</tr>
				<?php endfor; ?>
			</table>
			<datalist id="qi3dan-blocks">
				<?php foreach ( $choices as $name => $title ) : ?>
					<option value="<?php echo esc_attr( $name ); ?>"><?php echo esc_html( $title ); ?></option>
				<?php endforeach; ?>
			</datalist>
			<p class="description">
				入力欄をクリックすると候補が表示されます。候補にないブロック（JavaScript のみで登録されたブロックやバリエーション）も
				<code>namespace/block-name</code> または <code>namespace/block-name/variation-name</code> の形式で直接入力できます。<br>
				空欄の枠は、よく使うブロックで自動的に埋められます。挿入できない場所（例: ボタンブロックの中）では固定ブロックは表示されません。
			</p>
			<?php submit_button(); ?>
		</form>
	</div>
	<?php
}

add_action(
	'enqueue_block_editor_assets',
	function () {
		$base = plugin_dir_url( __FILE__ );
		wp_enqueue_script(
			'qi3dan-editor',
			$base . 'assets/editor.js',
			array( 'wp-data', 'wp-element', 'wp-block-editor', 'wp-dom-ready' ),
			QI3DAN_VERSION,
			true
		);
		wp_add_inline_script(
			'qi3dan-editor',
			'window.qi3danConfig = ' . wp_json_encode( array( 'fixed' => array_values( array_filter( qi3dan_get_fixed_blocks() ) ) ) ) . ';',
			'before'
		);
		wp_enqueue_style( 'qi3dan-editor', $base . 'assets/editor.css', array(), QI3DAN_VERSION );
	}
);
