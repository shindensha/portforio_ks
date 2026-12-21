/**
 * 「目次（WP-NECO）」 in the document sidebar: turn the automatic table of contents off for this
 * page (`_neco_page` → `toc.off`). Shown only while automatic insertion is on for the post type.
 */
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { ToggleControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';

interface TocConfig {
	auto?: boolean;
	postTypes?: string[];
}

function TocPagePanel() {
	const config: TocConfig = ( window as any ).necoBlocks?.toc || {};
	const { postType, hasBlock } = useSelect( ( select: any ) => {
		const walk = ( list: any[] ): boolean =>
			( list || [] ).some(
				( b: any ) => b?.name === 'neco/toc' || walk( b?.innerBlocks )
			);
		return {
			postType: select( 'core/editor' )?.getCurrentPostType?.() as string,
			hasBlock: walk( select( 'core/block-editor' )?.getBlocks?.() ),
		};
	}, [] );
	const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' ) as [
		Record< string, any > | undefined,
		( value: Record< string, any > ) => void,
		unknown,
	];
	if (
		! config.auto ||
		! ( config.postTypes || [] ).includes( postType ) ||
		! meta ||
		! ( '_neco_page' in meta )
	) {
		return null;
	}
	const page = ( meta._neco_page || {} ) as { toc?: { off?: boolean } };
	const off = !! page.toc?.off;
	return (
		<PluginDocumentSettingPanel
			name="neco-toc-page"
			title={ __( '目次（WP-NECO）', 'wp-neco' ) }
		>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'このページには目次を自動で入れない', 'wp-neco' ) }
				help={
					hasBlock
						? __(
								'目次ブロックを置いているので、自動の目次は入りません。',
								'wp-neco'
						  )
						: __(
								'オフのときは、見出しが設定の数以上あれば最初の見出しの前に入ります。',
								'wp-neco'
						  )
				}
				checked={ off }
				onChange={ ( value: boolean ) => {
					const next = { ...page };
					if ( value ) {
						next.toc = { off: true };
					} else {
						delete next.toc;
					}
					setMeta( { ...meta, _neco_page: next } );
				} }
			/>
		</PluginDocumentSettingPanel>
	);
}

export function registerTocPage(): void {
	registerPlugin( 'neco-toc-page', { render: TocPagePanel } );
}
