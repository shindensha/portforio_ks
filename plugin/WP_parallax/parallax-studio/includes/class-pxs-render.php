<?php
/**
 * フロントエンド出力（ショートコード・アセット）。
 *
 * @package ParallaxStudio
 */

defined( 'ABSPATH' ) || exit;

class PXS_Render {

	/** 同一ページ内での通し番号。 */
	protected static $instance = 0;

	/** 使用中フォント。 */
	protected static $fonts_used = array();

	/** <head> で読み込み済みのフォント。 */
	protected static $fonts_head = array();

	public static function init() {
		add_shortcode( 'parallax_scene', array( __CLASS__, 'shortcode' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'register_assets' ), 5 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'maybe_enqueue' ), 20 );
		add_action( 'wp_footer', array( __CLASS__, 'print_fonts' ), 5 );

		// ページテンプレート「キャンバス」。
		foreach ( array( 'page', 'post' ) as $pt ) {
			add_filter( "theme_{$pt}_templates", array( __CLASS__, 'add_template' ) );
		}
		add_filter( 'template_include', array( __CLASS__, 'template_include' ), 99 );
	}

	public static function register_assets() {
		wp_register_style( 'pxs-frontend', PXS_URL . 'assets/css/frontend.css', array(), PXS_VERSION );
		wp_register_script( 'pxs-presets', PXS_URL . 'assets/js/presets.js', array(), PXS_VERSION, true );
		wp_register_script( 'pxs-frontend', PXS_URL . 'assets/js/frontend.js', array( 'pxs-presets' ), PXS_VERSION, true );
	}

	/** 本文にシーンがあれば <head> で CSS を読み込む（FOUC 防止）。 */
	public static function maybe_enqueue() {
		if ( ! is_singular() ) {
			return;
		}
		$post = get_post();
		if ( ! $post ) {
			return;
		}
		$ids = self::scene_ids_in_content( $post->post_content );
		if ( empty( $ids ) ) {
			return;
		}
		wp_enqueue_style( 'pxs-frontend' );
		wp_enqueue_script( 'pxs-frontend' );

		// 使用フォントを <head> で読み込む。
		$keys = array();
		foreach ( $ids as $id ) {
			if ( PXS_POST_TYPE === get_post_type( $id ) ) {
				$keys = array_merge( $keys, self::fonts_in_scene( self::get_scene( $id ) ) );
			}
		}
		$keys = array_unique( $keys );
		$url  = self::fonts_url( $keys );
		if ( $url ) {
			wp_enqueue_style( 'pxs-fonts-head', $url, array(), null ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion
			foreach ( $keys as $k ) {
				self::$fonts_head[ $k ] = true;
			}
		}
	}

	/** 本文中のシーンID（ショートコード／ブロック）。 */
	public static function scene_ids_in_content( $content ) {
		$ids = array();
		if ( false !== strpos( $content, '[parallax_scene' ) && preg_match_all( '/\[parallax_scene[^\]]*\bid\s*=\s*["\']?(\d+)/', $content, $m ) ) {
			$ids = array_merge( $ids, array_map( 'intval', $m[1] ) );
		}
		if ( false !== strpos( $content, 'wp:parallax-studio/scene' ) && preg_match_all( '/wp:parallax-studio\/scene\s+\{[^}]*"sceneId"\s*:\s*(\d+)/', $content, $m ) ) {
			$ids = array_merge( $ids, array_map( 'intval', $m[1] ) );
		}
		return array_unique( array_filter( $ids ) );
	}

	public static function shortcode( $atts ) {
		$atts = shortcode_atts( array( 'id' => 0 ), $atts, 'parallax_scene' );
		return self::render_post( (int) $atts['id'] );
	}

	/**
	 * 投稿IDからシーンを出力。
	 */
	public static function render_post( $post_id ) {
		$post = get_post( $post_id );
		if ( ! $post || PXS_POST_TYPE !== $post->post_type ) {
			return current_user_can( 'edit_posts' ) ? '<p style="padding:1em;border:1px dashed #c00;color:#c00">[Parallax Studio] シーンが見つかりません（ID: ' . (int) $post_id . '）</p>' : '';
		}
		if ( 'publish' !== $post->post_status && ! current_user_can( 'edit_post', $post_id ) ) {
			return '';
		}
		$data = self::get_scene( $post_id );

		if ( ! wp_style_is( 'pxs-frontend', 'registered' ) ) {
			self::register_assets();
		}
		wp_enqueue_style( 'pxs-frontend' );
		wp_enqueue_script( 'pxs-frontend' );

		return self::render_scene( $data, 'pxs-' . $post_id );
	}

	public static function get_scene( $post_id ) {
		$raw = get_post_meta( $post_id, PXS_META_KEY, true );
		if ( empty( $raw ) ) {
			return PXS_Data::default_scene();
		}
		return PXS_Data::sanitize_scene( $raw );
	}

	/**
	 * シーン HTML。$data はサニタイズ済みであること。
	 */
	public static function render_scene( $data, $prefix = 'pxs' ) {
		++self::$instance;
		$uid  = $prefix . '-' . self::$instance;
		$sel  = '#' . $uid;
		$set  = $data['settings'];
		$css  = array( 'desktop' => '', 'tablet' => '', 'mobile' => '' );
		$html = '';

		// ---- 背景 ----
		$bgs = '';
		foreach ( $data['backgrounds'] as $i => $bg ) {
			$bgs .= self::render_bg( $bg, $i, $sel, $css );
		}

		// ---- 要素 ----
		$els = '';
		foreach ( $data['elements'] as $el ) {
			$els .= self::render_element( $el, $sel, $css );
		}

		// ---- JS 用設定（コンテンツは含めない） ----
		$cfg = array(
			'settings'    => $set,
			'backgrounds' => array(),
			'elements'    => array(),
		);
		foreach ( $data['backgrounds'] as $bg ) {
			$cfg['backgrounds'][] = array(
				'start'          => $bg['start'],
				'transition'     => $bg['transition'],
				'duration'       => $bg['duration'],
				'easing'         => $bg['easing'],
				'motion'         => $bg['motion'],
				'motionStrength' => $bg['motionStrength'],
			);
		}
		foreach ( $data['elements'] as $el ) {
			$cfg['elements'][] = array(
				'id'       => $el['id'],
				'type'     => $el['type'],
				'start'    => $el['start'],
				'end'      => $el['end'],
				'enter'    => $el['enter'],
				'exit'     => $el['exit'],
				'loop'     => $el['loop'],
				'parallax' => $el['parallax'],
				'video'    => $el['video'],
				'marquee'  => array(
					'dir'   => $el['marquee']['dir'],
					'speed' => $el['marquee']['speed'],
				),
			);
		}

		$style_block  = $css['desktop'];
		$style_block .= $css['tablet'] ? '@media (max-width:1024px){' . $css['tablet'] . '}' : '';
		$style_block .= $css['mobile'] ? '@media (max-width:767px){' . $css['mobile'] . '}' : '';

		$len    = (float) $set['length'];
		$styles = '--pxs-len:' . $len . 'vh;background:' . ( $set['stageBg'] ? $set['stageBg'] : '#000' ) . ';';

		$classes = 'pxs-scene' . ( $set['fullWidth'] ? ' pxs-full alignfull' : '' );

		$html .= '<div id="' . esc_attr( $uid ) . '" class="' . esc_attr( $classes ) . '" style="' . esc_attr( $styles ) . '">';
		$html .= '<style>' . $style_block . '</style>'; // 値はすべてサニタイズ済み。
		$html .= '<div class="pxs-stage"><div class="pxs-bgs">' . $bgs . '</div><div class="pxs-els">' . $els . '</div></div>';
		$html .= '<noscript><style>' . $sel . ' .pxs-el.pxs-hidden{visibility:visible}' . $sel . ' .pxs-bg[data-i="0"]{visibility:visible}</style></noscript>';
		$html .= '<script type="application/json" class="pxs-config">' . wp_json_encode( $cfg, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE ) . '</script>';
		$html .= '</div>';

		return $html;
	}

	protected static function render_bg( $bg, $i, $sel, &$css ) {
		$media_style = '';
		$inner       = '';
		switch ( $bg['type'] ) {
			case 'color':
				$media_style = 'background:' . ( $bg['color'] ? $bg['color'] : 'transparent' ) . ';';
				break;
			case 'gradient':
				$media_style = 'background:' . $bg['gradient'] . ';';
				break;
			case 'image':
				if ( $bg['image'] ) {
					$media_style = 'background-image:url("' . esc_url( $bg['image'] ) . '");background-size:' . $bg['size'] . ';background-position:' . $bg['position'] . ';background-repeat:no-repeat;';
				}
				if ( $bg['imageMobile'] ) {
					$css['mobile'] .= $sel . ' .pxs-bg[data-i="' . (int) $i . '"] .pxs-bg-media{background-image:url("' . esc_url( $bg['imageMobile'] ) . '")}';
				}
				break;
			case 'video':
				$media_style = 'background-color:#000;' . ( $bg['poster'] ? 'background-image:url("' . esc_url( $bg['poster'] ) . '");background-size:cover;background-position:center;' : '' );
				$inner       = self::video_markup( $bg['video'], $bg['poster'], true, $bg['size'], $bg['videoMobile'] );
				break;
		}

		$overlay = '';
		if ( $bg['overlayOpacity'] > 0 && $bg['overlay'] ) {
			$overlay = '<div class="pxs-bg-overlay" style="' . esc_attr( 'background:' . $bg['overlay'] . ';opacity:' . $bg['overlayOpacity'] ) . '"></div>';
		}

		return '<div class="pxs-bg pxs-motion-' . esc_attr( $bg['motion'] ) . '" data-i="' . (int) $i . '">'
			. '<div class="pxs-bg-media" style="' . esc_attr( $media_style ) . '">' . $inner . '</div>'
			. $overlay . '</div>';
	}

	/**
	 * 動画マークアップ（mp4 等 / YouTube / Vimeo）。
	 */
	public static function video_markup( $url, $poster, $bg, $fit = 'cover', $mobile = '', $opts = array() ) {
		if ( ! $url ) {
			return '';
		}
		$opts = wp_parse_args(
			$opts,
			array(
				'autoplay' => true,
				'loop'     => true,
				'muted'    => true,
				'controls' => false,
			)
		);
		$embed = self::embed_url( $url, $bg ? array( 'autoplay' => true, 'loop' => true, 'muted' => true, 'controls' => false ) : $opts );
		if ( $embed ) {
			return '<div class="pxs-embed' . ( $bg ? ' pxs-embed--bg' : '' ) . '"><iframe data-src="' . esc_url( $embed ) . '" title="video" frameborder="0" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen' . ( $bg ? ' tabindex="-1" aria-hidden="true"' : '' ) . '></iframe></div>';
		}
		$attr = ' playsinline preload="' . ( $bg ? 'none' : 'metadata' ) . '"';
		if ( $bg || $opts['muted'] ) {
			$attr .= ' muted';
		}
		if ( $bg || $opts['loop'] ) {
			$attr .= ' loop';
		}
		if ( ! $bg && $opts['controls'] ) {
			$attr .= ' controls';
		}
		if ( $bg || $opts['autoplay'] ) {
			$attr .= ' data-autoplay="1"';
		}
		if ( $poster ) {
			$attr .= ' poster="' . esc_url( $poster ) . '"';
		}
		if ( $mobile ) {
			$attr .= ' data-src-mobile="' . esc_url( $mobile ) . '"';
		}
		return '<video class="pxs-video" src="' . esc_url( $url ) . '"' . $attr . ' style="object-fit:' . esc_attr( 'contain' === $fit ? 'contain' : ( 'fill' === $fit ? 'fill' : 'cover' ) ) . '"></video>';
	}

	public static function embed_url( $url, $o ) {
		if ( preg_match( '~(?:youtube\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/|live/)|youtu\.be/)([A-Za-z0-9_-]{6,20})~', $url, $m ) ) {
			$id = $m[1];
			return add_query_arg(
				array(
					'autoplay'       => $o['autoplay'] ? 1 : 0,
					'mute'           => $o['muted'] ? 1 : 0,
					'loop'           => $o['loop'] ? 1 : 0,
					'playlist'       => $id,
					'controls'       => $o['controls'] ? 1 : 0,
					'playsinline'    => 1,
					'rel'            => 0,
					'modestbranding' => 1,
				),
				'https://www.youtube-nocookie.com/embed/' . $id
			);
		}
		if ( preg_match( '~vimeo\.com/(?:video/)?(\d+)~', $url, $m ) ) {
			$q = array(
				'autoplay' => $o['autoplay'] ? 1 : 0,
				'muted'    => $o['muted'] ? 1 : 0,
				'loop'     => $o['loop'] ? 1 : 0,
			);
			if ( ! $o['controls'] ) {
				$q['background'] = 1;
			}
			return add_query_arg( $q, 'https://player.vimeo.com/video/' . $m[1] );
		}
		return '';
	}

	protected static function render_element( $el, $sel, &$css ) {
		$id = $el['id'];
		$s  = $sel . ' [data-pxs-id="' . $id . '"]';

		$css['desktop'] .= $s . '{' . self::box_css( $el['layout']['desktop'], $el['z'] ) . '}';
		foreach ( array( 'tablet', 'mobile' ) as $dev ) {
			$b = (array) $el['layout'][ $dev ];
			if ( ! empty( $b ) ) {
				$css[ $dev ] .= $s . '{' . self::box_css( $b, null ) . '}';
			}
		}

		if ( '' !== $el['style']['font'] ) {
			self::$fonts_used[ $el['style']['font'] ] = true;
		}

		$content = '';
		switch ( $el['type'] ) {
			case 'text':
				$content = $el['content'];
				break;
			case 'image':
				if ( $el['src'] ) {
					$content = '<img src="' . esc_url( $el['src'] ) . '" alt="' . esc_attr( $el['alt'] ) . '" decoding="async">';
				}
				break;
			case 'video':
				$content = self::video_markup( $el['src'], $el['poster'], false, $el['style']['fit'], '', $el['video'] );
				break;
			case 'marquee':
				$content = self::marquee_markup( $el );
				break;
		}

		$inner = '<div class="pxs-content" style="' . esc_attr( self::content_style( $el ) ) . '">' . $content . '</div>';
		if ( $el['link'] ) {
			$inner = '<a class="pxs-link" href="' . esc_url( $el['link'] ) . '"' . ( $el['linkNew'] ? ' target="_blank" rel="noopener"' : '' ) . '>' . $inner . '</a>';
		}

		return '<div class="pxs-el pxs-el--' . esc_attr( $el['type'] ) . ' pxs-hidden" data-pxs-id="' . esc_attr( $id ) . '">'
			. '<div class="pxs-anim"><div class="pxs-loop">' . $inner . '</div></div></div>';
	}

	public static function marquee_markup( $el ) {
		$m     = $el['marquee'];
		$items = '';
		foreach ( $m['items'] as $it ) {
			if ( 'image' === $it['type'] ) {
				if ( $it['src'] ) {
					$items .= '<span class="pxs-mq-item pxs-mq-img"><img src="' . esc_url( $it['src'] ) . '" alt="' . esc_attr( $it['alt'] ) . '" decoding="async"></span>';
				}
			} else {
				$items .= '<span class="pxs-mq-item pxs-mq-text">' . $it['text'] . '</span>';
			}
		}
		if ( '' === $items ) {
			$items = '<span class="pxs-mq-item pxs-mq-text">MARQUEE TEXT</span>';
		}
		$vars = '--mq-gap:' . (float) $m['gap'] . ';--mq-img:' . (float) $m['imgH'] . ';';
		return '<div class="pxs-marquee pxs-mq-' . esc_attr( $m['dir'] ) . ( $m['pause'] ? ' pxs-mq-pause' : '' ) . '" style="' . esc_attr( $vars ) . '"><div class="pxs-mq-track"><div class="pxs-mq-group">' . $items . '</div></div></div>';
	}

	/** レイアウト CSS（位置・サイズ）。 */
	public static function box_css( $b, $z ) {
		$c = '';
		if ( isset( $b['x'] ) ) {
			$c .= 'left:' . (float) $b['x'] . '%;';
		}
		if ( isset( $b['y'] ) ) {
			$c .= 'top:' . (float) $b['y'] . '%;';
		}
		if ( isset( $b['w'] ) ) {
			$c .= 'width:' . (float) $b['w'] . '%;';
		}
		if ( isset( $b['h'] ) ) {
			$c .= 'height:' . ( $b['h'] > 0 ? (float) $b['h'] . '%' : 'auto' ) . ';';
		}
		if ( isset( $b['r'] ) ) {
			$c .= '--r:' . (float) $b['r'] . ';';
		}
		if ( isset( $b['fs'] ) ) {
			$c .= '--fs:' . (float) $b['fs'] . ';';
		}
		if ( isset( $b['hidden'] ) ) {
			$c .= 'display:' . ( $b['hidden'] ? 'none' : 'block' ) . ';';
		}
		if ( null !== $z ) {
			$c .= 'z-index:' . (int) $z . ';';
		}
		return $c;
	}

	/** .pxs-content のインラインスタイル（editor.js の contentStyle と同じ内容）。 */
	public static function content_style( $el ) {
		$s   = $el['style'];
		$css = array();
		$fonts = PXS_Data::fonts();

		if ( 'image' !== $el['type'] && 'video' !== $el['type'] ) {
			if ( $s['color'] ) {
				$css[] = 'color:' . $s['color'];
			}
			if ( $s['font'] && ! empty( $fonts[ $s['font'] ][1] ) ) {
				$css[] = 'font-family:' . $fonts[ $s['font'] ][1];
			}
			$css[] = 'font-weight:' . $s['fw'];
			if ( $s['italic'] ) {
				$css[] = 'font-style:italic';
			}
			$css[] = 'line-height:' . (float) $s['lh'];
			if ( $s['ls'] ) {
				$css[] = 'letter-spacing:' . (float) $s['ls'] . 'em';
			}
			$css[] = 'text-align:' . $s['align'];
			if ( $s['vertical'] ) {
				$css[] = 'writing-mode:vertical-rl';
				$css[] = 'text-orientation:' . $s['orient'];
			}
			$ts = PXS_Data::text_shadows();
			if ( ! empty( $ts[ $s['tshadow'] ][1] ) ) {
				$css[] = 'text-shadow:' . $ts[ $s['tshadow'] ][1];
			}
		}
		if ( $s['bg'] ) {
			$css[] = 'background:' . $s['bg'];
		}
		if ( $s['pad'] ) {
			$css[] = 'padding:calc(' . (float) $s['pad'] . 'px * var(--pxs-scale,1))';
		}
		if ( $s['radius'] ) {
			$css[] = 'border-radius:calc(' . (float) $s['radius'] . 'px * var(--pxs-scale,1))';
		}
		if ( $s['bw'] ) {
			$css[] = 'border:calc(' . (float) $s['bw'] . 'px * var(--pxs-scale,1)) solid ' . ( $s['bc'] ? $s['bc'] : '#fff' );
		}
		$sh = PXS_Data::shadows();
		if ( ! empty( $sh[ $s['shadow'] ][1] ) ) {
			$css[] = 'box-shadow:' . $sh[ $s['shadow'] ][1];
		}
		$fl = PXS_Data::filters();
		if ( ! empty( $fl[ $s['filter'] ][1] ) ) {
			$css[] = 'filter:' . $fl[ $s['filter'] ][1];
		}
		if ( 'normal' !== $s['blend'] ) {
			$css[] = 'mix-blend-mode:' . $s['blend'];
		}
		if ( $s['opacity'] < 1 ) {
			$css[] = 'opacity:' . (float) $s['opacity'];
		}
		$css[] = '--fit:' . $s['fit'];
		return implode( ';', $css );
	}

	/* ------------------------------------------------------------------
	 * フォント
	 * ------------------------------------------------------------------ */

	public static function fonts_url( $keys ) {
		if ( ! apply_filters( 'pxs_load_google_fonts', true ) ) {
			return '';
		}
		$fonts    = PXS_Data::fonts();
		$families = array();
		foreach ( (array) $keys as $k ) {
			if ( ! empty( $fonts[ $k ][2] ) ) {
				$families[] = 'family=' . $fonts[ $k ][2];
			}
		}
		if ( empty( $families ) ) {
			return '';
		}
		return 'https://fonts.googleapis.com/css2?' . implode( '&', $families ) . '&display=swap';
	}

	public static function fonts_in_scene( $data ) {
		$keys = array();
		foreach ( $data['elements'] as $el ) {
			if ( '' !== $el['style']['font'] ) {
				$keys[ $el['style']['font'] ] = true;
			}
		}
		return array_keys( $keys );
	}

	public static function print_fonts() {
		$keys = array_diff( array_keys( self::$fonts_used ), array_keys( self::$fonts_head ) );
		if ( empty( $keys ) ) {
			return;
		}
		$url = self::fonts_url( $keys );
		if ( $url ) {
			wp_enqueue_style( 'pxs-fonts', $url, array(), null ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion
		}
	}

	/* ------------------------------------------------------------------
	 * キャンバステンプレート
	 * ------------------------------------------------------------------ */

	public static function add_template( $templates ) {
		$templates['pxs-canvas'] = 'Parallax Studio キャンバス（ヘッダー・フッターなし）';
		return $templates;
	}

	public static function template_include( $template ) {
		if ( is_singular() && 'pxs-canvas' === get_page_template_slug() ) {
			return PXS_DIR . 'templates/canvas.php';
		}
		return $template;
	}
}
