<?php
/**
 * 著者ボックス (「この記事を書いた人」): the author's picture, name, title, profile, SNS links and
 * a link to their posts. Shown after the content (「自動で入れる」) and by the block
 * 「WP-NECO 著者ボックス」. The title and SNS links are fields of the user's profile.
 *
 * @package WPNeco
 */

namespace WPNeco\Modules\Article;

use WPNeco\Modules\Layout\HeaderStudioRender;

defined( 'ABSPATH' ) || exit;

/**
 * Author box.
 */
final class Author {

	public const BLOCK = 'neco/author-box';

	/** User meta: SNS links (service => URL) and the title shown under the name. */
	public const META_SNS = 'neco_sns';
	public const META_JOB = 'neco_job';

	/** Services, in display order (the website is the profile's own 「サイト」 field). */
	public const SERVICES = array(
		'x'         => 'X',
		'instagram' => 'Instagram',
		'facebook'  => 'Facebook',
		'youtube'   => 'YouTube',
		'tiktok'    => 'TikTok',
		'note'      => 'note',
		'github'    => 'GitHub',
		'linkedin'  => 'LinkedIn',
	);

	/**
	 * Hooks.
	 */
	public static function hooks(): void {
		add_action( 'show_user_profile', array( self::class, 'profile_fields' ) );
		add_action( 'edit_user_profile', array( self::class, 'profile_fields' ) );
		add_action( 'personal_options_update', array( self::class, 'save_profile' ) );
		add_action( 'edit_user_profile_update', array( self::class, 'save_profile' ) );
		add_filter( 'the_content', array( self::class, 'append' ), 29 );
		add_action( 'wp_enqueue_scripts', array( self::class, 'style' ) );
	}

	/**
	 * The profile fields (「ユーザー → プロフィール」).
	 *
	 * @param \WP_User $user User.
	 */
	public static function profile_fields( $user ): void {
		if ( ! $user instanceof \WP_User ) {
			return;
		}
		$sns = self::sns( $user->ID );
		echo '<h2>' . esc_html__( '著者ボックス（WP-NECO）', 'wp-neco' ) . '</h2>';
		echo '<p>' . esc_html__( '記事の下の「この記事を書いた人」に表示します。紹介文は上の「プロフィール情報」、サイトは「連絡先情報」の「サイト」を使います。', 'wp-neco' ) . '</p>';
		echo '<table class="form-table" role="presentation"><tbody>';
		echo '<tr><th><label for="neco-job">' . esc_html__( '肩書き', 'wp-neco' ) . '</label></th><td><input type="text" id="neco-job" name="neco_job" class="regular-text" maxlength="80" value="' . esc_attr( (string) get_user_meta( $user->ID, self::META_JOB, true ) ) . '"><p class="description">' . esc_html__( '名前の下に小さく表示します（例：編集長、Web デザイナー）。', 'wp-neco' ) . '</p></td></tr>';
		foreach ( self::SERVICES as $key => $label ) {
			echo '<tr><th><label for="neco-sns-' . esc_attr( $key ) . '">' . esc_html( $label ) . '</label></th><td><input type="url" id="neco-sns-' . esc_attr( $key ) . '" name="neco_sns[' . esc_attr( $key ) . ']" class="regular-text" value="' . esc_attr( $sns[ $key ] ?? '' ) . '" placeholder="https://"></td></tr>';
		}
		echo '</tbody></table>';
	}

