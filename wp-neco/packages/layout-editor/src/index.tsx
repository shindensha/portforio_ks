/**
 * WP-NECO Layout — editor UI.
 * - Document panel "表示（WP-NECO）": page-level header / logo / menu / footer / title switches (F11).
 * - The same panel on a template in the site editor sets that template's defaults
 *   (resolution: page → template → site, design §7.8.3).
 * - Header behaviour panel on the header part's top-level group (§7.8.5).
 */
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import { PluginDocumentSettingPanel } from '@wordpress/editor';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment, useEffect, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { InspectorControls } from '@wordpress/block-editor';
import {
	Notice,
	PanelBody,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useEntityProp } from '@wordpress/core-data';
import { BuilderPanel } from './builder';
import { LanguageNavPanel } from './language-nav';
import './editor.css';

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
	{
		value: 'inherit',
		label: __( 'テンプレート・サイトの設定に従う', 'wp-neco' ),
	},
	{ value: 'show', label: __( '表示する', 'wp-neco' ) },
	{ value: 'hide', label: __( '表示しない', 'wp-neco' ) },
];

/**
 * This page's own header / footer part (conditional header, design §7.8.5).
 * @param root0
 * @param root0.area
 * @param root0.value
 * @param root0.onChange
 */
function PartPicker( {
	area,
	value,
	onChange,
}: {
	area: 'header' | 'footer';
	value: string;
	onChange: ( v: string ) => void;
} ) {
	const parts = useSelect(
		( select: any ) =>
			(
				select( 'core' ).getEntityRecords(
					'postType',
					'wp_template_part',
					{
						per_page: -1,
					}
				) || []
			).filter( ( p: any ) => p.area === area ),
		[ area ]
	);
	if ( parts.length < 2 ) {
		return null;
	}
	return (
		<SelectControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={
				area === 'header'
					? __( 'このページのヘッダーの種類', 'wp-neco' )
					: __( 'このページのフッターの種類', 'wp-neco' )
			}
			value={ value }
			options={ [
				{
					value: '',
					label: __( 'ルール・テンプレートに従う', 'wp-neco' ),
				},
				...parts.map( ( p: any ) => ( {
					value: p.slug,
					label: p.title?.rendered || p.slug,
				} ) ),
			] }
			onChange={ onChange }
		/>
	);
}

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
				className="neco-setting-page-display-header"
				label={ __( 'ヘッダー', 'wp-neco' ) }
				value={ display.header ?? 'inherit' }
				options={ SHOW_HIDE }
				onChange={ ( value: string ) => set( 'header', value ) }
			/>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				className="neco-setting-page-display-logo"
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
				className="neco-setting-page-display-nav"
				label={ __( 'メニュー', 'wp-neco' ) }
				disabled={ headerHidden }
				value={ display.nav ?? 'inherit' }
				options={ SHOW_HIDE }
				onChange={ ( value: string ) => set( 'nav', value ) }
			/>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				className="neco-setting-page-display-transparentHeader"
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
						label: __(
							'テンプレート・サイトの設定に従う',
							'wp-neco'
						),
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
				className="neco-setting-page-display-title"
				label={ __( 'ページのタイトル', 'wp-neco' ) }
				value={ display.title ?? 'inherit' }
				options={ SHOW_HIDE }
				onChange={ ( value: string ) => set( 'title', value ) }
			/>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				className="neco-setting-page-display-footer"
				label={ __( 'フッター', 'wp-neco' ) }
				value={ display.footer ?? 'inherit' }
				options={ SHOW_HIDE }
				onChange={ ( value: string ) => set( 'footer', value ) }
			/>
			<PartPicker
				area="header"
				value={ meta._neco_header_part || '' }
				onChange={ ( v ) =>
					setMeta( { ...meta, _neco_header_part: v } )
				}
			/>
			<PartPicker
				area="footer"
				value={ meta._neco_footer_part || '' }
				onChange={ ( v ) =>
					setMeta( { ...meta, _neco_footer_part: v } )
				}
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

const SITE_SHOW_HIDE = [
	{ value: 'inherit', label: __( 'サイトの設定に従う', 'wp-neco' ) },
	...SHOW_HIDE.slice( 1 ),
];

const DISPLAY_KEYS: Array< keyof Display > = [
	'header',
	'logo',
	'nav',
	'transparentHeader',
	'title',
	'footer',
];

const TEMPLATE_LABELS: Record< keyof Display, string > = {
	header: __( 'ヘッダー', 'wp-neco' ),
	logo: __( 'ロゴ・サイト名', 'wp-neco' ),
	nav: __( 'メニュー', 'wp-neco' ),
	transparentHeader: __( 'ヘッダーを透明にして重ねる', 'wp-neco' ),
	title: __( 'ページのタイトル', 'wp-neco' ),
	footer: __( 'フッター', 'wp-neco' ),
};

/**
 * Template defaults (site editor, wp_template). Stored per template slug on the server and
 * used for every page shown with this template unless the page sets its own value.
 */
