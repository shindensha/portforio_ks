<?php
/**
 * "WP-NECO → ひな形からサイトを作る" (presentation release §1).
 *
 * A site template ("小さなお店・事業紹介") is a definition of page roles, the theme patterns
 * each page is built from, the texts in those patterns that are replaced with the user's
 * materials, the materials that are required, and the roles of links (予約先, 店舗案内).
 * One input of 店名・紹介文・画像・問い合わせ先 is written into every page.
 *
 * Steps, each one an explicit action of the user:
 *   1. plan    — what will be made (pages, navigation, home page); nothing is written.
 *   2. build   — the pages are created as drafts. Idempotent: the request id given by the
 *                screen and the role of each page are stored with the page, so a retry after
 *                an error resumes and never creates a page twice.
 *   3. cancel  — removes the drafts of this request that nobody edited since (edited ones
 *                are kept and listed).
 *   4. apply   — a separate confirmation: publish, use the top page as the home page, and /
 *                or create a new navigation menu. Nothing existing is overwritten unless the
 *                user says so (replacing the current home page needs its own flag).
 *
 * REST (namespace neco/v1):
 *   GET  /site-builder         templates, current home page, recent requests
 *   POST /site-builder/plan    { template, scope, sections, materials }
 *   POST /site-builder/build   { request, template, scope, sections, materials }
 *   POST /site-builder/cancel  { request }
 *   POST /site-builder/apply   { request, publish, home, replaceHome, nav }
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Studio;

use WPNeco\Core\Admin\AdminPage;
use WP_Error;
use WP_REST_Request;
use WP_REST_Server;

defined( 'ABSPATH' ) || exit;

/**
 * Site builder: templates → draft pages → explicit apply.
 */
final class SiteBuilder {

	public const PAGE      = 'neco-site-builder';
	public const HANDLE    = 'neco-site-builder';
	public const OPTION    = 'neco_site_builder_requests';
	public const META      = '_neco_builder_request';
	public const META_ROLE = '_neco_builder_role';
	public const META_HASH = '_neco_builder_hash';
	public const META_WHY  = '_neco_builder_sections';

	/** Requests kept for resuming / cancelling. */
	private const KEEP = 20;

	/**
	 * Attach hooks.
	 */
	public function hooks(): void {
		add_action( 'admin_menu', array( $this, 'menu' ), 16 );
		add_action( 'rest_api_init', array( $this, 'routes' ) );
		add_action( 'init', array( $this, 'register_meta' ) );
	}

	/**
	 * The reasons of the sections are readable in the editor (「このデザインの理由」).
	 */
	public function register_meta(): void {
		register_post_meta(
			'page',
			self::META_WHY,
			array(
				'type'          => 'string',
				'single'        => true,
				'show_in_rest'  => true,
				'auth_callback' => static fn(): bool => current_user_can( 'edit_pages' ),
			)
		);
	}

	/* ------------------------------------------------------------ template */