	/**
	 * Save the profile fields. WordPress has checked the form's nonce before this runs.
	 *
	 * @param int $user_id User.
	 */
	public static function save_profile( $user_id ): void {
		$user_id = (int) $user_id;
		if ( ! current_user_can( 'edit_user', $user_id ) ) {
			return;
		}
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- checked by WordPress (update-user_{id}).
		if ( isset( $_POST['neco_job'] ) ) {
			update_user_meta( $user_id, self::META_JOB, mb_substr( sanitize_text_field( wp_unslash( (string) $_POST['neco_job'] ) ), 0, 80 ) );
		}
		if ( isset( $_POST['neco_sns'] ) && is_array( $_POST['neco_sns'] ) ) {
			$raw = wp_unslash( $_POST['neco_sns'] ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- cleaned by clean_sns().
			update_user_meta( $user_id, self::META_SNS, self::clean_sns( is_array( $raw ) ? $raw : array() ) );
		}
		// phpcs:enable
	}

	/**
	 * Clean SNS links: known services, http(s) URLs only.
	 *
	 * @param array<string,mixed> $raw Raw.
	 * @return array<string,string>
	 */
	public static function clean_sns( array $raw ): array {
		$out = array();
		foreach ( array_keys( self::SERVICES ) as $key ) {
			$url = esc_url_raw( trim( (string) ( $raw[ $key ] ?? '' ) ), array( 'http', 'https' ) );
			if ( '' !== $url ) {
				$out[ $key ] = $url;
			}
		}
		return $out;
	}

	/**
	 * A user's SNS links.
	 *
	 * @param int $user_id User.
	 * @return array<string,string>
	 */
	public static function sns( int $user_id ): array {
		$raw = get_user_meta( $user_id, self::META_SNS, true );
		return self::clean_sns( is_array( $raw ) ? $raw : array() );
	}

	/**
	 * The box for a post's author, or "" when the post has no author.
	 *
	 * @param int                 $post_id Post.
	 * @param array<string,mixed> $opts    title, showSns, showPosts, showBio.
	 */
	public static function box( int $post_id, array $opts = array() ): string {
		$post = get_post( $post_id );
		if ( ! $post instanceof \WP_Post || ! (int) $post->post_author ) {
			return '';
		}
		$user = get_userdata( (int) $post->post_author );
		if ( ! $user instanceof \WP_User ) {
			return '';
		}
		$title = (string) ( $opts['title'] ?? __( 'この記事を書いた人', 'wp-neco' ) );
		$name  = (string) $user->display_name;
		$posts = get_author_posts_url( $user->ID );
		$job   = (string) get_user_meta( $user->ID, self::META_JOB, true );
		$bio   = ( $opts['showBio'] ?? true ) ? trim( (string) get_the_author_meta( 'description', $user->ID ) ) : '';

		$links = '';
		if ( $opts['showSns'] ?? true ) {
			$items = self::sns( $user->ID );
			if ( '' !== (string) $user->user_url ) {
				$items = array( 'website' => (string) $user->user_url ) + $items;
			}
			foreach ( $items as $key => $url ) {
				$label  = 'website' === $key ? __( 'サイト', 'wp-neco' ) : self::SERVICES[ $key ];
				$icon   = class_exists( HeaderStudioRender::class ) ? HeaderStudioRender::icon( 'website' === $key ? 'globe' : $key ) : '';
				$links .= '<li><a href="' . esc_url( $url ) . '" target="_blank" rel="noopener me" aria-label="' . esc_attr( $label ) . '">' . ( '' !== $icon ? $icon : esc_html( $label ) ) . '</a></li>';
			}
		}

		$avatar = get_avatar(
			$user->ID,
			96,
			'',
			'',
			array(
				'class'   => 'neco-author__avatar',
				'loading' => 'lazy',
			)
		);
		$out    = '<section class="neco-author" aria-label="' . esc_attr( '' !== $title ? $title : __( '著者', 'wp-neco' ) ) . '">';
		if ( '' !== $title ) {
			$out .= '<p class="neco-author__title">' . esc_html( $title ) . '</p>';
		}
		$out .= '<div class="neco-author__card">';
		$out .= is_string( $avatar ) && '' !== $avatar ? '<div class="neco-author__picture">' . $avatar . '</div>' : '';
		$out .= '<div class="neco-author__main">';
		$out .= '<p class="neco-author__name"><a href="' . esc_url( $posts ) . '">' . esc_html( $name ) . '</a></p>';
		$out .= '' !== $job ? '<p class="neco-author__job">' . esc_html( $job ) . '</p>' : '';
		$out .= '' !== $bio ? '<div class="neco-author__bio">' . wpautop( esc_html( $bio ) ) . '</div>' : '';
		$out .= '' !== $links ? '<ul class="neco-author__sns">' . $links . '</ul>' : '';
		if ( $opts['showPosts'] ?? true ) {
			/* translators: %s: author name */
			$out .= '<p class="neco-author__more"><a href="' . esc_url( $posts ) . '">' . esc_html( sprintf( __( '%s の記事一覧', 'wp-neco' ), $name ) ) . '</a></p>';
		}
		$out .= '</div></div></section>';
		return $out;
	}

	/**
	 * Add the box after the content of a single post (before the related posts).
	 *
	 * @param string $content Content.
	 */
	public static function append( $content ): string {
		$content = (string) $content;
		$s       = Settings::get()['author'];
		if ( ! $s['auto'] || ! Settings::main_content( $s['postTypes'] ) ) {
			return $content;
		}
		$id = (int) get_the_ID();
		if ( Settings::page_off( $id, 'noAuthor' ) || str_contains( $content, 'class="neco-author"' ) ) {
			return $content;
		}
		return $content . self::box( $id, $s );
	}

	/**
	 * The block's stylesheet, in the head of single posts that get the box automatically.
	 */
	public static function style(): void {
		$s = Settings::get()['author'];
		if ( ! $s['auto'] || ! is_singular( $s['postTypes'] ) ) {
			return;
		}
		$handle = function_exists( 'generate_block_asset_handle' ) ? generate_block_asset_handle( self::BLOCK, 'style' ) : '';
		if ( '' !== $handle && wp_style_is( $handle, 'registered' ) ) {
			wp_enqueue_style( $handle );
		}
	}
}
