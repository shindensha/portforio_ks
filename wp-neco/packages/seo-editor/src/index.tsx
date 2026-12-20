/**
 * 「SEO」 in the document sidebar: the page's search title and description (with a preview of the
 * search result), the SNS image and "検索結果に表示しない". Saved in `_neco_page` → `seo`; the
 * server writes the tags (Seo\Head, Seo\Schema).
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import {
	Button,
	Notice,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';
import { cleanSeo, lengthState, snippet, type PageSeo } from './model';
import './panel.css';

declare global {
	interface Window {
		necoSeo?: {
			otherPlugin?: string;
			length?: number;
			siteName?: string;
			defaultImage?: string;
		};
	}
}

function SeoPanel() {
	const config = window.necoSeo || {};
	const target = config.length || 120;
	const { postType, postTitle, excerpt, link } = useSelect(
		( select: any ) => {
			const editor = select( 'core/editor' );
			return {
				postType: editor?.getCurrentPostType?.() as string,
				postTitle: ( editor?.getEditedPostAttribute?.( 'title' ) ||
					'' ) as string,
				excerpt: ( editor?.getEditedPostAttribute?.( 'excerpt' ) ||
					'' ) as string,
				link: ( editor?.getPermalink?.() || '' ) as string,
			};
		},
		[]
	);
	const imageUrl = useSelect( ( select: any ) => {
		const page =
			select( 'core/editor' )?.getEditedPostAttribute?.( 'meta' )
				?._neco_page;
		const id = Number( page?.seo?.ogImage ) || 0;
		if ( ! id ) {
			return '';
		}
		const media = select( 'core' )?.getMedia?.( id );
		return (
			media?.media_details?.sizes?.medium?.source_url ||
			media?.source_url ||
			''
		);
	}, [] );
	const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' ) as [
		Record< string, any > | undefined,
		( value: Record< string, any > ) => void,
		unknown,
	];
	if ( ! meta || ! ( '_neco_page' in meta ) ) {
		return null;
	}
	const page = ( meta._neco_page || {} ) as { seo?: PageSeo };
	const seo: PageSeo = page.seo || {};
	const set = ( patch: Partial< PageSeo > ) =>
		setMeta( {
			...meta,
			_neco_page: { ...page, seo: cleanSeo( { ...seo, ...patch } ) },
		} );
	const description = seo.description || '';
	const state = lengthState( description, target );
	const shownTitle =
		seo.title || postTitle || __( '（タイトルなし）', 'wp-neco' );
	const shownDescription =
		description ||
		excerpt ||
		__( '（本文の最初の部分が使われます）', 'wp-neco' );
	const stateText: Record< string, string > = {
		empty: __( '空のときは抜粋か本文の最初の部分を使います。', 'wp-neco' ),
		short: __(
			'少し短めです。内容が伝わる文にすると選ばれやすくなります。',
			'wp-neco'
		),
		good: __( 'ちょうどよい長さです。', 'wp-neco' ),
		long: __( '長めです。検索結果では途中で省略されます。', 'wp-neco' ),
	};

	return (
		<PluginDocumentSettingPanel
			name="neco-seo"
			title={ __( 'SEO（WP-NECO）', 'wp-neco' ) }
			className="neco-seo-panel"
		>
			{ config.otherPlugin ? (
				<Notice status="info" isDismissible={ false }>
					{ sprintf(
						/* translators: %s: plugin name */
						__(
							'%s が有効なため、ここでの設定はサイトに出力されません。',
							'wp-neco'
						),
						config.otherPlugin
					) }
				</Notice>
			) : null }
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '検索結果のタイトル', 'wp-neco' ) }
				help={ __(
					'空のときはページのタイトル（＋サイト名）になります。入力したものはそのまま使います。',
					'wp-neco'
				) }
				value={ seo.title || '' }
				onChange={ ( value ) => set( { title: value } ) }
			/>
			<TextareaControl
				__nextHasNoMarginBottom
				label={ __( '説明文（ディスクリプション）', 'wp-neco' ) }
				help={ sprintf(
					/* translators: 1: count, 2: target, 3: advice */
					__( '%1$d / 目安 %2$d 文字　%3$s', 'wp-neco' ),
					[ ...description ].length,
					target,
					stateText[ state ]
				) }
				value={ description }
				onChange={ ( value ) => set( { description: value } ) }
				rows={ 4 }
			/>
			<div
				className="neco-seo-preview"
				aria-label={ __( '検索結果での見え方（目安）', 'wp-neco' ) }
			>
				<div className="neco-seo-preview__url">
					{ snippet( link || config.siteName || '', 60 ) }
				</div>
				<div className="neco-seo-preview__title">
					{ snippet( shownTitle, 32 ) }
				</div>
				<div className="neco-seo-preview__text">
					{ snippet( shownDescription, target ) }
				</div>
			</div>
			<div className="neco-seo-image">
				<p className="neco-seo-image__label">
					{ __( 'SNS でシェアされたときの画像', 'wp-neco' ) }
				</p>
				{ imageUrl ? (
					<img src={ imageUrl } alt="" />
				) : (
					<p className="neco-seo-image__help">
						{ config.defaultImage
							? __(
									'未設定：アイキャッチ画像、なければサイトの標準画像を使います。',
									'wp-neco'
							  )
							: __(
									'未設定：アイキャッチ画像を使います。',
									'wp-neco'
							  ) }
					</p>
				) }
				<MediaUploadCheck>
					<MediaUpload
						allowedTypes={ [ 'image' ] }
						value={ seo.ogImage }
						onSelect={ ( media: any ) =>
							set( { ogImage: Number( media?.id ) || 0 } )
						}
						render={ ( { open }: { open: () => void } ) => (
							<Button variant="secondary" onClick={ open }>
								{ seo.ogImage
									? __( '画像を変える', 'wp-neco' )
									: __( '画像を選ぶ', 'wp-neco' ) }
							</Button>
						) }
					/>
				</MediaUploadCheck>
				{ seo.ogImage ? (
					<Button
						variant="link"
						isDestructive
						onClick={ () => set( { ogImage: 0 } ) }
					>
						{ __( '外す', 'wp-neco' ) }
					</Button>
				) : null }
			</div>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( '検索結果に表示しない（noindex）', 'wp-neco' ) }
				help={
					seo.noindex
						? __(
								'検索エンジンに登録しないよう伝え、サイトマップからも外します。',
								'wp-neco'
						  )
						: undefined
				}
				checked={ !! seo.noindex }
				onChange={ ( value ) => set( { noindex: value } ) }
			/>
		</PluginDocumentSettingPanel>
	);
}

registerPlugin( 'neco-seo', { render: SeoPanel } );