	/**
	 * Site templates.
	 *
	 * Sections: pattern slug, whether it can be left out, the texts replaced (pattern text →
	 * material key or fixed text), and the reason of its design (shown in the editor and the
	 * lessons).
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function templates(): array {
		return array(
			'small-shop' => array(
				'id'          => 'small-shop',
				'title'       => __( '小さなお店・事業紹介', 'wp-neco' ),
				'description' => __( 'カフェ・美容室・教室・工房など、来てほしいお客様に「どんなお店か」と「予約の仕方」を伝えるサイト。スマホで読まれる前提の作りです。', 'wp-neco' ),
				'scopes'      => array(
					'top'  => __( 'トップ1ページだけ作る', 'wp-neco' ),
					'full' => __( 'トップ＋店舗案内＋お問い合わせを作る', 'wp-neco' ),
				),
				'materials'   => array(
					array(
						'key'      => 'shopName',
						'label'    => __( '店名', 'wp-neco' ),
						'required' => true,
						'example'  => __( '猫と珈琲 こはる', 'wp-neco' ),
					),
					array(
						'key'      => 'tagline',
						'label'    => __( 'キャッチコピー（大見出し）', 'wp-neco' ),
						'required' => true,
						'example'  => __( '路地裏の、ひと息つける場所。', 'wp-neco' ),
					),
					array(
						'key'       => 'intro',
						'label'     => __( '紹介文（1〜2文）', 'wp-neco' ),
						'required'  => true,
						'multiline' => true,
						'example'   => __( '自家焙煎のコーヒーと手作りの焼き菓子のお店です。1人でもゆっくり過ごせる席をご用意しています。', 'wp-neco' ),
					),
					array(
						'key'   => 'image',
						'label' => __( 'お店の写真', 'wp-neco' ),
						'type'  => 'image',
					),
					array(
						'key'     => 'reserveUrl',
						'label'   => __( '予約ページのURL（予約サービスなど）', 'wp-neco' ),
						'type'    => 'url',
						'example' => 'https://',
					),
					array(
						'key'     => 'phone',
						'label'   => __( '電話番号', 'wp-neco' ),
						'example' => '03-0000-0000',
					),
					array(
						'key'   => 'email',
						'label' => __( 'メールアドレス', 'wp-neco' ),
						'type'  => 'email',
					),
					array(
						'key'     => 'address',
						'label'   => __( '住所', 'wp-neco' ),
						'example' => __( '東京都○○区○○ 1-2-3', 'wp-neco' ),
					),
					array(
						'key'     => 'hours',
						'label'   => __( '営業時間・定休日', 'wp-neco' ),
						'example' => __( '11:00〜19:00（火曜定休）', 'wp-neco' ),
					),
					array(
						'key'     => 'feature1',
						'label'   => __( 'こだわり1（見出し｜説明）', 'wp-neco' ),
						'example' => __( '自家焙煎｜毎朝、店内で少しずつ焙煎しています。', 'wp-neco' ),
					),
					array(
						'key'     => 'feature2',
						'label'   => __( 'こだわり2（見出し｜説明）', 'wp-neco' ),
						'example' => __( '焼き菓子｜季節の果物を使った焼き菓子を毎日焼いています。', 'wp-neco' ),
					),
					array(
						'key'     => 'feature3',
						'label'   => __( 'こだわり3（見出し｜説明）', 'wp-neco' ),
						'example' => __( 'ひとり席｜窓際のカウンターで、静かに過ごせます。', 'wp-neco' ),
					),
				),
				'sections'    => array(
					'hero'     => array(
						'label'    => __( 'ヒーロー（店名・キャッチコピー・予約ボタン）', 'wp-neco' ),
						'required' => true,
						'why'      => __( '最初の画面で「何のお店か」と「次に何をすればいいか（予約）」が分かるように、大見出しと予約ボタンを並べています。スマホでもスクロールせずにボタンが見えます。', 'wp-neco' ),
						'lesson'   => 'action',
					),
					'features' => array(
						'label'    => __( 'こだわり・サービス（カード3枚）', 'wp-neco' ),
						'required' => false,
						'why'      => __( '同じ形のカードに「見出し＋短い説明」をそろえると、読む人は比べながら流し読みできます。カード同士の間隔より、カードの中の余白を広くしてまとまりを見せています。', 'wp-neco' ),
						'lesson'   => 'group',
					),
					'info'     => array(
						'label'    => __( '店舗情報（住所・営業時間・電話）', 'wp-neco' ),
						'required' => false,
						'why'      => __( '来店前に確かめたい情報を表にまとめ、見出し→項目名→内容の順で読めるようにしています。', 'wp-neco' ),
						'lesson'   => 'order',
					),
					'reserve'  => array(
						'label'    => __( '予約・問い合わせの帯', 'wp-neco' ),
						'required' => true,
						'why'      => __( '読み終えた人が迷わないよう、ページの最後に色の帯で予約ボタンをもう一度置いています。スマホでは親指で押しやすい大きさです。', 'wp-neco' ),
						'lesson'   => 'device',
					),
				),
				'pages'       => array(
					'home'    => array(
						'title' => __( 'トップ', 'wp-neco' ),
						'slug'  => 'home',
						'scope' => 'top',
					),
					'about'   => array(
						'title' => __( '店舗案内', 'wp-neco' ),
						'slug'  => 'about',
						'scope' => 'full',
					),
					'contact' => array(
						'title' => __( 'ご予約・お問い合わせ', 'wp-neco' ),
						'slug'  => 'contact',
						'scope' => 'full',
					),
				),
			),
		);
	}

	/**
	 * Clean materials (only known keys, texts without tags).
	 *
	 * @param mixed               $raw      Raw materials.
	 * @param array<string,mixed> $template Template.
	 * @return array<string,mixed>
	 */
	public static function materials( $raw, array $template ): array {
		$out = array();
		$raw = is_array( $raw ) ? $raw : array();
		foreach ( $template['materials'] as $field ) {
			$key   = $field['key'];
			$value = $raw[ $key ] ?? '';
			$type  = $field['type'] ?? 'text';
			if ( 'image' === $type ) {
				$id  = is_array( $value ) ? absint( $value['id'] ?? 0 ) : absint( $value );
				$url = $id ? (string) wp_get_attachment_image_url( $id, 'large' ) : '';
				if ( '' === $url && is_array( $value ) && ! empty( $value['url'] ) ) {
					$url = esc_url_raw( (string) $value['url'] );
				}
				$out[ $key ] = '' === $url ? null : array(
					'id'  => $id,
					'url' => $url,
				);
				continue;
			}
			$value = is_scalar( $value ) ? (string) $value : '';
			if ( 'url' === $type ) {
				$value = esc_url_raw( trim( $value ), array( 'http', 'https' ) );
			} elseif ( 'email' === $type ) {
				$value = sanitize_email( $value );
			} elseif ( ! empty( $field['multiline'] ) ) {
				$value = sanitize_textarea_field( $value );
			} else {
				$value = sanitize_text_field( $value );
			}
			$out[ $key ] = mb_substr( trim( $value ), 0, 400 );
		}
		return $out;
	}

	/**
	 * Required materials that are empty.
	 *
	 * @param array<string,mixed> $materials Clean materials.
	 * @param array<string,mixed> $template  Template.
	 * @param string[]            $sections Selected sections.
	 * @return array<int,array{key:string,label:string}>
	 */
	public static function missing( array $materials, array $template, array $sections = array() ): array {
		$out = array();
		foreach ( $template['materials'] as $field ) {
			if ( ! empty( $field['required'] ) && empty( $materials[ $field['key'] ] ) ) {
				$out[] = array(
					'key'   => $field['key'],
					'label' => $field['label'],
				);
			}
		}
		if ( empty( $materials['reserveUrl'] ) && empty( $materials['email'] ) && empty( $materials['phone'] ) ) {
			$out[] = array(
				'key'   => 'reserveUrl',
				'label' => __( '予約URL、電話番号、メールアドレスのいずれか', 'wp-neco' ),
			);
		}
		if ( in_array( 'features', $sections, true ) ) {
			foreach ( array( 'feature1', 'feature2', 'feature3' ) as $key ) {
				if ( empty( $materials[ $key ] ) ) {
					$out[] = array(
						'key'   => $key,
						'label' => $template['materials'][ array_search( $key, array_column( $template['materials'], 'key' ), true ) ]['label'],
					);
				}
			}
		}
		return $out;
	}

	/**
	 * Sections that will be built (required ones always, optional ones when chosen).
	 *
	 * @param mixed               $chosen   Section ids the user kept.
	 * @param array<string,mixed> $template Template.
	 * @return string[]
	 */
	public static function sections( $chosen, array $template ): array {
		$chosen = is_array( $chosen ) ? array_map( 'strval', $chosen ) : array_keys( $template['sections'] );
		$out    = array();
		foreach ( $template['sections'] as $id => $section ) {
			if ( ! empty( $section['required'] ) || in_array( $id, $chosen, true ) ) {
				$out[] = $id;
			}
		}
		return $out;
	}

	/**
	 * Pages of a scope.
	 *
	 * @param string              $scope    "top" or "full".
	 * @param array<string,mixed> $template Template.
	 * @return array<string,array<string,string>>
	 */
	public static function pages( string $scope, array $template ): array {
		return array_filter(
			$template['pages'],
			static fn( array $page ): bool => 'top' === $page['scope'] || 'full' === $scope
		);
	}

