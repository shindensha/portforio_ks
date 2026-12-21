/**
 * 「記事まわり（WP-NECO）」 in the document sidebar: leave the automatic related posts and share
 * buttons out of this page (`_neco_page` → `article.noRelated` / `article.noShare`), and switch
 * the PR notice for this page (`article.pr` / `article.noPr`), and leave out the author box
 * (`article.noAuthor`). Shown only while the feature is
 * on for the post type.
 */
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { ToggleControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';

interface Auto {
	auto?: boolean;
	postTypes?: string[];
}

interface Config {
	related?: Auto;
	share?: Auto;
	author?: Auto;
	pr?: { mode?: 'off' | 'all' | 'chosen'; postTypes?: string[] };
}

type Flag = 'noRelated' | 'noShare' | 'pr' | 'noPr' | 'noAuthor';

function ArticlePanel() {
	const config: Config = ( window as any ).necoArticle || {};
	const postType = useSelect(
		( select: any ) =>
			select( 'core/editor' )?.getCurrentPostType?.() as string,
		[]
	);
	const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' ) as [
		Record< string, any > | undefined,
		( value: Record< string, any > ) => void,
		unknown,
	];
	const applies = ( auto?: Auto ) =>
		!! auto?.auto && ( auto.postTypes || [] ).includes( postType );
	const related = applies( config.related );
	const share = applies( config.share );
	const author = applies( config.author );
	const prMode =
		config.pr?.mode &&
		config.pr.mode !== 'off' &&
		( config.pr.postTypes || [] ).includes( postType )
			? config.pr.mode
			: '';
	if (
		( ! related && ! share && ! author && ! prMode ) ||
		! meta ||
		! ( '_neco_page' in meta )
	) {
		return null;
	}
	const page = ( meta._neco_page || {} ) as {
		article?: Partial< Record< Flag, boolean > >;
	};
	const set = ( key: Flag, value: boolean ) => {
		const article = { ...( page.article || {} ) };
		if ( value ) {
			article[ key ] = true;
		} else {
			delete article[ key ];
		}
		const next: Record< string, any > = { ...page };
		if ( Object.keys( article ).length ) {
			next.article = article;
		} else {
			delete next.article;
		}
		setMeta( { ...meta, _neco_page: next } );
	};
	return (
		<PluginDocumentSettingPanel
			name="neco-article-page"
			title={ __( '記事まわり（WP-NECO）', 'wp-neco' ) }
		>
			{ prMode === 'all' && (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'この記事には PR 表記を出さない', 'wp-neco' ) }
					checked={ !! page.article?.noPr }
					onChange={ ( value: boolean ) => set( 'noPr', value ) }
				/>
			) }
			{ prMode === 'chosen' && (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'この記事に PR 表記を出す', 'wp-neco' ) }
					checked={ !! page.article?.pr }
					onChange={ ( value: boolean ) => set( 'pr', value ) }
				/>
			) }
			{ related && (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'この記事には関連記事を出さない', 'wp-neco' ) }
					checked={ !! page.article?.noRelated }
					onChange={ ( value: boolean ) => set( 'noRelated', value ) }
				/>
			) }
			{ author && (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __(
						'この記事には著者ボックスを自動で出さない',
						'wp-neco'
					) }
					checked={ !! page.article?.noAuthor }
					onChange={ ( value: boolean ) => set( 'noAuthor', value ) }
				/>
			) }
			{ share && (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __(
						'この記事にはシェアボタンを自動で出さない',
						'wp-neco'
					) }
					checked={ !! page.article?.noShare }
					onChange={ ( value: boolean ) => set( 'noShare', value ) }
				/>
			) }
		</PluginDocumentSettingPanel>
	);
}

registerPlugin( 'neco-article-page', { render: ArticlePanel } );
