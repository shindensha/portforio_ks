<?php
/**
 * シーンデータの定義・初期値・サニタイズ。
 *
 * @package ParallaxStudio
 */

defined( 'ABSPATH' ) || exit;

class PXS_Data {

	const TYPES   = array( 'text', 'image', 'video', 'marquee', 'shape' );
	const DEVICES = array( 'desktop', 'tablet', 'mobile' );

	/**
	 * フォント一覧: key => [ラベル, CSS font-family, Google Fonts family パラメータ|null]
	 */
	public static function fonts() {
		$fonts = array(
			''                => array( 'テーマに従う', '', null ),
			'sans'            => array( 'ゴシック（端末標準）', '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP",Meiryo,sans-serif', null ),
			'serif'           => array( '明朝（端末標準）', '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif', null ),
			'noto-sans-jp'    => array( 'Noto Sans JP', '"Noto Sans JP",sans-serif', 'Noto+Sans+JP:wght@300;400;500;700;900' ),
			'noto-serif-jp'   => array( 'Noto Serif JP', '"Noto Serif JP",serif', 'Noto+Serif+JP:wght@400;600;700;900' ),
			'zen-maru'        => array( 'Zen Maru Gothic', '"Zen Maru Gothic",sans-serif', 'Zen+Maru+Gothic:wght@400;500;700' ),
			'm-plus-rounded'  => array( 'M PLUS Rounded 1c', '"M PLUS Rounded 1c",sans-serif', 'M+PLUS+Rounded+1c:wght@400;700;800' ),
			'shippori-mincho' => array( 'Shippori Mincho', '"Shippori Mincho",serif', 'Shippori+Mincho:wght@400;600;800' ),
			'zen-old-mincho'  => array( 'Zen Old Mincho', '"Zen Old Mincho",serif', 'Zen+Old+Mincho:wght@400;700;900' ),
			'kaisei-decol'    => array( 'Kaisei Decol', '"Kaisei Decol",serif', 'Kaisei+Decol:wght@400;700' ),
			'klee-one'        => array( 'Klee One（手書き風）', '"Klee One",cursive', 'Klee+One:wght@400;600' ),
			'yusei-magic'     => array( 'Yusei Magic（マジック風）', '"Yusei Magic",sans-serif', 'Yusei+Magic' ),
			'dela-gothic'     => array( 'Dela Gothic One（極太）', '"Dela Gothic One",sans-serif', 'Dela+Gothic+One' ),
			'reggae-one'      => array( 'Reggae One', '"Reggae One",sans-serif', 'Reggae+One' ),
			'montserrat'      => array( 'Montserrat', '"Montserrat",sans-serif', 'Montserrat:wght@300;400;700;900' ),
			'oswald'          => array( 'Oswald', '"Oswald",sans-serif', 'Oswald:wght@300;400;700' ),
			'bebas'           => array( 'Bebas Neue', '"Bebas Neue",sans-serif', 'Bebas+Neue' ),
			'playfair'        => array( 'Playfair Display', '"Playfair Display",serif', 'Playfair+Display:wght@400;700;900' ),
			'cormorant'       => array( 'Cormorant Garamond', '"Cormorant Garamond",serif', 'Cormorant+Garamond:wght@400;600;700' ),
			'mono'            => array( '等幅', 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace', null ),
		);
		return apply_filters( 'pxs_fonts', $fonts );
	}

	public static function shadows() {
		return array(
			'none'   => array( 'なし', '' ),
			'soft'   => array( 'やわらか', '0 10px 30px rgba(0,0,0,.18)' ),
			'medium' => array( 'ふつう', '0 14px 40px rgba(0,0,0,.3)' ),
			'strong' => array( '強い', '0 24px 70px rgba(0,0,0,.5)' ),
			'glow'   => array( '発光', '0 0 40px rgba(255,255,255,.55)' ),
		);
	}

	public static function text_shadows() {
		return array(
			'none'    => array( 'なし', '' ),
			'soft'    => array( 'やわらか', '0 2px 10px rgba(0,0,0,.4)' ),
			'strong'  => array( '強い', '0 4px 18px rgba(0,0,0,.7)' ),
			'outline' => array( '縁取り', '-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000' ),
			'glow'    => array( '発光', '0 0 12px currentColor' ),
			'neon'    => array( 'ネオン', '0 0 4px #fff,0 0 12px currentColor,0 0 28px currentColor' ),
			'retro'   => array( 'レトロ', '3px 3px 0 rgba(0,0,0,.35)' ),
		);
	}

	public static function filters() {
		return array(
			'none'      => array( 'なし', '' ),
			'grayscale' => array( 'モノクロ', 'grayscale(1)' ),
			'sepia'     => array( 'セピア', 'sepia(.8)' ),
			'vintage'   => array( 'ヴィンテージ', 'sepia(.4) contrast(1.1) saturate(.8) brightness(1.05)' ),
			'blur'      => array( 'ぼかし', 'blur(4px)' ),
			'bright'    => array( '明るく', 'brightness(1.2)' ),
			'dark'      => array( '暗く', 'brightness(.6)' ),
			'contrast'  => array( 'コントラスト強', 'contrast(1.35)' ),
			'vivid'     => array( '鮮やか', 'saturate(1.7)' ),
			'invert'    => array( '反転', 'invert(1)' ),
		);
	}

	public static function blends() {
		return array( 'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'soft-light', 'difference', 'exclusion' );
	}

	/**
	 * 新規シーンの初期データ。
	 */
	public static function default_scene() {
		return self::sanitize_scene(
			array(
				'settings'    => array(),
				'backgrounds' => array(
					array(
						'id'       => 'bg1',
						'type'     => 'gradient',
						'gradient' => 'linear-gradient(160deg, #0f172a 0%, #1e3a8a 100%)',
						'start'    => 0,
					),
					array(
						'id'         => 'bg2',
						'type'       => 'gradient',
						'gradient'   => 'linear-gradient(160deg, #3b0764 0%, #be185d 100%)',
						'start'      => 50,
						'transition' => 'circle',
						'duration'   => 1200,
					),
				),
				'elements'    => array(
					array(
						'id'       => 'e1',
						'type'     => 'text',
						'name'     => 'タイトル',
						'content'  => 'Parallax Studio',
						'start'    => 0,
						'end'      => 45,
						'enter'    => array( 'type' => 'tracking-out', 'duration' => 1400 ),
						'exit'     => array( 'type' => 'fade-down', 'duration' => 700 ),
						'loop'     => array( 'type' => 'float' ),
						'parallax' => array( 'y' => 30 ),
						'style'    => array(
							'font'  => 'montserrat',
							'fw'    => '900',
							'align' => 'center',
						),
						'layout'   => array(
							'desktop' => array( 'x' => 15, 'y' => 38, 'w' => 70, 'fs' => 110 ),
							'mobile'  => array( 'x' => 5, 'w' => 90, 'fs' => 44 ),
						),
						'z'        => 2,
					),
					array(
						'id'      => 'e2',
						'type'    => 'text',
						'name'    => 'サブテキスト',
						'content' => 'スクロールで物語が動き出す',
						'start'   => 55,
						'end'     => 100,
						'enter'   => array(
							'type'    => 'fade-up',
							'split'   => 'chars',
							'stagger' => 60,
						),
						'style'   => array(
							'font'  => 'shippori-mincho',
							'align' => 'center',
						),
						'layout'  => array(
							'desktop' => array( 'x' => 20, 'y' => 45, 'w' => 60, 'fs' => 44 ),
							'mobile'  => array( 'x' => 5, 'w' => 90, 'fs' => 24 ),
						),
						'z'       => 1,
					),
				),
			)
		);
	}

	/* ------------------------------------------------------------------
	 * サニタイズ
	 * ------------------------------------------------------------------ */

	public static function sanitize_scene( $raw ) {
		if ( is_string( $raw ) ) {
			$raw = json_decode( $raw, true );
		}
		if ( ! is_array( $raw ) ) {
			$raw = array();
		}

		$s   = self::arr( $raw, 'settings' );
		$out = array(
			'version'     => 1,
			'settings'    => array(
				'length'       => self::num( $s, 'length', 50, 5000, 300 ),
				'lengthTablet' => self::num( $s, 'lengthTablet', 0, 5000, 0 ),
				'lengthMobile' => self::num( $s, 'lengthMobile', 0, 5000, 0 ),
				'smooth'       => self::num( $s, 'smooth', 0, 0.95, 0.12 ),
				'speed'        => self::num( $s, 'speed', 0, 3, 1 ),
				'fullWidth'    => self::bool( $s, 'fullWidth', true ),
				'offset'       => self::num( $s, 'offset', 0, 400, 0 ),
				'autoScale'    => self::bool( $s, 'autoScale', true ),
				'reduceMotion' => self::bool( $s, 'reduceMotion', true ),
				'stageBg'      => self::color( self::get( $s, 'stageBg' ), '#000000' ),
			),
			'backgrounds' => array(),
			'elements'    => array(),
		);

		foreach ( array_slice( self::arr( $raw, 'backgrounds' ), 0, 50 ) as $bg ) {
			if ( is_array( $bg ) ) {
				$out['backgrounds'][] = self::sanitize_bg( $bg );
			}
		}
		if ( empty( $out['backgrounds'] ) ) {
			$out['backgrounds'][] = self::sanitize_bg( array( 'id' => 'bg1' ) );
		}
		usort(
			$out['backgrounds'],
			function ( $a, $b ) {
				return $a['start'] <=> $b['start'];
			}
		);
		// 最初の背景は常に 0% から。
		$out['backgrounds'][0]['start'] = 0;

		foreach ( array_slice( self::arr( $raw, 'elements' ), 0, 300 ) as $el ) {
			if ( is_array( $el ) ) {
				$e = self::sanitize_element( $el );
				if ( $e ) {
					$out['elements'][] = $e;
				}
			}
		}

		return $out;
	}

	public static function sanitize_bg( $b ) {
		$type = self::in( self::get( $b, 'type' ), array( 'color', 'gradient', 'image', 'video' ), 'color' );
		return array(
			'id'             => self::id( self::get( $b, 'id' ) ),
			'type'           => $type,
			'color'          => self::color( self::get( $b, 'color' ), '#111827' ),
			'gradient'       => self::gradient( self::get( $b, 'gradient' ), 'linear-gradient(180deg, #0f172a 0%, #334155 100%)' ),
			'image'          => self::url( self::get( $b, 'image' ) ),
			'imageMobile'    => self::url( self::get( $b, 'imageMobile' ) ),
			'video'          => self::url( self::get( $b, 'video' ) ),
			'videoMobile'    => self::url( self::get( $b, 'videoMobile' ) ),
			'poster'         => self::url( self::get( $b, 'poster' ) ),
			'size'           => self::in( self::get( $b, 'size' ), array( 'cover', 'contain', 'auto' ), 'cover' ),
			'position'       => self::in( self::get( $b, 'position' ), self::positions(), 'center center' ),
			'overlay'        => self::color( self::get( $b, 'overlay' ), '#000000' ),
			'overlayOpacity' => self::num( $b, 'overlayOpacity', 0, 1, 0 ),
			'start'          => self::num( $b, 'start', 0, 100, 0 ),
			'transition'     => self::slug( self::get( $b, 'transition' ), 'fade' ),
			'duration'       => self::num( $b, 'duration', 0, 10000, 1000, true ),
			'easing'         => self::slug( self::get( $b, 'easing' ), 'ease-in-out' ),
			'motion'         => self::in( self::get( $b, 'motion' ), array( 'none', 'parallax', 'kenburns', 'zoom-in', 'zoom-out', 'drift' ), 'none' ),
			'motionStrength' => self::num( $b, 'motionStrength', 0, 100, 50 ),
		);
	}

	public static function sanitize_element( $e ) {
		$type = self::in( self::get( $e, 'type' ), self::TYPES, '' );
		if ( '' === $type ) {
			return null;
		}
		$start = self::num( $e, 'start', 0, 100, 0 );
		$end   = self::num( $e, 'end', 0, 100, 100 );
		if ( $end < $start ) {
			$end = $start;
		}

		$v  = self::arr( $e, 'video' );
		$mq = self::arr( $e, 'marquee' );
		$px = self::arr( $e, 'parallax' );
		$lp = self::arr( $e, 'loop' );
		$st = self::arr( $e, 'style' );
		$ly = self::arr( $e, 'layout' );

		$items = array();
		foreach ( array_slice( self::arr( $mq, 'items' ), 0, 40 ) as $it ) {
			if ( ! is_array( $it ) ) {
				continue;
			}
			$it_type = self::in( self::get( $it, 'type' ), array( 'text', 'image' ), 'text' );
			$items[] = array(
				'type' => $it_type,
				'text' => wp_kses_post( (string) self::get( $it, 'text', '' ) ),
				'src'  => self::url( self::get( $it, 'src' ) ),
				'alt'  => sanitize_text_field( (string) self::get( $it, 'alt', '' ) ),
			);
		}

		$defaults_fs = 'text' === $type ? 32 : 24;

		$out = array(
			'id'       => self::id( self::get( $e, 'id' ) ),
			'type'     => $type,
			'name'     => mb_substr( sanitize_text_field( (string) self::get( $e, 'name', '' ) ), 0, 60 ),
			'content'  => mb_substr( wp_kses_post( (string) self::get( $e, 'content', '' ) ), 0, 30000 ),
			'src'      => self::url( self::get( $e, 'src' ) ),
			'alt'      => sanitize_text_field( (string) self::get( $e, 'alt', '' ) ),
			'poster'   => self::url( self::get( $e, 'poster' ) ),
			'link'     => self::url( self::get( $e, 'link' ) ),
			'linkNew'  => self::bool( $e, 'linkNew', false ),
			'video'    => array(
				'autoplay' => self::bool( $v, 'autoplay', true ),
				'loop'     => self::bool( $v, 'loop', true ),
				'muted'    => self::bool( $v, 'muted', true ),
				'controls' => self::bool( $v, 'controls', false ),
			),
			'marquee'  => array(
				'items' => $items,
				'dir'   => self::in( self::get( $mq, 'dir' ), array( 'left', 'right', 'up', 'down' ), 'left' ),
				'speed' => self::num( $mq, 'speed', 5, 2000, 80 ),
				'gap'   => self::num( $mq, 'gap', 0, 600, 48 ),
				'imgH'  => self::num( $mq, 'imgH', 10, 1200, 140 ),
				'pause' => self::bool( $mq, 'pause', false ),
			),
			'start'    => $start,
			'end'      => $end,
			'enter'    => self::sanitize_anim( self::arr( $e, 'enter' ), 'fade-up' ),
			'exit'     => self::sanitize_anim( self::arr( $e, 'exit' ), 'fade' ),
			'loop'     => array(
				'type'     => self::slug( self::get( $lp, 'type' ), 'none' ),
				'duration' => self::num( $lp, 'duration', 0, 60000, 0, true ),
				'delay'    => self::num( $lp, 'delay', 0, 20000, 0, true ),
				'strength' => self::num( $lp, 'strength', 0, 5, 1 ),
			),
			'parallax' => array(
				'y'       => self::num( $px, 'y', -400, 400, 0 ),
				'x'       => self::num( $px, 'x', -400, 400, 0 ),
				'rotate'  => self::num( $px, 'rotate', -1440, 1440, 0 ),
				'scale'   => self::num( $px, 'scale', -200, 500, 0 ),
				'opacity' => self::in( self::get( $px, 'opacity' ), array( 'none', 'in', 'out', 'inout' ), 'none' ),
			),
			'style'    => array(
				'color'    => self::color( self::get( $st, 'color' ), '#ffffff' ),
				'font'     => self::in( self::get( $st, 'font' ), array_keys( self::fonts() ), '' ),
				'fw'       => self::in( (string) self::get( $st, 'fw' ), array( '100', '200', '300', '400', '500', '600', '700', '800', '900' ), '400' ),
				'italic'   => self::bool( $st, 'italic', false ),
				'lh'       => self::num( $st, 'lh', 0.6, 4, 1.5 ),
				'ls'       => self::num( $st, 'ls', -0.5, 2, 0 ),
				'align'    => self::in( self::get( $st, 'align' ), array( 'left', 'center', 'right', 'justify' ), 'left' ),
				'vertical' => self::bool( $st, 'vertical', false ),
				'orient'   => self::in( self::get( $st, 'orient' ), array( 'mixed', 'upright' ), 'mixed' ),
				'bg'       => self::bgval( self::get( $st, 'bg' ) ),
				'pad'      => self::num( $st, 'pad', 0, 400, 0 ),
				'radius'   => self::num( $st, 'radius', 0, 1000, 0 ),
				'bw'       => self::num( $st, 'bw', 0, 50, 0 ),
				'bc'       => self::color( self::get( $st, 'bc' ), '#ffffff' ),
				'shadow'   => self::in( self::get( $st, 'shadow' ), array_keys( self::shadows() ), 'none' ),
				'tshadow'  => self::in( self::get( $st, 'tshadow' ), array_keys( self::text_shadows() ), 'none' ),
				'filter'   => self::in( self::get( $st, 'filter' ), array_keys( self::filters() ), 'none' ),
				'blend'    => self::in( self::get( $st, 'blend' ), self::blends(), 'normal' ),
				'opacity'  => self::num( $st, 'opacity', 0, 1, 1 ),
				'fit'      => self::in( self::get( $st, 'fit' ), array( 'cover', 'contain', 'fill' ), 'cover' ),
			),
			'layout'   => array(
				'desktop' => self::sanitize_box( self::arr( $ly, 'desktop' ), true, $defaults_fs ),
				'tablet'  => self::sanitize_box( self::arr( $ly, 'tablet' ), false, $defaults_fs ),
				'mobile'  => self::sanitize_box( self::arr( $ly, 'mobile' ), false, $defaults_fs ),
			),
			'z'        => (int) self::num( $e, 'z', 0, 9999, 1, true ),
		);

		if ( '' === $out['id'] ) {
			$out['id'] = 'e' . wp_generate_password( 8, false, false );
		}
		return $out;
	}

	public static function sanitize_anim( $a, $def_type ) {
		return array(
			'type'     => self::slug( self::get( $a, 'type' ), $def_type ),
			'mode'     => self::in( self::get( $a, 'mode' ), array( 'time', 'scroll' ), 'time' ),
			'duration' => self::num( $a, 'duration', 0, 20000, 900, true ),
			'delay'    => self::num( $a, 'delay', 0, 20000, 0, true ),
			'easing'   => self::slug( self::get( $a, 'easing' ), 'ease-out-cubic' ),
			'length'   => self::num( $a, 'length', 0.5, 100, 10 ),
			'dist'     => self::num( $a, 'dist', 0, 2000, 60 ),
			'split'    => self::in( self::get( $a, 'split' ), array( 'none', 'chars', 'words' ), 'none' ),
			'stagger'  => self::num( $a, 'stagger', 0, 2000, 50, true ),
		);
	}

	public static function sanitize_box( $b, $full, $def_fs ) {
		$spec = array(
			'x'  => array( -200, 300, 10 ),
			'y'  => array( -200, 300, 10 ),
			'w'  => array( 1, 400, 40 ),
			'h'  => array( 0, 400, 0 ),
			'r'  => array( -360, 360, 0 ),
			'fs' => array( 4, 800, $def_fs ),
		);
		$out = array();
		foreach ( $spec as $k => $r ) {
			if ( $full || ( isset( $b[ $k ] ) && is_numeric( $b[ $k ] ) ) ) {
				$out[ $k ] = round( self::num( $b, $k, $r[0], $r[1], $r[2] ), 3 );
			}
		}
		if ( $full || isset( $b['hidden'] ) ) {
			$out['hidden'] = self::bool( $b, 'hidden', false );
		}
		return $full ? $out : ( empty( $out ) ? new stdClass() : $out );
	}

	public static function positions() {
		return array( 'center center', 'center top', 'center bottom', 'left center', 'right center', 'left top', 'right top', 'left bottom', 'right bottom' );
	}

	/* ------------------------------------------------------------------
	 * ヘルパー
	 * ------------------------------------------------------------------ */

	public static function get( $a, $k, $def = null ) {
		return ( is_array( $a ) && array_key_exists( $k, $a ) ) ? $a[ $k ] : $def;
	}

	public static function arr( $a, $k ) {
		$v = self::get( $a, $k );
		return is_array( $v ) ? $v : array();
	}

	public static function num( $a, $k, $min, $max, $def, $int = false ) {
		$v = self::get( $a, $k );
		if ( ! is_numeric( $v ) ) {
			return $def;
		}
		$v = (float) $v;
		$v = max( $min, min( $max, $v ) );
		return $int ? (int) round( $v ) : $v;
	}

	public static function bool( $a, $k, $def ) {
		$v = self::get( $a, $k );
		if ( null === $v ) {
			return $def;
		}
		return filter_var( $v, FILTER_VALIDATE_BOOLEAN );
	}

	public static function in( $v, $allowed, $def ) {
		return in_array( $v, $allowed, true ) ? $v : $def;
	}

	public static function slug( $v, $def ) {
		return ( is_string( $v ) && preg_match( '/^[a-z0-9-]{1,40}$/', $v ) ) ? $v : $def;
	}

	public static function id( $v ) {
		return substr( preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $v ), 0, 40 );
	}

	public static function url( $v ) {
		if ( ! is_string( $v ) || '' === trim( $v ) ) {
			return '';
		}
		return esc_url_raw( trim( $v ), array( 'http', 'https' ) );
	}

	public static function color( $v, $def ) {
		if ( ! is_string( $v ) ) {
			return $def;
		}
		$v = trim( $v );
		if ( '' === $v ) {
			return '';
		}
		if ( preg_match( '/^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%\/]+\)|hsla?\([\d\s.,%\/deg]+\)|transparent|currentColor)$/', $v ) ) {
			return $v;
		}
		return $def;
	}

	public static function gradient( $v, $def ) {
		if ( ! is_string( $v ) ) {
			return $def;
		}
		$v = trim( $v );
		if ( strlen( $v ) > 600 || false !== stripos( $v, 'url' ) || false !== stripos( $v, 'expression' ) ) {
			return $def;
		}
		if ( preg_match( '/^(repeating-)?(linear|radial|conic)-gradient\([a-zA-Z0-9#%.,\s()\-]+\)$/', $v ) ) {
			return $v;
		}
		return $def;
	}

	/** 色またはグラデーション（要素背景用）。空文字は「なし」。 */
	public static function bgval( $v ) {
		if ( ! is_string( $v ) || '' === trim( $v ) ) {
			return '';
		}
		$c = self::color( $v, null );
		if ( null !== $c ) {
			return $c;
		}
		return (string) self::gradient( $v, '' );
	}
}