	/* ------------------------------------------------------------- content */

	/**
	 * Markup of a theme pattern.
	 *
	 * @param string $slug Pattern slug without the namespace.
	 */
	public static function pattern( string $slug ): string {
		if ( class_exists( '\WP_Block_Patterns_Registry' ) ) {
			$pattern = \WP_Block_Patterns_Registry::get_instance()->get_registered( 'wp-neco/' . $slug );
			if ( is_array( $pattern ) && ! empty( $pattern['content'] ) ) {
				return (string) $pattern['content'];
			}
		}
		return '';
	}

	/**
	 * Replace texts of a pattern. Texts are escaped for HTML; a missing text leaves the
	 * pattern unchanged (the placeholder stays visible, never broken markup).
	 *
	 * @param string               $markup  Pattern markup.
	 * @param array<string,string> $replace Pattern text → new (already escaped) text.
	 */
	public static function fill( string $markup, array $replace ): string {
		return strtr( $markup, $replace );
	}

	/**
	 * A feature material "見出し｜説明".
	 *
	 * @param string $value    Material.
	 * @param string $title    Default title.
	 * @param string $text     Default text.
	 * @return array{0:string,1:string}
	 */
	private static function feature( string $value, string $title, string $text ): array {
		if ( '' === $value ) {
			return array( $title, $text );
		}
		$parts = preg_split( '/[｜|]/u', $value, 2 );
		return array( trim( $parts[0] ), trim( $parts[1] ?? '' ) );
	}

	/**
	 * Link targets by role.
	 *
	 * @param array<string,mixed> $materials Materials.
	 * @param array<string,int>   $ids       Pages created so far (role → id).
	 * @return array<string,string>
	 */
	public static function links( array $materials, array $ids ): array {
		$reserve = (string) ( $materials['reserveUrl'] ?? '' );
		if ( '' === $reserve && ! empty( $materials['phone'] ) ) {
			$reserve = 'tel:' . preg_replace( '/[^0-9+]/', '', (string) $materials['phone'] );
		}
		if ( '' === $reserve && ! empty( $materials['email'] ) ) {
			$reserve = 'mailto:' . $materials['email'];
		}
		return array(
			'reserve' => '' === $reserve ? '#reserve' : $reserve,
			'about'   => ! empty( $ids['about'] ) ? home_url( '/?page_id=' . (int) $ids['about'] ) : '#info',
		);
	}

	/**
	 * Store information table rows that have a value.
	 *
	 * @param string              $markup Pattern content.
	 * @param array<string,mixed> $m Materials.
	 */
	private static function info_table( string $markup, array $m ): string {
		$rows = array(
			'会社名'  => array( __( '店名', 'wp-neco' ), $m['shopName'] ?? '' ),
			'所在地'  => array( __( '住所', 'wp-neco' ), $m['address'] ?? '' ),
			'設立'   => array( __( '営業時間', 'wp-neco' ), $m['hours'] ?? '' ),
			'代表者'  => array( __( '電話', 'wp-neco' ), $m['phone'] ?? '' ),
			'事業内容' => array( __( 'メール', 'wp-neco' ), $m['email'] ?? '' ),
		);
		return (string) preg_replace_callback(
			'#<tr><th>([^<]*)</th><td>[^<]*</td></tr>#u',
			static function ( array $row_match ) use ( $rows ): string {
				$row = $rows[ $row_match[1] ] ?? null;
				if ( ! $row || '' === (string) $row[1] ) {
					return '';
				}
				return '<tr><th>' . esc_html( $row[0] ) . '</th><td>' . esc_html( (string) $row[1] ) . '</td></tr>';
			},
			$markup
		);
	}

	/**
	 * Add an HTML id (block anchor) to the first element of a section.
	 *
	 * @param string $markup Section.
	 * @param string $id     Anchor.
	 */
	private static function anchor( string $markup, string $id ): string {
		return (string) preg_replace( '#(<!-- wp:group[^>]*-->\s*<div )#u', '$1id="' . esc_attr( $id ) . '" ', $markup, 1 );
	}

