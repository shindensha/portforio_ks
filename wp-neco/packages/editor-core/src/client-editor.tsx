/**
 * 「納品先編集者」(D-19): producers open a post for client editors from the document sidebar.
 * The flag is post meta `_neco_client_editable`; the server only accepts it from users who can
 * edit others' posts and are not client editors themselves.
 */
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { ToggleControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';

function ClientEditorPanel() {
	const postType = useSelect(
		( select: any ) => select( 'core/editor' )?.getCurrentPostType?.(),
		[]
	);
	const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' ) as [
		Record< string, any > | undefined,
		( value: Record< string, any > ) => void,
		unknown,
	];
	const config = ( window as any ).necoClientEditor || {};
	if (
		! config.canProduce ||
		! [ 'post', 'page' ].includes( postType ) ||
		! meta ||
		! ( '_neco_client_editable' in meta )
	) {
		return null;
	}
	return (
		<PluginDocumentSettingPanel
			name="neco-client-editor"
			title={ __( '納品先の編集（WP-NECO）', 'wp-neco' ) }
			className="neco-client-editor-panel"
		>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( '納品先編集者に編集を許可する', 'wp-neco' ) }
				help={ __(
					'許可すると「納品先編集者」ロールの利用者が、このページの文章と画像だけを変更できます。ブロックの追加・削除、見た目・効果・CSS の変更はできません。',
					'wp-neco'
				) }
				checked={ Boolean( meta._neco_client_editable ) }
				onChange={ ( value: boolean ) =>
					setMeta( { ...meta, _neco_client_editable: value } )
				}
			/>
		</PluginDocumentSettingPanel>
	);
}

export function registerClientEditorPanel(): void {
	registerPlugin( 'neco-client-editor', { render: ClientEditorPanel } );
}
