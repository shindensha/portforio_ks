/**
 * WP-NECO Layout — editor UI.
 * - Document panel "表示（WP-NECO）": page-level header / logo / menu / footer / title switches (F11).
 * - Header behaviour panel on the header part's top-level group (§7.8.5).
 */
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment } from '@wordpress/element';
import { InspectorControls } from '@wordpress/block-editor';
import { PanelBody, SelectControl, ToggleControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';

const config = ( window as any ).necoLayout || {
	canEditPage: false,
	canEditHeader: false,
};

type Display = Partial<
	Record<
		'header' | 'logo' | 'nav' | 'footer' | 'title' | 'transparentHeader',
		string
	>
>;

const SHOW_HIDE = [
	{ value: 'inherit', label: __( 'サイトの設定に従う', 'wp-neco' ) },
	{ value: 'show', label: __( '表示する', 'wp-neco' ) },
	{ value: 'hide', label: __( '表示しない', 'wp-neco' ) },
];

function PageDisplayPanel() {
	const { postType, isViewable } = useSelect( ( select: any ) => {
		const type = select( 'core/editor' ).getCurrentPostType();
		const object = type ? select( 'core' ).getPostType( type ) : null;
		return { postType: type, isViewable: Boolean( object?.viewable ) };
	}, [] );
	const [ meta, setMeta ] = useEntityProp( 'postType', postType, 'meta' ) as [
		Record< string, any > | undefined,
		( value: Record< string, any > ) => void,
		unknown,
	];

	if ( ! postType || ! isViewable || ! meta ) {
		return null;
	}
	const page = ( meta._neco_page || {} ) as { display?: Display };
	const display: Display = page.display || {};
	const set = ( key: keyof Display, value: string ) => {
		const next: Display = { ...display, [ key ]: value };
		if ( value === 'inherit' ) {
			delete next[ key ];
		}
		setMeta( {
			...( meta || {} ),
			_neco_page: { ...page, display: next },
		} );
	};
	const headerHidden = display.header === 'hide';

	return (
		<PluginDocumentSettingPanel
			name="neco-page-display"
			title={ __( '表示（WP-NECO）', 'wp-neco' ) }
			className="neco-page-display"
		>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'ヘッダー', 'wp-neco' ) }
				value={ display.header ?? 'inherit' }
				options={ SHOW_HIDE }
				onChange={ ( value: string ) => set( 'header', value ) }
			/>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'ロゴ・サイト名', 'wp-neco' ) }
				help={
					headerHidden
						? __(
								'ヘッダーを表示しないため、この設定は使われません。',
								'wp-neco'
						  )
						: undefined
				}
				disabled={ headerHidden }
				value={ display.logo ?? 'inherit' }
				options={ SHOW_HIDE }
				onChange={ ( value: string ) => set( 'logo', value ) }
			/>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'メニュー', 'wp-neco' ) }
				disabled={ headerHidden }
				value={ display.nav ?? 'inherit' }
				options={ SHOW_HIDE }
				onChange={ ( value: string ) => set( 'nav', value ) }
			/>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'ヘッダーを透明にして重ねる', 'wp-neco' ) }
				disabled={ headerHidden }
				value={
					( display.transparentHeader ?? 'inherit' ) as
						| 'inherit'
						| 'on'
						| 'off'
				}
				options={ [
					{
						value: 'inherit',
						label: __( 'サイトの設定に従う', 'wp-neco' ),
					},
					{ value: 'on', label: __( '透明にする', 'wp-neco' ) },
					{ value: 'off', label: __( '透明にしない', 'wp-neco' ) },
				] }
				onChange={ ( value: string ) =>
					set( 'transparentHeader', value )
				}
			/>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'ページのタイトル', 'wp-neco' ) }
				value={ display.title ?? 'inherit' }
				options={ SHOW_HIDE }
				onChange={ ( value: string ) => set( 'title', value ) }
			/>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'フッター', 'wp-neco' ) }
				value={ display.footer ?? 'inherit' }
				options={ SHOW_HIDE }
				onChange={ ( value: string ) => set( 'footer', value ) }
			/>
			{ headerHidden && (
				<p className="description">
					{ __(
						'ヘッダーを隠すと、このページからほかのページへ移動する手段がなくなる場合があります。本文にリンクを置いてください。',
						'wp-neco'
					) }
				</p>
			) }
		</PluginDocumentSettingPanel>
	);
}