	/**
	 * Markup of one section.
	 *
	 * @param string               $section Section id.
	 * @param array<string,mixed>  $m       Materials.
	 * @param array<string,string> $links   Links by role.
	 * @return string
	 */
	public static function section( string $section, array $m, array $links ): string {
		$e    = static fn( $value ): string => esc_html( (string) $value );
		$name = (string) ( $m['shopName'] ?? '' );
		switch ( $section ) {
			case 'hero':
				if ( ! empty( $m['image']['url'] ) ) {
					$markup = self::pattern( 'hero-split' );
					$markup = (string) preg_replace( '#<img src="[^"]*" alt=""/>#', '<img src="' . esc_url( $m['image']['url'] ) . '" alt="' . esc_attr( $name ) . '"/>', $markup, 1 );
					return self::fill(
						$markup,
						array(
							'>NEW SERVICE<'   => '>' . $e( $name ) . '<',
							'>見出しは短く、強く<'     => '>' . $e( $m['tagline'] ?? '' ) . '<',
							'>サービスの魅力を、読み手の目線で具体的に書きます。数字や実績があると伝わりやすくなります。<' => '>' . $e( $m['intro'] ?? '' ) . '<',
							'href="#">詳しく見る<' => 'href="' . esc_url( $links['reserve'] ) . '">' . $e( __( '予約する', 'wp-neco' ) ) . '<',
						)
					);
				}
				return self::fill(
					self::pattern( 'hero-center' ),
					array(
						'>WELCOME<'                 => '>' . $e( $name ) . '<',
						'>ここにサイトのキャッチコピー<'          => '>' . $e( $m['tagline'] ?? '' ) . '<',
						'>どんなサイトなのか、誰のためのサービスなのかを1〜2文で書きます。<' => '>' . $e( $m['intro'] ?? '' ) . '<',
						'href="#services">サービスを見る<' => 'href="#features">' . $e( __( 'お店のこだわり', 'wp-neco' ) ) . '<',
						'href="/contact/">お問い合わせ<'  => 'href="' . esc_url( $links['reserve'] ) . '">' . $e( __( '予約する', 'wp-neco' ) ) . '<',
					)
				);
			case 'features':
				$f1 = self::feature( (string) ( $m['feature1'] ?? '' ), __( 'こだわりの品', 'wp-neco' ), __( 'お店のいちばんの自慢を、短い言葉で紹介します。', 'wp-neco' ) );
				$f2 = self::feature( (string) ( $m['feature2'] ?? '' ), __( '過ごしやすさ', 'wp-neco' ), __( '席や雰囲気など、来たくなる理由を書きます。', 'wp-neco' ) );
				$f3 = self::feature( (string) ( $m['feature3'] ?? '' ), __( 'はじめての方へ', 'wp-neco' ), __( '予約の要不要や支払い方法など、気になる点を先に伝えます。', 'wp-neco' ) );
				return self::anchor(
					self::fill(
						self::pattern( 'features-three' ),
						array(
							'>選ばれる3つの理由<'                 => '>' . $e( sprintf( /* translators: %s: shop name */ __( '%sの3つのこだわり', 'wp-neco' ), $name ) ) . '<',
							'>お客様に選ばれている理由をご紹介します。<'      => '>' . $e( __( 'はじめての方にも、いつもの方にも。', 'wp-neco' ) ) . '<',
							'>ていねいな対応<'                   => '>' . $e( $f1[0] ) . '<',
							'>ご相談からアフターサポートまで、同じ担当者が責任を持って対応します。<' => '>' . $e( $f1[1] ) . '<',
							'>わかりやすい料金<'                  => '>' . $e( $f2[0] ) . '<',
							'>追加費用がかからない明朗な料金体系で、安心してご依頼いただけます。<' => '>' . $e( $f2[1] ) . '<',
							'>豊富な実績<'                     => '>' . $e( $f3[0] ) . '<',
							'>これまでに多くの業種のお客様をご支援してきました。<' => '>' . $e( $f3[1] ) . '<',
						)
					),
					'features'
				);
			case 'info':
				return self::anchor(
					self::info_table(
						self::fill( self::pattern( 'company-profile' ), array( '>会社概要<' => '>' . $e( __( '店舗情報', 'wp-neco' ) ) . '<' ) ),
						$m
					),
					'info'
				);
			case 'reserve':
				$lead = array_filter(
					array(
						! empty( $m['hours'] ) ? sprintf( /* translators: %s: hours */ __( '営業時間：%s', 'wp-neco' ), $m['hours'] ) : '',
						! empty( $m['phone'] ) ? sprintf( /* translators: %s: phone */ __( 'お電話：%s', 'wp-neco' ), $m['phone'] ) : '',
					)
				);
				return self::anchor(
					self::fill(
						self::pattern( 'cta-band' ),
						array(
							'>まずはお気軽にご相談ください<'             => '>' . $e( __( 'ご予約・お問い合わせ', 'wp-neco' ) ) . '<',
							'>ご相談・お見積もりは無料です。2営業日以内にご返信します。<' => '>' . $e( $lead ? implode( ' ／ ', $lead ) : __( 'お気軽にお問い合わせください。', 'wp-neco' ) ) . '<',
							'href="/contact/">お問い合わせはこちら<' => 'href="' . esc_url( $links['reserve'] ) . '">' . $e( __( '予約する', 'wp-neco' ) ) . '<',
						)
					),
					'reserve'
				);
		}
		return '';
	}

	/**
	 * Content of a page and the reasons of its sections.
	 *
	 * @param string              $role      Page role.
	 * @param string[]            $sections  Sections of the top page.
	 * @param array<string,mixed> $m         Materials.
	 * @param array<string,int>   $ids       Pages created so far.
	 * @param array<string,mixed> $template  Template.
	 * @return array{content:string,why:array<int,array<string,string>>}
	 */
	public static function page( string $role, array $sections, array $m, array $ids, array $template ): array {
		$links = self::links( $m, $ids );
		$list  = $sections;
		$intro = '';
		if ( 'about' === $role ) {
			$list  = array_values( array_intersect( array( 'features', 'info', 'reserve' ), array_merge( $sections, array( 'info', 'reserve' ) ) ) );
			$intro = self::fill(
				self::pattern( 'hero-message' ),
				array(
					'>毎日を、少しだけ心地よく。<'          => '>' . esc_html( __( '店舗案内', 'wp-neco' ) ) . '<',
					'>ブランドやお店の想いを、短い言葉で伝えます。<' => '>' . esc_html( (string) ( $m['intro'] ?? '' ) ) . '<',
				)
			);
		} elseif ( 'contact' === $role ) {
			$list  = array( 'info', 'reserve' );
			$intro = self::fill(
				self::pattern( 'hero-message' ),
				array(
					'>毎日を、少しだけ心地よく。<'          => '>' . esc_html( __( 'ご予約・お問い合わせ', 'wp-neco' ) ) . '<',
					'>ブランドやお店の想いを、短い言葉で伝えます。<' => '>' . esc_html( __( 'ご予約は下のボタンから。お電話・メールでも承ります。', 'wp-neco' ) ) . '<',
				)
			);
		}
		$parts = '' === $intro ? array() : array( $intro );
		$why   = array();
		foreach ( $list as $section ) {
			$markup = self::section( $section, $m, $links );
			if ( 'hero' === $section && ! in_array( 'features', $list, true ) ) {
				$target = isset( $ids['about'] ) || in_array( 'info', $list, true ) ? $links['about'] : '#reserve';
				$label  = '#reserve' === $target ? __( 'お問い合わせ', 'wp-neco' ) : __( '店舗案内', 'wp-neco' );
				$markup = str_replace( 'href="#features">お店のこだわり<', 'href="' . esc_url( $target ) . '">' . esc_html( $label ) . '<', $markup );
			}
			if ( '' === $markup ) {
				continue;
			}
			$parts[] = $markup;
			$why[]   = array(
				'section' => $section,
				'label'   => (string) $template['sections'][ $section ]['label'],
				'why'     => (string) $template['sections'][ $section ]['why'],
				'lesson'  => (string) $template['sections'][ $section ]['lesson'],
			);
		}
		return array(
			'content' => implode( "\n\n", $parts ),
			'why'     => $why,
		);
	}

	/* -------------------------------------------------------------- screen */

