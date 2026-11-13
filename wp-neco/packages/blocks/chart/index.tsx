/**
 * WP-NECO グラフ (neco/chart) — SVG chart made on the server from a WP-NECO table on the page
 * (chosen by its necoId and an optional range like A1:C6) or from CSV typed here.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import ServerSideRender from '@wordpress/server-side-render';
import { applyRange, findTables, newNecoId, toCsv } from './tables';
import metadata from './block.json';
import './style.css';

const TYPES = [
	{ value: 'bar', label: '棒グラフ' },
	{ value: 'hbar', label: '横棒グラフ' },
	{ value: 'stacked', label: '積み上げ棒グラフ' },
	{ value: 'line', label: '折れ線グラフ' },
	{ value: 'area', label: '面グラフ' },
	{ value: 'pie', label: '円グラフ（1列目の系列）' },
	{ value: 'donut', label: 'ドーナツグラフ（1列目の系列）' },
];

function Edit( { attributes: a, setAttributes }: any ) {
	// Tables on this page (WP-NECO テーブル and the standard table block). A table gets its
	// stable id (necoId) when it is chosen here, so new tables are listed too.
	const allBlocks = useSelect(
		( select: any ) => select( blockEditorStore ).getBlocks(),
		[]
	);
	const tables = useMemo( () => findTables( allBlocks ), [ allBlocks ] );
	const { updateBlockAttributes } = useDispatch( blockEditorStore ) as any;
	const chosen = tables.find( ( t ) => a.tableId && t.necoId === a.tableId );
	const options = tables.map( ( t ) => ( {
		value: t.necoId || `client:${ t.clientId }`,
		label: t.label,
	} ) );
	if ( a.tableId && ! chosen ) {
		options.push( {
			value: a.tableId,
			label: __( '（保存済みの表）', 'wp-neco' ),
		} );
	}
	const chooseTable = ( value: string ) => {
		if ( value.startsWith( 'client:' ) ) {
			const clientId = value.slice( 7 );
			const id = newNecoId();
			updateBlockAttributes( clientId, { necoId: id } );
			setAttributes( { tableId: id } );
			return;
		}
		setAttributes( { tableId: value } );
	};
	// The preview uses the table as it is in the editor now (also before saving).
	const previewAttributes =
		a.source === 'table' && chosen
			? {
					...a,
					source: 'manual',
					csv: toCsv( applyRange( chosen.rows, a.range ) ),
			  }
			: a;
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'データ', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'データの元', 'wp-neco' ) }
						value={ a.source }
						options={ [
							{
								value: 'manual',
								label: __( 'ここに入力（CSV）', 'wp-neco' ),
							},
							{
								value: 'table',
								label: __(
									'このページの表（WP-NECO テーブル・表ブロック）',
									'wp-neco'
								),
							},
						] }
						onChange={ ( source: string ) =>
							setAttributes( { source } )
						}
					/>
					{ a.source === 'manual' ? (
						<TextareaControl
							__nextHasNoMarginBottom
							label={ __(
								'データ（1行目＝系列名、1列目＝項目名。カンマかタブ区切り）',
								'wp-neco'
							) }
							rows={ 8 }
							value={ a.csv }
							onChange={ ( csv: string ) =>
								setAttributes( { csv } )
							}
						/>
					) : (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( 'テーブル', 'wp-neco' ) }
								value={ a.tableId }
								options={ [
									{
										value: '',
										label: tables.length
											? __( '（選択）', 'wp-neco' )
											: __(
													'このページに表がありません',
													'wp-neco'
											  ),
									},
									...options,
								] }
								onChange={ chooseTable }
								help={
									tables.length
										? undefined
										: __(
												'WP-NECO テーブルか、標準の「表」ブロックをこのページに追加すると選べます。',
												'wp-neco'
										  )
								}
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'範囲（任意。例：A1:C6）',
									'wp-neco'
								) }
								value={ a.range }
								onChange={ ( range: string ) =>
									setAttributes( {
										range: range.toUpperCase(),
									} )
								}
							/>
							<p className="components-base-control__help">
								{ __(
									'表の内容を変えると、保存後のグラフにも反映されます。',
									'wp-neco'
								) }
							</p>
						</>
					) }
				</PanelBody>
				<PanelBody title={ __( '見た目', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '種類', 'wp-neco' ) }
						value={ a.type }
						options={ TYPES }
						onChange={ ( type: string ) =>
							setAttributes( { type } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'タイトル', 'wp-neco' ) }
						value={ a.title }
						onChange={ ( title: string ) =>
							setAttributes( { title } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '単位（例：件、%）', 'wp-neco' ) }
						value={ a.unit }
						onChange={ ( unit: string ) =>
							setAttributes( { unit } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '高さ', 'wp-neco' ) }
						min={ 160 }
						max={ 800 }
						step={ 20 }
						value={ a.height }
						onChange={ ( height?: number ) =>
							setAttributes( { height: height ?? 320 } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '凡例を表示', 'wp-neco' ) }
						checked={ a.legend }
						onChange={ ( legend: boolean ) =>
							setAttributes( { legend } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '値を表示', 'wp-neco' ) }
						checked={ a.values }
						onChange={ ( values: boolean ) =>
							setAttributes( { values } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...useBlockProps() }>
				<ServerSideRender
					block="neco/chart"
					attributes={ previewAttributes }
					httpMethod="POST"
				/>
			</div>
		</>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: () => null } );