function TemplateDisplayPanel() {
	const templateId = useSelect( ( select: any ) => {
		const editor = select( 'core/editor' );
		return editor?.getCurrentPostType?.() === 'wp_template'
			? String( editor.getCurrentPostId?.() ?? '' )
			: '';
	}, [] );
	const [ values, setValues ] = useState< Record< string, string > >( {} );
	const [ error, setError ] = useState( '' );

	useEffect( () => {
		if ( ! templateId ) {
			return;
		}
		apiFetch( {
			path: `/neco/v1/template?template=${ encodeURIComponent(
				templateId
			) }`,
		} )
			.then( ( response: any ) => setValues( response?.values || {} ) )
			.catch( () =>
				setError( __( '設定を読み込めませんでした。', 'wp-neco' ) )
			);
	}, [ templateId ] );

	if ( ! templateId ) {
		return null;
	}
	const valueOf = ( key: keyof Display ) =>
		values[ `page.display.${ key }` ] ?? 'inherit';
	const set = ( key: keyof Display, value: string ) => {
		const id = `page.display.${ key }`;
		const previous = values;
		const next = { ...values, [ id ]: value };
		if ( value === 'inherit' ) {
			delete next[ id ];
		}
		setValues( next );
		setError( '' );
		apiFetch( {
			path: '/neco/v1/template',
			method: 'POST',
			data:
				value === 'inherit'
					? { template: templateId, id, reset: true }
					: { template: templateId, id, value },
		} )
			.then( ( response: any ) => setValues( response?.values || {} ) )
			.catch( () => {
				setValues( previous );
				setError( __( '保存できませんでした。', 'wp-neco' ) );
			} );
	};
	const headerHidden = valueOf( 'header' ) === 'hide';

	return (
		<PluginDocumentSettingPanel
			name="neco-template-display"
			title={ __( 'このテンプレートの表示（WP-NECO）', 'wp-neco' ) }
			className="neco-template-display"
		>
			<p className="description">
				{ __(
					'このテンプレートで表示するページの既定値です。ページごとの設定があれば、そちらが優先されます。変更はすぐに保存されます。',
					'wp-neco'
				) }
			</p>
			{ error && (
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) }
			{ DISPLAY_KEYS.map( ( key ) => (
				<SelectControl
					key={ key }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ TEMPLATE_LABELS[ key ] }
					disabled={
						headerHidden &&
						[ 'logo', 'nav', 'transparentHeader' ].includes( key )
					}
					value={ valueOf( key ) }
					options={
						key === 'transparentHeader'
							? [
									{
										value: 'inherit',
										label: __(
											'サイトの設定に従う',
											'wp-neco'
										),
									},
									{
										value: 'on',
										label: __( '透明にする', 'wp-neco' ),
									},
									{
										value: 'off',
										label: __( '透明にしない', 'wp-neco' ),
									},
							  ]
							: SITE_SHOW_HIDE
					}
					onChange={ ( value: string ) => set( key, value ) }
				/>
			) ) }
		</PluginDocumentSettingPanel>
	);
}

if ( config.canEditPage ) {
	registerPlugin( 'neco-page-display', { render: PageDisplayPanel } );
}
if ( config.canEditHeader ) {
	registerPlugin( 'neco-template-display', {
		render: TemplateDisplayPanel,
	} );
}

/* ------------------------------------------------------------------ Header behaviour */

interface HeaderSettings {
	sticky?: boolean;
	shrink?: boolean;
	transparent?: boolean;
	hideOnScroll?: '' | 'mobile' | 'all';
}

function useAreaRoot(
	clientId: string,
	className?: string
): 'header' | 'footer' | null {
	return useSelect(
		( select: any ) => {
			const cls = ( className || '' ).split( ' ' );
			if ( cls.includes( 'neco-header' ) ) {
				return 'header';
			}
			if ( cls.includes( 'neco-footer' ) ) {
				return 'footer';
			}
			const editor = select( 'core/editor' );
			const blockEditor = select( 'core/block-editor' );
			// Editing a header template part directly: its top-level group.
			if (
				editor?.getCurrentPostType?.() === 'wp_template_part' &&
				blockEditor.getBlockParents( clientId ).length === 0
			) {
				const area = editor.getEditedPostAttribute?.( 'area' );
				return area === 'header' || area === 'footer' ? area : null;
			}
			// Inside a template: group directly under a header template part.
			const parents: string[] = blockEditor.getBlockParents( clientId );
			const parentId = parents[ parents.length - 1 ];
			if ( ! parentId ) {
				return null;
			}
			const parent = blockEditor.getBlock( parentId );
			const area = parent?.attributes?.area;
			return parent?.name === 'core/template-part' &&
				( area === 'header' || area === 'footer' )
				? area
				: null;
		},
		[ clientId, className ]
	);
}

function HeaderPanel( { clientId, attributes, setAttributes }: any ) {
	const area = useAreaRoot( clientId, attributes.className );
	if ( ! area ) {
		return null;
	}
	if ( area === 'footer' ) {
		return (
			<InspectorControls>
				<PanelBody
					title={ __( 'フッターの配置（WP-NECO）', 'wp-neco' ) }
					initialOpen
				>
					<BuilderPanel clientId={ clientId } kind="footer" />
				</PanelBody>
			</InspectorControls>
		);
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
				title={ __( 'ヘッダーの配置（WP-NECO）', 'wp-neco' ) }
				initialOpen
			>
				<BuilderPanel clientId={ clientId } kind="header" />
			</PanelBody>
			<PanelBody
				title={ __( 'ヘッダーの動き（WP-NECO）', 'wp-neco' ) }
				initialOpen={ false }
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
		if ( props.name === 'core/navigation' && props.isSelected ) {
			return (
				<Fragment>
					<BlockEdit { ...props } />
					<LanguageNavPanel { ...props } />
				</Fragment>
			);
		}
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
