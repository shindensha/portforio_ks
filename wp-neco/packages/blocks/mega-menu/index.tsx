/**
 * WP-NECO メガメニュー (neco/mega-menu, design §7.8.5) — a header button that opens a wide
 * panel holding any blocks (columns of links, images, buttons). Opens on hover or click,
 * closes with Escape or when focus leaves; on phones it opens in place like an accordion.
 * Without JavaScript the panel opens on hover and keyboard focus (CSS).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	RichText,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl, ToggleControl } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import metadata from './block.json';
import './style.css';

const TEMPLATE: any[] = [
	[
		'core/columns',
		{},
		[
			[
				'core/column',
				{},
				[
					[
						'core/heading',
						{ level: 3, placeholder: __( '見出し', 'wp-neco' ) },
					],
					[ 'core/list', {} ],
				],
			],
			[
				'core/column',
				{},
				[
					[
						'core/heading',
						{ level: 3, placeholder: __( '見出し', 'wp-neco' ) },
					],
					[ 'core/list', {} ],
				],
			],
			[ 'core/column', {}, [ [ 'core/image', {} ] ] ],
		],
	],
];

/**
 * Classes of the button look. Defaults add nothing, so blocks saved before these settings keep
 * exactly the same markup.
 *
 * @param a Block attributes.
 */
export function buttonClasses( a: any ): string {
	return [
		a.buttonStyle && a.buttonStyle !== 'text'
			? `is-btn-${ a.buttonStyle }`
			: '',
		a.buttonIcon && a.buttonIcon !== 'caret'
			? `is-icon-${ a.buttonIcon }`
			: '',
		a.buttonSize && a.buttonSize !== 'm' ? `is-size-${ a.buttonSize }` : '',
	]
		.filter( Boolean )
		.join( ' ' );
}

function Edit( { attributes: a, setAttributes, isSelected, clientId }: any ) {
	const [ preview, setPreview ] = useState( true );
	useEffect( () => {
		if ( ! a.panelId ) {
			setAttributes( {
				panelId: `neco-mega-${ clientId.slice( 0, 8 ) }`,
			} );
		}
	}, [] ); // eslint-disable-line react-hooks/exhaustive-deps
	const blockProps = useBlockProps( {
		className: [
			`is-width-${ a.width }`,
			buttonClasses( a ),
			'is-editing',
			preview || isSelected ? 'is-open' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-mega__panel' },
		{ template: TEMPLATE }
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'メガメニュー', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '開き方', 'wp-neco' ) }
						value={ a.trigger }
						options={ [
							{
								value: 'hover',
								label: __(
									'マウスを重ねる（クリックでも開く）',
									'wp-neco'
								),
							},
							{
								value: 'click',
								label: __( 'クリックしたとき', 'wp-neco' ),
							},
						] }
						onChange={ ( trigger: string ) =>
							setAttributes( { trigger } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'パネルの幅', 'wp-neco' ) }
						value={ a.width }
						options={ [
							{
								value: 'full',
								label: __( 'ヘッダーの幅いっぱい', 'wp-neco' ),
							},
							{
								value: 'auto',
								label: __(
									'中身に合わせる（ボタンの下）',
									'wp-neco'
								),
							},
						] }
						onChange={ ( width: string ) =>
							setAttributes( { width } )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( '開閉ボタン', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ボタンの形', 'wp-neco' ) }
						value={ a.buttonStyle }
						options={ [
							{
								value: 'text',
								label: __( '文字だけ', 'wp-neco' ),
							},
							{
								value: 'underline',
								label: __( '下線', 'wp-neco' ),
							},
							{
								value: 'outline',
								label: __( '枠線', 'wp-neco' ),
							},
							{
								value: 'filled',
								label: __( '塗り（角丸）', 'wp-neco' ),
							},
							{
								value: 'pill',
								label: __( '塗り（丸いボタン）', 'wp-neco' ),
							},
						] }
						onChange={ ( buttonStyle: string ) =>
							setAttributes( { buttonStyle } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '開閉の印', 'wp-neco' ) }
						help={ __(
							'開いている間は、印が向きを変えます（＋は×に、三本線は×になります）。',
							'wp-neco'
						) }
						value={ a.buttonIcon }
						options={ [
							{
								value: 'caret',
								label: __( '▼（三角）', 'wp-neco' ),
							},
							{
								value: 'chevron',
								label: __( '∨（矢印）', 'wp-neco' ),
							},
							{
								value: 'plus',
								label: __( '＋（プラス）', 'wp-neco' ),
							},
							{
								value: 'menu',
								label: __( '≡（三本線）', 'wp-neco' ),
							},
							{ value: 'none', label: __( 'なし', 'wp-neco' ) },
						] }
						onChange={ ( buttonIcon: string ) =>
							setAttributes( { buttonIcon } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ボタンの大きさ', 'wp-neco' ) }
						value={ a.buttonSize }
						options={ [
							{ value: 's', label: __( '小', 'wp-neco' ) },
							{ value: 'm', label: __( '中', 'wp-neco' ) },
							{ value: 'l', label: __( '大', 'wp-neco' ) },
						] }
						onChange={ ( buttonSize: string ) =>
							setAttributes( { buttonSize } )
						}
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'エディターでの表示', 'wp-neco' ) }
					initialOpen={ false }
				>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'エディターでパネルを開いて表示',
							'wp-neco'
						) }
						checked={ preview }
						onChange={ setPreview }
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<span className="neco-mega__toggle">
					<RichText
						tagName="span"
						value={ a.label }
						placeholder={ __( 'メニュー名', 'wp-neco' ) }
						allowedFormats={ [] }
						onChange={ ( label: string ) =>
							setAttributes( { label } )
						}
					/>
					<span className="neco-mega__caret" aria-hidden="true">
						▾
					</span>
				</span>
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	const id = a.panelId || 'neco-mega';
	const blockProps = useBlockProps.save( {
		className: [
			`is-width-${ a.width } is-trigger-${ a.trigger }`,
			buttonClasses( a ),
		]
			.filter( Boolean )
			.join( ' ' ),
		'data-wp-interactive': 'neco/mega-menu',
		'data-wp-context': JSON.stringify( { id, trigger: a.trigger } ),
		'data-wp-init': 'callbacks.init',
		'data-wp-class--is-open': 'state.isOpen',
		'data-wp-on--mouseenter': 'actions.hoverOn',
		'data-wp-on--mouseleave': 'actions.hoverOff',
		'data-wp-on--focusout': 'actions.focusOut',
		'data-wp-on--keydown': 'actions.keydown',
	} );
	return (
		<div { ...blockProps }>
			<button
				type="button"
				className="neco-mega__toggle"
				aria-expanded="false"
				aria-controls={ id }
				data-wp-bind--aria-expanded="state.isOpen"
				data-wp-on--click="actions.toggle"
			>
				<RichText.Content tagName="span" value={ a.label } />
				<span className="neco-mega__caret" aria-hidden="true">
					▾
				</span>
			</button>
			<div
				{ ...useInnerBlocksProps.save( {
					className: 'neco-mega__panel',
					id,
					'data-wp-bind--hidden': 'state.isClosed',
				} ) }
			/>
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
