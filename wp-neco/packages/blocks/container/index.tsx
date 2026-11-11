/**
 * WP-NECO コンテナ (neco/container) — F10, design §7.8.1.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType, registerBlockVariation } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
	useSettings,
} from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
	Notice,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { useRefEffect } from '@wordpress/compose';
import metadata from './block.json';
import {
	classesAndStyle,
	formatRatios,
	parseRatios,
	ratiosFor,
	template,
	type ContainerAttributes,
	type Device,
} from './shared';
import { RatioHandles } from './handles';
import './style.css';
import './editor.css';

const DEVICE_OF: Record< string, Device > = {
	Desktop: 'base',
	Tablet: 'tablet',
	Mobile: 'mobile',
};

const DEVICE_LABEL: Record< Device, string > = {
	base: 'PC',
	tablet: 'タブレット',
	mobile: 'スマホ',
};

function Edit( { attributes, setAttributes, isSelected }: any ) {
	const attrs = attributes as ContainerAttributes;
	const deviceType = useSelect(
		( select: any ) =>
			select( 'core/editor' )?.getDeviceType?.() ?? 'Desktop',
		[]
	);
	const device = DEVICE_OF[ deviceType ] ?? 'base';
	const current = ratiosFor( attrs.ratios, device );
	const ownRatios = attrs.ratios?.[ device ];
	const [ element, setElement ] = useState< HTMLElement | null >( null );
	const [ preview, setPreview ] = useState< number[] | null >( null );
	const [ ratioText, setRatioText ] = useState< string | null >( null );
	const [ spacingSizes ] = useSettings( 'spacing.spacingSizes' ) as [
		any[] | undefined,
	];

	const ref = useRefEffect( ( node: HTMLElement ) => {
		setElement( node );
		return () => setElement( null );
	}, [] );

	const { className, style } = classesAndStyle( attrs );
	// While dragging, show the new ratios for the device being edited without saving each step.
	if ( preview && attrs.mode === 'grid' && ! attrs.bento ) {
		style[ `--neco-cols-${ device }` ] = template( preview ) as string;
	}
	const blockProps = useBlockProps( { ref, className, style } );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		template: [
			[ 'core/group', {} ],
			[ 'core/group', {} ],
		],
		templateLock: false,
	} );

	const setRatios = ( ratios: number[] | undefined ) => {
		const next = { ...( attrs.ratios || {} ) };
		if ( ratios ) {
			next[ device ] = ratios;
		} else {
			delete next[ device ];
		}
		setAttributes( { ratios: next } );
	};

	const showHandles =
		isSelected &&
		attrs.mode === 'grid' &&
		! attrs.bento &&
		current.length > 1;

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '並べ方', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '方式', 'wp-neco' ) }
						value={ attrs.bento ? 'bento' : attrs.mode }
						options={ [
							{
								value: 'grid',
								label: __( 'グリッド（列の比率）', 'wp-neco' ),
							},
							{
								value: 'bento',
								label: __(
									'ベント（大小のカード）',
									'wp-neco'
								),
							},
							{
								value: 'flex',
								label: __(
									'フレックス（自由に並べる）',
									'wp-neco'
								),
							},
						] }
						onChange={ ( value: string ) =>
							setAttributes(
								value === 'bento'
									? {
											mode: 'grid',
											bento: attrs.bento || 'a',
									  }
									: { mode: value, bento: '' }
							)
						}
					/>
					{ attrs.mode === 'grid' && ! attrs.bento && (
						<>
							<Notice
								status="info"
								isDismissible={ false }
								className="neco-container__device"
							>
								{ sprintf(
									/* translators: %s: device name */
									__(
										'%s の比率を編集しています。端末の切り替えはエディター上部のプレビューから行います。',
										'wp-neco'
									),
									DEVICE_LABEL[ device ]
								) }
							</Notice>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '列の数', 'wp-neco' ) }
								value={ current.length }
								min={ 1 }
								max={ 6 }
								onChange={ ( count?: number ) => {
									const n = count ?? 1;
									const next = current.slice( 0, n );
									while ( next.length < n ) {
										next.push( 1 );
									}
									setRatios( next );
								} }
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '列の比率', 'wp-neco' ) }
								help={ __(
									'例：1:2、1:1:1。ブロック上の境目をドラッグしても変えられます。',
									'wp-neco'
								) }
								value={ ratioText ?? formatRatios( current ) }
								onChange={ ( text: string ) => {
									setRatioText( text );
									const parsed = parseRatios( text );
									if ( parsed ) {
										setRatios( parsed );
									}
								} }
								onBlur={ () => setRatioText( null ) }
							/>
							{ device !== 'base' && (
								<ToggleControl
									__nextHasNoMarginBottom
									label={ sprintf(
										/* translators: %s: device name */
										__(
											'%s では大きい画面の比率を使う',
											'wp-neco'
										),
										DEVICE_LABEL[ device ]
									) }
									checked={ ! ownRatios }
									onChange={ ( inherit: boolean ) =>
										setRatios(
											inherit ? undefined : [ ...current ]
										)
									}
								/>
							) }
						</>
					) }
					{ attrs.mode === 'grid' && attrs.bento && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( 'ベントの形', 'wp-neco' ) }
								value={ attrs.bento }
								options={ [
									{
										value: 'a',
										label: __(
											'大1＋小（4列）',
											'wp-neco'
										),
									},
									{
										value: 'b',
										label: __(
											'縦長＋横長（3列）',
											'wp-neco'
										),
									},
									{
										value: 'c',
										label: __(
											'横長を交互に（4列）',
											'wp-neco'
										),
									},
								] }
								onChange={ ( bento: string ) =>
									setAttributes( { bento } )
								}
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '1段の最小の高さ', 'wp-neco' ) }
								value={ attrs.rowMin }
								onChange={ ( rowMin: string ) =>
									setAttributes( { rowMin } )
								}
							/>
						</>
					) }
					{ attrs.mode === 'flex' && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '向き', 'wp-neco' ) }
								value={ attrs.flexDirection }
								options={ [
									{
										value: 'row',
										label: __( '横に並べる', 'wp-neco' ),
									},
									{
										value: 'column',
										label: __( '縦に並べる', 'wp-neco' ),
									},
								] }
								onChange={ ( flexDirection: string ) =>
									setAttributes( { flexDirection } )
								}
							/>
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'入りきらないときは折り返す',
									'wp-neco'
								) }
								checked={ attrs.flexWrap }
								onChange={ ( flexWrap: boolean ) =>
									setAttributes( { flexWrap } )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '寄せ方', 'wp-neco' ) }
								value={ attrs.justify }
								options={ [
									{
										value: 'start',
										label: __( '先頭に寄せる', 'wp-neco' ),
									},
									{
										value: 'center',
										label: __( '中央', 'wp-neco' ),
									},
									{
										value: 'end',
										label: __( '末尾に寄せる', 'wp-neco' ),
									},
									{
										value: 'space-between',
										label: __( '両端に広げる', 'wp-neco' ),
									},
								] }
								onChange={ ( justify: string ) =>
									setAttributes( { justify } )
								}
							/>
						</>
					) }
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '縦の揃え', 'wp-neco' ) }
						value={ attrs.alignItems }
						options={ [
							{
								value: 'stretch',
								label: __( '高さを揃える', 'wp-neco' ),
							},
							{ value: 'start', label: __( '上', 'wp-neco' ) },
							{ value: 'center', label: __( '中央', 'wp-neco' ) },
							{ value: 'end', label: __( '下', 'wp-neco' ) },
						] }
						onChange={ ( alignItems: string ) =>
							setAttributes( { alignItems } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '間隔', 'wp-neco' ) }
						value={ attrs.gap }
						options={ [
							{ value: '0', label: __( 'なし', 'wp-neco' ) },
							...( spacingSizes ?? [] ).map( ( size: any ) => ( {
								value: `var:preset|spacing|${ size.slug }`,
								label: size.name,
							} ) ),
						] }
						onChange={ ( gap: string ) => setAttributes( { gap } ) }
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...innerBlocksProps }>
				{ innerBlocksProps.children }
				{ showHandles && (
					<RatioHandles
						container={ element }
						ratios={ current }
						onPreview={ setPreview }
						onChange={ ( ratios ) => {
							setPreview( null );
							setRatios( ratios );
						} }
					/>
				) }
			</div>
		</>
	);
}

function Save( { attributes }: any ) {
	const { className, style } = classesAndStyle(
		attributes as ContainerAttributes
	);
	const blockProps = useBlockProps.save( { className, style } );
	const innerBlocksProps = useInnerBlocksProps.save( blockProps );
	return <div { ...innerBlocksProps } />;
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: Save,
} );

registerBlockVariation( 'neco/container', {
	name: 'bento',
	title: __( 'WP-NECO ベント', 'wp-neco' ),
	description: __( '大小のカードを組み合わせたグリッドです。', 'wp-neco' ),
	icon: 'grid-view',
	attributes: { mode: 'grid', bento: 'a' },
	innerBlocks: [
		[ 'core/group', { className: 'is-style-neco-card' } ],
		[ 'core/group', { className: 'is-style-neco-card' } ],
		[ 'core/group', { className: 'is-style-neco-card' } ],
		[ 'core/group', { className: 'is-style-neco-card' } ],
		[ 'core/group', { className: 'is-style-neco-card' } ],
	],
	scope: [ 'inserter', 'transform' ],
	isActive: ( attributes: any ) => Boolean( attributes.bento ),
} );