if ( config.canEditPage ) {
	registerPlugin( 'neco-page-display', { render: PageDisplayPanel } );
}

/* ------------------------------------------------------------------ Header behaviour */

interface HeaderSettings {
	sticky?: boolean;
	shrink?: boolean;
	transparent?: boolean;
	hideOnScroll?: '' | 'mobile' | 'all';
}

function useIsHeaderRoot( clientId: string, className?: string ): boolean {
	return useSelect(
		( select: any ) => {
			if ( ( className || '' ).split( ' ' ).includes( 'neco-header' ) ) {
				return true;
			}
			const editor = select( 'core/editor' );
			const blockEditor = select( 'core/block-editor' );
			// Editing a header template part directly: its top-level group.
			if (
				editor?.getCurrentPostType?.() === 'wp_template_part' &&
				blockEditor.getBlockParents( clientId ).length === 0
			) {
				const area = editor.getEditedPostAttribute?.( 'area' );
				return area === 'header';
			}
			// Inside a template: group directly under a header template part.
			const parents: string[] = blockEditor.getBlockParents( clientId );
			const parentId = parents[ parents.length - 1 ];
			if ( ! parentId ) {
				return false;
			}
			const parent = blockEditor.getBlock( parentId );
			return (
				parent?.name === 'core/template-part' &&
				parent?.attributes?.area === 'header'
			);
		},
		[ clientId, className ]
	);
}

function HeaderPanel( { clientId, attributes, setAttributes }: any ) {
	const isHeader = useIsHeaderRoot( clientId, attributes.className );
	if ( ! isHeader ) {
		return null;
	}
	const settings: HeaderSettings = attributes.necoHeader || {};
	const set = ( patch: Partial< HeaderSettings > ) => {
		const next: HeaderSettings = { ...settings, ...patch };
		( Object.keys( next ) as Array< keyof HeaderSettings > ).forEach(
			( key ) => {
				if ( ! next[ key ] ) {
					delete next[ key ];
				}
			}
		);
		setAttributes( {
			necoHeader: Object.keys( next ).length ? next : undefined,
		} );
	};
	return (
		<InspectorControls>
			<PanelBody
				title={ __( 'ヘッダーの動き（WP-NECO）', 'wp-neco' ) }
				initialOpen
			>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '画面上部に固定する', 'wp-neco' ) }
					checked={ Boolean( settings.sticky ) }
					onChange={ ( sticky: boolean ) => set( { sticky } ) }
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'スクロールしたら小さくする', 'wp-neco' ) }
					checked={ Boolean( settings.shrink ) }
					onChange={ ( shrink: boolean ) => set( { shrink } ) }
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '透明にして本文の上に重ねる', 'wp-neco' ) }
					help={ __(
						'スクロールすると通常の背景に戻ります。ページごとに切り替えることもできます。',
						'wp-neco'
					) }
					checked={ Boolean( settings.transparent ) }
					onChange={ ( transparent: boolean ) =>
						set( { transparent } )
					}
				/>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '下へスクロールしている間は隠す', 'wp-neco' ) }
					value={ settings.hideOnScroll ?? '' }
					options={ [
						{ value: '', label: __( '隠さない', 'wp-neco' ) },
						{
							value: 'mobile',
							label: __( 'スマホだけ隠す', 'wp-neco' ),
						},
						{
							value: 'all',
							label: __( 'すべての画面で隠す', 'wp-neco' ),
						},
					] }
					onChange={ ( hideOnScroll: string ) =>
						set( {
							hideOnScroll:
								hideOnScroll as HeaderSettings[ 'hideOnScroll' ],
						} )
					}
				/>
			</PanelBody>
		</InspectorControls>
	);
}

const withHeaderPanel = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		if (
			props.name !== 'core/group' ||
			! props.isSelected ||
			! config.canEditHeader
		) {
			return <BlockEdit { ...props } />;
		}
		return (
			<Fragment>
				<BlockEdit { ...props } />
				<HeaderPanel { ...props } />
			</Fragment>
		);
	},
	'withNecoHeaderPanel'
);

addFilter( 'editor.BlockEdit', 'neco/header-panel', withHeaderPanel );
