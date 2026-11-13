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
	/** Design studio screen (S2), empty without the capability. */
	designStudioUrl?: string;
	quickInserter: { enabled: boolean; fixed: string[]; presets?: boolean };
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
	kind:
		| 'page'
		| 'site-inline'
		| 'global-styles'
		| 'studio'
		| 'header'
		| 'none';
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
	if ( def.studio && data.designStudioUrl ) {
		return {
			kind: 'studio',
			label: 'デザインスタジオで開く',
			url: `${ data.designStudioUrl }#field=${ encodeURIComponent(
				def.id
			) }`,
		};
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

export interface Resolved {
	value: unknown;
	layer: string;
	device: string;
}

/**
 * Effective value and layer of settings for the post being edited (design §6.2).
 *
 * @param ids    Setting ids.
 * @param postId Post being edited (0: site context).
 */
export async function resolveSettings(
	ids: string[],
	postId: number
): Promise< Record< string, Resolved > > {
	if ( ! ids.length ) {
		return {};
	}
	return ( await apiFetch( {
		path: '/neco/v1/settings/resolve',
		method: 'POST',
		data: { ids, postId },
	} ) ) as Record< string, Resolved >;
}

/**
 * Class that marks the control editing a setting, e.g. "neco-setting-page-display-header".
 * @param id
 */
export function controlClass( id: string ): string {
	return `neco-setting-${ id.replace( /[^a-zA-Z0-9]+/g, '-' ) }`;
}

/**
 * Scrolls to an element and flashes it so the eye finds it.
 * @param el
 */
export function flash( el: Element | null ): void {
	if ( ! el ) {
		return;
	}
	el.scrollIntoView( { block: 'center', behavior: 'smooth' } );
	el.classList.add( 'neco-flash' );
	window.setTimeout( () => el.classList.remove( 'neco-flash' ), 1600 );
	const control = el.querySelector< HTMLElement >(
		'select, input, button, textarea'
	);
	control?.focus( { preventScroll: true } );
}

/**
 * Opens the document sidebar with the WP-NECO page display panel expanded, and highlights
 * the control of one setting when given.
 *
 * @param settingId Setting to highlight.
 */
export function openPageSettings( settingId?: string ): void {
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
		const control = settingId
			? document.querySelector< HTMLElement >(
					`.${ controlClass( settingId ) }`
			  )
			: null;
		flash(
			control ||
				document.querySelector< HTMLElement >( '.neco-page-display' )
		);
	}, 200 );
}

export async function saveSite( id: string, value: unknown ): Promise< void > {
	await apiFetch( {
		path: '/neco/v1/site',
		method: 'POST',
		data: { id, value },
	} );
	data.site[ id ] = { value, layer: 'site' };
}
