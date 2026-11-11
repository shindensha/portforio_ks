import apiFetch from '@wordpress/api-fetch';
import { dispatch, select } from '@wordpress/data';
import { buildIndex, type SettingDef } from './search';

export interface StudioData {
	settings: SettingDef[];
	site: Record< string, { value: unknown; layer: string } | null >;
	canManageSite: boolean;
	canEditDesign: boolean;
	theme: string;
	siteEditorUrl: string;
	quickInserter: { enabled: boolean; fixed: string[] };
}

export const data: StudioData = ( window as any ).necoStudio || {
	settings: [],
	site: {},
	canManageSite: false,
	canEditDesign: false,
	theme: '',
	siteEditorUrl: '',
	quickInserter: { enabled: false, fixed: [] },
};

export const index = buildIndex( data.settings );

export const SIDEBAR = 'neco-studio/neco-settings-search';

/** What "開く" does for a setting, depending on where its value is stored. */
export interface Target {
	kind: 'page' | 'site-inline' | 'global-styles' | 'header' | 'none';
	label: string;
	url?: string;
}

export function targetOf( def: SettingDef, postType: string | null ): Target {
	const storage = def.storage || {};
	if (
		storage.page &&
		postType &&
		postType !== 'wp_template' &&
		postType !== 'wp_template_part'
	) {
		return { kind: 'page', label: 'このページの設定を開く' };
	}
	if (
		storage.site?.startsWith( 'option:' ) &&
		[ 'boolean', 'enum' ].includes( def.type ) &&
		data.canManageSite
	) {
		return { kind: 'site-inline', label: '' };
	}
	if ( storage.site?.startsWith( 'globalStyles:' ) ) {
		return {
			kind: 'global-styles',
			label: 'サイトエディターのスタイルで開く',
			url: `${ data.siteEditorUrl }?p=%2Fstyles`,
		};
	}
	if ( storage.template?.includes( '#necoHeader' ) ) {
		return {
			kind: 'header',
			label: 'ヘッダーを編集する',
			url: `${
				data.siteEditorUrl
			}?p=%2Fwp_template_part%2F${ encodeURIComponent(
				`${ data.theme }//header`
			) }&canvas=edit`,
		};
	}
	return { kind: 'none', label: '' };
}

/** Opens the document sidebar with the WP-NECO page display panel expanded. */
export function openPageSettings(): void {
	const editPost = dispatch( 'core/edit-post' ) as any;
	const editor = dispatch( 'core/editor' ) as any;
	editPost?.openGeneralSidebar?.( 'edit-post/document' );
	const panel = 'neco-page-display/neco-page-display';
	const isOpened = ( select( 'core/editor' ) as any )?.isEditorPanelOpened?.(
		panel
	);
	if ( ! isOpened ) {
		(
			editor?.toggleEditorPanelOpened ?? editPost?.toggleEditorPanelOpened
		)?.( panel );
	}
	window.setTimeout( () => {
		const el =
			document.querySelector< HTMLElement >( '.neco-page-display' );
		el?.scrollIntoView( { block: 'start', behavior: 'smooth' } );
		el?.classList.add( 'neco-flash' );
		window.setTimeout( () => el?.classList.remove( 'neco-flash' ), 1600 );
	}, 150 );
}

export async function saveSite( id: string, value: unknown ): Promise< void > {
	await apiFetch( {
		path: '/neco/v1/site',
		method: 'POST',
		data: { id, value },
	} );
	data.site[ id ] = { value, layer: 'site' };
}
