/**
 * "このページのCSS" in the document sidebar (design §7.1.8). The canvas shows the CSS while
 * editing; it is saved with the post (meta `_neco_page_css`). The last 20 saved versions can
 * be restored.
 */
import { __, sprintf } from '@wordpress/i18n';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { Notice, SelectControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';
import { useEffect, useState } from '@wordpress/element';
import { CodeField, type Editor } from './code-field';
import { Helpers } from './helpers';
import { problems } from './check';
import { previewStyle } from './canvas';

const config = ( window as any ).necoCode || {};
export const HOSTS: string[] = [
	config.siteHost,
	...( config.allowedHosts || [] ),
].filter( Boolean );

export function PageCssPanel() {
	const postType = useSelect(
		( select: any ) => select( 'core/editor' )?.getCurrentPostType?.(),
		[]
	);
	const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' ) as [
		Record< string, any > | undefined,
		( value: Record< string, any > ) => void,
		unknown,
	];
	const [ editor, setEditor ] = useState< Editor | null >( null );
	const css: string = meta?._neco_page_css ?? '';
	const issues = problems( css, HOSTS );

	useEffect( () => {
		previewStyle( 'neco-page-css-preview', issues.length ? '' : css );
	}, [ css, issues.length ] );
	useEffect( () => () => previewStyle( 'neco-page-css-preview', '' ), [] );

	if ( ! meta || ! ( '_neco_page_css' in meta ) ) {
		return null;
	}
	const history: Array< { time: number; user: string; css: string } > =
		Array.isArray( meta._neco_page_css_history )
			? meta._neco_page_css_history
			: [];
	const set = ( value: string ) =>
		setMeta( { ...meta, _neco_page_css: value } );

	return (
		<PluginDocumentSettingPanel
			name="neco-page-css"
			title={ __( 'このページのCSS（WP-NECO）', 'wp-neco' ) }
			className="neco-page-css"
		>
			<p className="description">
				{ __(
					'このページだけに適用する CSS です。編集画面にすぐ反映され、保存すると公開ページに出力されます。',
					'wp-neco'
				) }
			</p>
			<Helpers editor={ editor } />
			<CodeField
				label={ __( 'このページのCSS', 'wp-neco' ) }
				value={ css }
				onChange={ set }
				onReady={ setEditor }
			/>
			{ issues.length > 0 && (
				<Notice status="error" isDismissible={ false }>
					<p>
						{ __(
							'次の問題があるため、このままでは保存されません。',
							'wp-neco'
						) }
					</p>
					<ul>
						{ issues.map( ( issue ) => (
							<li key={ issue }>{ issue }</li>
						) ) }
					</ul>
				</Notice>
			) }
			{ history.length > 0 && (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '以前の版に戻す', 'wp-neco' ) }
					value=""
					options={ [
						{ value: '', label: __( '版を選ぶ…', 'wp-neco' ) },
						...history
							.map( ( item, index ) => ( {
								value: String( index ),
								label: sprintf(
									/* translators: 1: date and time, 2: user name */
									__( '%1$s（%2$s）', 'wp-neco' ),
									new Date(
										item.time * 1000
									).toLocaleString(),
									item.user || '—'
								),
							} ) )
							.reverse(),
					] }
					onChange={ ( value: string ) => {
						if ( value !== '' && history[ Number( value ) ] ) {
							set( history[ Number( value ) ].css );
						}
					} }
					help={ __(
						'保存した版を最大20件まで残します。選ぶと内容が置き換わり、保存すると確定します。',
						'wp-neco'
					) }
				/>
			) }
		</PluginDocumentSettingPanel>
	);
}