	/**
	 * Menu entry.
	 */
	public function menu(): void {
		$hook = add_submenu_page(
			AdminPage::SLUG,
			__( 'ひな形からサイトを作る', 'wp-neco' ),
			__( 'ひな形からサイトを作る', 'wp-neco' ),
			'edit_pages',
			self::PAGE,
			array( $this, 'render' ),
			2
		);
		if ( $hook ) {
			add_action( 'load-' . $hook, array( $this, 'enqueue' ) );
		}
	}

	/**
	 * Screen container.
	 */
	public function render(): void {
		if ( ! current_user_can( 'edit_pages' ) ) {
			wp_die( esc_html__( 'この操作を行う権限がありません。', 'wp-neco' ), 403 );
		}
		echo '<div class="wrap neco-builder-wrap"><h1>' . esc_html__( 'ひな形からサイトを作る', 'wp-neco' ) . '</h1><div id="neco-site-builder"><p>' . esc_html__( '読み込み中…', 'wp-neco' ) . '</p></div></div>';
	}

	/**
	 * Script of the screen.
	 */
	public function enqueue(): void {
		add_action(
			'admin_enqueue_scripts',
			function (): void {
				$asset_file = NECO_DIR . 'build/site-builder.asset.php';
				if ( ! is_readable( $asset_file ) ) {
					return;
				}
				$asset = require $asset_file;
				wp_enqueue_media();
				wp_enqueue_script( self::HANDLE, NECO_URL . 'build/site-builder.js', $asset['dependencies'] ?? array(), $asset['version'] ?? NECO_VERSION, true );
				if ( is_readable( NECO_DIR . 'build/site-builder.css' ) ) {
					wp_enqueue_style( self::HANDLE, NECO_URL . 'build/site-builder.css', array( 'wp-components' ), $asset['version'] ?? NECO_VERSION );
				}
				wp_enqueue_style( 'wp-components' );
				wp_set_script_translations( self::HANDLE, 'wp-neco', NECO_DIR . 'languages' );
			}
		);
	}

	/* ---------------------------------------------------------------- REST */

	/**
	 * Register routes.
	 */
	public function routes(): void {
		$can  = static fn(): bool => current_user_can( 'edit_pages' );
		$args = array(
			'template'  => array(
				'type'    => 'string',
				'default' => 'small-shop',
			),
			'scope'     => array(
				'type'    => 'string',
				'enum'    => array( 'top', 'full' ),
				'default' => 'top',
			),
			'sections'  => array( 'type' => 'array' ),
			'materials' => array( 'type' => 'object' ),
		);
		$req  = array(
			'type'     => 'string',
			'required' => true,
			'pattern'  => '^[A-Za-z0-9-]{8,64}$',
		);
		register_rest_route(
			'neco/v1',
			'/site-builder',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( $this, 'show' ),
				'permission_callback' => $can,
			)
		);
		register_rest_route(
			'neco/v1',
			'/site-builder/plan',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'plan' ),
				'permission_callback' => $can,
				'args'                => $args,
			)
		);
		register_rest_route(
			'neco/v1',
			'/site-builder/build',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => $this->serialized( 'build' ),
				'permission_callback' => $can,
				'args'                => array_merge( $args, array( 'request' => $req ) ),
			)
		);
		register_rest_route(
			'neco/v1',
			'/site-builder/cancel',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => $this->serialized( 'cancel' ),
				'permission_callback' => $can,
				'args'                => array( 'request' => $req ),
			)
		);
		register_rest_route(
			'neco/v1',
			'/site-builder/apply',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => $this->serialized( 'apply' ),
				'permission_callback' => $can,
				'args'                => array(
					'request'     => $req,
					'publish'     => array(
						'type'    => 'boolean',
						'default' => false,
					),
					'home'        => array(
						'type'    => 'boolean',
						'default' => false,
					),
					'replaceHome' => array(
						'type'    => 'boolean',
						'default' => false,
					),
					'nav'         => array(
						'type'    => 'boolean',
						'default' => false,
					),
				),
			)
		);
	}

	/**
	 * Serialize mutations of the shared request registry, including retries.
	 *
	 * @param string $operation Registered operation.
	 * @return callable
	 */
	private function serialized( string $operation ): callable {
		return function ( WP_REST_Request $request ) use ( $operation ) {
			global $wpdb;
			$key  = 'neco_builder_' . md5( home_url() . $wpdb->prefix );
			$mode = self::acquire( $wpdb, $key );
			if ( null === $mode ) {
				return new WP_Error( 'neco_builder_busy', __( '作成処理中です。少し待ってから再試行してください。', 'wp-neco' ), array( 'status' => 409 ) );
			}
			try {
				return $this->$operation( $request );
			} finally {
				self::release( $wpdb, $key, $mode );
			}
		};
	}

	/** Seconds after which a lock row left by a crashed request may be taken over. */
	public const LOCK_STALE = 120;

	/**
	 * Whether the site runs on SQLite (SQLite Database Integration, WordPress Playground).
	 */
	public static function uses_sqlite(): bool {
		return ( defined( 'DB_ENGINE' ) && 'sqlite' === strtolower( (string) constant( 'DB_ENGINE' ) ) )
			|| class_exists( 'WP_SQLite_DB', false )
			|| class_exists( 'WP_SQLite_Translator', false )
			|| class_exists( 'WP_SQLite_Driver', false );
	}

	/**
	 * Meaning of the result of GET_LOCK(): "held" only for MySQL's 1, "busy" for 0, and
	 * "unsupported" for anything else (NULL on error, or the string "1=1" that the SQLite
	 * translation returns for the unknown function).
	 *
	 * @param mixed $value Result of SELECT GET_LOCK(…).
	 */
	public static function lock_result( $value ): string {
		if ( 1 === $value || '1' === $value ) {
			return 'held';
		}
		if ( 0 === $value || '0' === $value ) {
			return 'busy';
		}
		return 'unsupported';
	}

	/**
	 * Take the builder lock: MySQL's advisory lock, or on databases without it a row in
	 * the options table inserted with INSERT IGNORE (atomic on MySQL and on SQLite, where it
	 * becomes INSERT OR IGNORE). A row older than LOCK_STALE seconds is taken over with a
	 * compare-and-swap, so a crashed request cannot block the builder for good.
	 *
	 * @param object $db  wpdb.
	 * @param string $key Lock name.
	 * @return string|null "mysql" or "option" when held, null when another request holds it.
	 */
	public static function acquire( $db, string $key ): ?string {
		// phpcs:disable WordPress.DB.DirectDatabaseQuery -- lock rows must bypass the option cache.
		if ( ! self::uses_sqlite() ) {
			$suppress = $db->suppress_errors( true );
			$result   = self::lock_result( $db->get_var( $db->prepare( 'SELECT GET_LOCK(%s, 0)', $key ) ) );
			$db->suppress_errors( $suppress );
			if ( 'held' === $result ) {
				return 'mysql';
			}
			if ( 'busy' === $result ) {
				return null;
			}
		}
		$now = time();
		$db->query( $db->prepare( "INSERT IGNORE INTO {$db->options} (option_name, option_value, autoload) VALUES (%s, %s, 'no')", $key, (string) $now ) );
		if ( 1 === (int) $db->rows_affected ) {
			return 'option';
		}
		$since = $db->get_var( $db->prepare( "SELECT option_value FROM {$db->options} WHERE option_name = %s", $key ) );
		if ( null === $since ) {
			// Released between the two queries: try once more.
			$db->query( $db->prepare( "INSERT IGNORE INTO {$db->options} (option_name, option_value, autoload) VALUES (%s, %s, 'no')", $key, (string) $now ) );
			return 1 === (int) $db->rows_affected ? 'option' : null;
		}
		if ( $now - (int) $since < self::LOCK_STALE ) {
			return null;
		}
		$db->query( $db->prepare( "UPDATE {$db->options} SET option_value = %s WHERE option_name = %s AND option_value = %s", (string) $now, $key, (string) $since ) );
		return 1 === (int) $db->rows_affected ? 'option' : null;
		// phpcs:enable WordPress.DB.DirectDatabaseQuery
	}

	/**
	 * Release the builder lock.
	 *
	 * @param object $db   wpdb.
	 * @param string $key  Lock name.
	 * @param string $mode "mysql" or "option".
	 */
	public static function release( $db, string $key, string $mode ): void {
		// phpcs:disable WordPress.DB.DirectDatabaseQuery
		if ( 'mysql' === $mode ) {
			$db->get_var( $db->prepare( 'SELECT RELEASE_LOCK(%s)', $key ) );
			return;
		}
		$db->query( $db->prepare( "DELETE FROM {$db->options} WHERE option_name = %s", $key ) );
		// phpcs:enable WordPress.DB.DirectDatabaseQuery
	}

	/**
	 * Template of a request.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	private function template_of( WP_REST_Request $request ) {
		$templates = self::templates();
		$id        = (string) $request->get_param( 'template' );
		if ( ! isset( $templates[ $id ] ) ) {
			return new WP_Error( 'neco_builder_template', __( 'このひな形は見つかりません。', 'wp-neco' ), array( 'status' => 400 ) );
		}
		foreach ( array( 'hero-center', 'features-three', 'cta-band' ) as $slug ) {
			if ( '' === self::pattern( $slug ) ) {
				return new WP_Error( 'neco_builder_theme', __( 'ひな形には WP-NECO テーマのパターンを使います。テーマを有効にしてから使ってください。', 'wp-neco' ), array( 'status' => 409 ) );
			}
		}
		return $templates[ $id ];
	}

	/**
	 * GET: templates and the current state.
	 */
	public function show(): array {
		$front = 'page' === get_option( 'show_on_front' ) ? (int) get_option( 'page_on_front' ) : 0;
		return array(
			'templates' => array_values( self::templates() ),
			'home'      => $front ? array(
				'id'    => $front,
				'title' => get_the_title( $front ),
			) : null,
			'requests'  => array_values( array_slice( $this->requests(), -5, 5, true ) ),
			'can'       => array(
				'publish' => current_user_can( 'publish_pages' ),
				'site'    => current_user_can( 'manage_options' ),
				'nav'     => current_user_can( 'edit_theme_options' ),
			),
		);
	}

	/**
	 * POST plan: what will be made, nothing written.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function plan( WP_REST_Request $request ) {
		$template = $this->template_of( $request );
		if ( is_wp_error( $template ) ) {
			return $template;
		}
		$materials = self::materials( $request->get_param( 'materials' ), $template );
		$sections  = self::sections( $request->get_param( 'sections' ), $template );
		$pages     = self::pages( (string) $request->get_param( 'scope' ), $template );
		$front     = 'page' === get_option( 'show_on_front' ) ? (int) get_option( 'page_on_front' ) : 0;
		$out_pages = array();
		foreach ( $pages as $role => $page ) {
			$out_pages[] = array(
				'role'   => $role,
				'title'  => 'home' === $role && ! empty( $materials['shopName'] ) ? $materials['shopName'] : $page['title'],
				'status' => 'draft',
			);
		}
		$links = self::links( $materials, array_fill_keys( array_keys( $pages ), 1 ) );
		return array(
			'missing'  => self::missing( $materials, $template, $sections ),
			'sections' => $sections,
			'pages'    => $out_pages,
			'nav'      => array_map(
				static fn( array $page ): string => $page['title'],
				array_values( array_filter( $out_pages, static fn( array $page ): bool => 'home' !== $page['role'] ) )
			),
			'reserve'  => 0 === strpos( $links['reserve'], 'http' ) && ! empty( $materials['reserveUrl'] ) ? $materials['reserveUrl'] : ( isset( $pages['contact'] ) ? __( 'お問い合わせページ', 'wp-neco' ) : $links['reserve'] ),
			'home'     => array(
				'current' => $front ? get_the_title( $front ) : null,
				'note'    => $front
					? __( '今のトップページは自動では置き換えません。適用の画面で選べます。', 'wp-neco' )
					: __( '適用の画面で、作ったトップをサイトのトップページにできます。', 'wp-neco' ),
			),
		);
	}

	/**
	 * Stored requests.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	private function requests(): array {
		$raw = get_option( self::OPTION, array() );
		return is_array( $raw ) ? $raw : array();
	}

	/**
	 * Save one request (the oldest ones are dropped).
	 *
	 * @param string              $id   Request id.
	 * @param array<string,mixed> $data Data.
	 */
	private function save_request( string $id, array $data ): void {
		$all        = $this->requests();
		$all[ $id ] = $data;
		if ( count( $all ) > self::KEEP ) {
			$all = array_slice( $all, -self::KEEP, null, true );
		}
		update_option( self::OPTION, $all, false );
	}

	/**
	 * Pages already created by a request (from the pages themselves, so a request whose
	 * record was not saved still resumes).
	 *
	 * @param string $id Request id.
	 * @return array<string,int> role → page id
	 */
	private function created( string $id ): array {
		$posts = get_posts(
			array(
				'post_type'      => 'page',
				'post_status'    => array( 'draft', 'publish', 'pending', 'private', 'future' ),
				'meta_key'       => self::META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
				'meta_value'     => $id, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
				'posts_per_page' => 10,
				'fields'         => 'ids',
			)
		);
		$out   = array();
		foreach ( $posts as $post_id ) {
			$role = (string) get_post_meta( (int) $post_id, self::META_ROLE, true );
			if ( '' !== $role ) {
				$out[ $role ] = (int) $post_id;
			}
		}
		return $out;
	}

	/**
	 * Result entry of a page.
	 *
	 * @param string $role    Role.
	 * @param int    $post_id Page.
	 * @param bool   $resumed Created by an earlier try of the same request.
	 */
	private function describe( string $role, int $post_id, bool $resumed = false ): array {
		return array(
			'role'    => $role,
			'id'      => $post_id,
			'title'   => get_the_title( $post_id ),
			'status'  => get_post_status( $post_id ),
			'edit'    => (string) get_edit_post_link( $post_id, 'raw' ),
			'preview' => (string) get_preview_post_link( $post_id ),
			'resumed' => $resumed,
			'edited'  => $this->edited( $post_id ),
		);
	}

	/**
	 * Whether a created page was edited since.
	 *
	 * @param int $post_id Page.
	 */
	private function edited( int $post_id ): bool {
		$post = get_post( $post_id );
		return ! $post || md5( (string) $post->post_content . '|' . $post->post_title ) !== (string) get_post_meta( $post_id, self::META_HASH, true );
	}

	/**
	 * POST build: create the draft pages (idempotent per request id and role).
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function build( WP_REST_Request $request ) {
		$template = $this->template_of( $request );
		if ( is_wp_error( $template ) ) {
			return $template;
		}
		$id        = (string) $request->get_param( 'request' );
		$materials = self::materials( $request->get_param( 'materials' ), $template );
		$missing   = self::missing( $materials, $template, self::sections( $request->get_param( 'sections' ), $template ) );
		if ( $missing ) {
			return new WP_Error(
				'neco_builder_missing',
				sprintf(
					/* translators: %s: fields */
					__( '必須の素材が入っていません：%s', 'wp-neco' ),
					implode( '、', wp_list_pluck( $missing, 'label' ) )
				),
				array(
					'status'  => 400,
					'missing' => $missing,
				)
			);
		}
		$record = $this->requests()[ $id ] ?? array();
		if ( 'cancelled' === ( $record['status'] ?? '' ) ) {
			return new WP_Error( 'neco_builder_cancelled', __( 'この作成は取り消し済みです。もう一度作るときは最初からやり直してください。', 'wp-neco' ), array( 'status' => 409 ) );
		}
		$scope    = (string) $request->get_param( 'scope' );
		$sections = self::sections( $request->get_param( 'sections' ), $template );
		$pages    = self::pages( $scope, $template );
		$ids      = $this->created( $id );
		$resumed  = $ids;
		$this->save_request(
			$id,
			array(
				'id'       => $id,
				'template' => $template['id'],
				'scope'    => $scope,
				'status'   => 'building',
				'pages'    => $ids,
				'shop'     => $materials['shopName'],
				'at'       => time(),
			)
		);
		// Linked pages first, so the top page can link to them.
		$order = array_unique( array_merge( array_intersect( array( 'contact', 'about' ), array_keys( $pages ) ), array_keys( $pages ) ) );
		foreach ( $order as $role ) {
			if ( isset( $ids[ $role ] ) && get_post( $ids[ $role ] ) ) {
				continue;
			}
			$page  = $pages[ $role ];
			$built = self::page( $role, $sections, $materials, $ids, $template );
			$title = 'home' === $role ? (string) $materials['shopName'] : (string) $page['title'];
			$post  = wp_insert_post(
				wp_slash(
					array(
						'post_type'    => 'page',
						'post_status'  => 'draft',
						'post_title'   => $title,
						'post_name'    => 'home' === $role ? '' : $page['slug'],
						'post_content' => $built['content'],
					)
				),
				true
			);
			if ( is_wp_error( $post ) ) {
				return new WP_Error(
					'neco_builder_insert',
					__( 'ページを作れませんでした。もう一度「作成」を押すと、続きから作ります。', 'wp-neco' ),
					array(
						'status'  => 500,
						'created' => $ids,
					)
				);
			}
			update_post_meta( $post, self::META, $id );
			update_post_meta( $post, self::META_ROLE, $role );
			update_post_meta( $post, self::META_WHY, wp_slash( (string) wp_json_encode( $built['why'], JSON_UNESCAPED_UNICODE ) ) );
			$saved = get_post( $post );
			update_post_meta( $post, self::META_HASH, md5( (string) $saved->post_content . '|' . $saved->post_title ) );
			$ids[ $role ] = (int) $post;
		}
		$record           = $this->requests()[ $id ] ?? array();
		$record['status'] = 'built';
		$record['pages']  = $ids;
		$this->save_request( $id, $record );
		$out = array();
		foreach ( array_keys( $pages ) as $role ) {
			if ( isset( $ids[ $role ] ) ) {
				$out[] = $this->describe( $role, $ids[ $role ], isset( $resumed[ $role ] ) );
			}
		}
		return array(
			'request' => $id,
			'pages'   => $out,
		);
	}

	/**
	 * POST cancel: remove the unedited drafts of this request.
	 *
	 * @param WP_REST_Request $request Request.
	 */
	public function cancel( WP_REST_Request $request ): array {
		$id      = (string) $request->get_param( 'request' );
		$removed = array();
		$kept    = array();
		foreach ( $this->created( $id ) as $role => $post_id ) {
			$post = get_post( $post_id );
			if ( ! $post ) {
				continue;
			}
			if ( 'draft' === $post->post_status && ! $this->edited( $post_id ) && current_user_can( 'delete_post', $post_id ) ) {
				wp_delete_post( $post_id, true );
				$removed[] = $role;
			} else {
				$kept[] = $this->describe( $role, $post_id );
			}
		}
		$record           = $this->requests()[ $id ] ?? array( 'id' => $id );
		$record['status'] = $kept ? 'partly-cancelled' : 'cancelled';
		$this->save_request( $id, $record );
		return array(
			'removed' => $removed,
			'kept'    => $kept,
		);
	}

	/**
	 * POST apply: publish / home page / navigation, each only when asked.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return array<string,mixed>|WP_Error
	 */
	public function apply( WP_REST_Request $request ) {
		$id  = (string) $request->get_param( 'request' );
		$ids = $this->created( $id );
		if ( ! $ids ) {
			return new WP_Error( 'neco_builder_none', __( '適用するページがありません。', 'wp-neco' ), array( 'status' => 404 ) );
		}
		if ( $request->get_param( 'home' ) && isset( $ids['home'] ) ) {
			if ( ! current_user_can( 'manage_options' ) ) {
				return new WP_Error( 'neco_builder_cap', __( 'トップページを変える権限がありません。', 'wp-neco' ), array( 'status' => 403 ) );
			}
			$front = 'page' === get_option( 'show_on_front' ) ? (int) get_option( 'page_on_front' ) : 0;
			if ( $front && $front !== $ids['home'] && ! $request->get_param( 'replaceHome' ) ) {
				return new WP_Error( 'neco_builder_home', __( 'すでにトップページが決まっています。置き換えるときは「今のトップページを置き換える」を選んでください。', 'wp-neco' ), array( 'status' => 409 ) );
			}
			if ( ! $request->get_param( 'publish' ) && 'publish' !== get_post_status( $ids['home'] ) ) {
				return new WP_Error( 'neco_builder_home_draft', __( 'トップページにするには、先にページを公開してください。', 'wp-neco' ), array( 'status' => 409 ) );
			}
		}
		if ( $request->get_param( 'nav' ) && ! current_user_can( 'edit_theme_options' ) ) {
				return new WP_Error( 'neco_builder_cap', __( 'メニューを作る権限がありません。', 'wp-neco' ), array( 'status' => 403 ) );
		}
		$done = array();
		if ( $request->get_param( 'publish' ) ) {
			if ( ! current_user_can( 'publish_pages' ) ) {
				return new WP_Error( 'neco_builder_cap', __( 'ページを公開する権限がありません。', 'wp-neco' ), array( 'status' => 403 ) );
			}
			foreach ( $ids as $post_id ) {
				if ( 'draft' === get_post_status( $post_id ) ) {
					wp_update_post(
						array(
							'ID'          => $post_id,
							'post_status' => 'publish',
						)
					);
				}
			}
			// Links written as ?page_id=N become the pages' own addresses.
			$map = array();
			foreach ( $ids as $post_id ) {
				$map[ esc_url( home_url( '/?page_id=' . $post_id ) ) ] = esc_url( (string) get_permalink( $post_id ) );
			}
			foreach ( $ids as $post_id ) {
				$post    = get_post( $post_id );
				$content = strtr( (string) $post->post_content, $map );
				if ( $content !== $post->post_content ) {
					wp_update_post(
						wp_slash(
							array(
								'ID'           => $post_id,
								'post_content' => $content,
							)
						)
					);
				}
			}
			$done[] = 'publish';
		}
		if ( $request->get_param( 'home' ) && isset( $ids['home'] ) ) {
			update_option( 'show_on_front', 'page' );
			update_option( 'page_on_front', $ids['home'] );
			$done[] = 'home';
		}
		$nav = 0;
		if ( $request->get_param( 'nav' ) ) {

			$existing = get_posts(
				array(
					'post_type'      => 'wp_navigation',
					'post_status'    => 'publish',
					'fields'         => 'ids',
					'posts_per_page' => 1,
					'meta_key'       => self::META, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
					'meta_value'     => $id, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
				)
			);
			$nav      = (int) ( $existing[0] ?? 0 );
			if ( ! $nav ) {
				$links = '';
				foreach ( $ids as $role => $post_id ) {
					$links .= '<!-- wp:navigation-link ' . wp_json_encode(
						array(
							'label' => 'home' === $role ? __( 'トップ', 'wp-neco' ) : get_the_title( $post_id ),
							'type'  => 'page',
							'id'    => $post_id,
							'url'   => get_permalink( $post_id ),
							'kind'  => 'post-type',
						),
						JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
					) . ' /-->';
				}
				$nav = wp_insert_post(
					wp_slash(
						array(
							'post_type'    => 'wp_navigation',
							'meta_input'   => array( self::META => $id ),
							'post_status'  => 'publish',
							'post_title'   => sprintf( /* translators: %s: shop */ __( '%s のメニュー', 'wp-neco' ), get_the_title( $ids['home'] ?? reset( $ids ) ) ),
							'post_content' => $links,
						)
					)
				);
				$nav = is_wp_error( $nav ) ? 0 : (int) $nav;
			}
			$done[] = $nav ? 'nav' : 'nav-failed';
		}
		$record            = $this->requests()[ $id ] ?? array( 'id' => $id );
		$record['status']  = 'applied';
		$record['applied'] = $done;
		$this->save_request( $id, $record );
		$out = array();
		foreach ( $ids as $role => $post_id ) {
			$out[] = $this->describe( $role, $post_id );
		}
		return array(
			'done'  => $done,
			'pages' => $out,
			'nav'   => $nav ? array(
				'id'   => $nav,
				'edit' => admin_url( 'site-editor.php?p=/navigation/' . $nav ),
			) : null,
			'home'  => isset( $ids['home'] ) ? (string) get_permalink( $ids['home'] ) : '',
		);
	}
}
