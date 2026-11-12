/**
 * WP-NECO 条件付き表示 (neco/conditional) — shows the inner blocks only when the conditions
 * match. In the editor the content is always visible with a summary of the conditions.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InnerBlocks,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	CheckboxControl,
	FormTokenField,
	PanelBody,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import metadata from './block.json';
import './style.css';

const DEVICES = [
	{ value: 'desktop', label: 'PC' },
	{ value: 'tablet', label: 'タブレット' },
	{ value: 'mobile', label: 'スマホ' },
];

const data = (): {
	languages: Array< { slug: string; name: string } >;
	roles: Record< string, string >;
} => ( window as any ).necoBlocks || { languages: [], roles: {} };

function summary( a: any ): string {
	const { roles } = data();
	const parts: string[] = [];
	if ( a.login === 'in' ) {
		parts.push( 'ログイン中' );
	} else if ( a.login === 'out' ) {
		parts.push( 'ログインしていない' );
	}
	if ( a.roles?.length ) {
		parts.push(
			`役割：${ a.roles
				.map( ( r: string ) => roles[ r ] || r )
				.join( '・' ) }`
		);
	}
	if ( a.languages?.length ) {
		parts.push( `言語：${ a.languages.join( '・' ) }` );
	}
	if ( a.from ) {
		parts.push( `${ a.from.replace( 'T', ' ' ) } から` );
	}
	if ( a.until ) {
		parts.push( `${ a.until.replace( 'T', ' ' ) } まで` );
	}
	if ( a.devices?.length < 3 ) {
		parts.push(
			`画面：${ DEVICES.filter( ( d ) => a.devices.includes( d.value ) )
				.map( ( d ) => d.label )
				.join( '・' ) }`
		);
	}
	if ( a.postTypes?.length ) {
		parts.push( `投稿タイプ：${ a.postTypes.join( '・' ) }` );
	}
	return parts.length ? parts.join( '／' ) : '条件なし（常に表示）';
}

function Edit( { attributes: a, setAttributes }: any ) {
	const { languages, roles } = data();
	const blockProps = useBlockProps( { className: 'is-editing' } );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-cond__inner' },
		{ renderAppender: InnerBlocks.ButtonBlockAppender }
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '表示する条件', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ログイン', 'wp-neco' ) }
						value={ a.login }
						options={ [
							{
								value: 'any',
								label: __( '問わない', 'wp-neco' ),
							},
							{
								value: 'in',
								label: __( 'ログイン中の人だけ', 'wp-neco' ),
							},
							{
								value: 'out',
								label: __(
									'ログインしていない人だけ',
									'wp-neco'
								),
							},
						] }
						onChange={ ( login: string ) =>
							setAttributes( { login } )
						}
					/>
					<FormTokenField
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '役割（空なら問わない）', 'wp-neco' ) }
						value={ ( a.roles || [] ).map(
							( r: string ) => roles[ r ] || r
						) }
						suggestions={ Object.values( roles ) }
						onChange={ ( names: any[] ) =>
							setAttributes( {
								roles: names
									.map(
										( n: any ) =>
											Object.keys( roles ).find(
												( k ) =>
													roles[ k ] ===
													( n.value ?? n )
											) ||
											( n.value ?? n )
									)
									.filter( Boolean ),
							} )
						}
					/>
					{ languages.length > 0 && (
						<FormTokenField
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '言語（空なら問わない）', 'wp-neco' ) }
							value={ a.languages || [] }
							suggestions={ languages.map( ( l ) => l.slug ) }
							onChange={ ( list: any[] ) =>
								setAttributes( {
									languages: list.map(
										( l: any ) => l.value ?? l
									),
								} )
							}
						/>
					) }
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '表示を始める日時（任意）', 'wp-neco' ) }
						type="datetime-local"
						value={ a.from }
						onChange={ ( from: string ) =>
							setAttributes( { from } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '表示を終える日時（任意）', 'wp-neco' ) }
						type="datetime-local"
						value={ a.until }
						onChange={ ( until: string ) =>
							setAttributes( { until } )
						}
					/>
					<p className="components-base-control__help">
						{ __(
							'日時はサイトのタイムゾーンです。ページキャッシュを使っている場合は、キャッシュの更新時に切り替わります。',
							'wp-neco'
						) }
					</p>
					<fieldset>
						<legend>{ __( '表示する画面', 'wp-neco' ) }</legend>
						{ DEVICES.map( ( d ) => (
							<CheckboxControl
								__nextHasNoMarginBottom
								key={ d.value }
								label={ d.label }
								checked={ ( a.devices || [] ).includes(
									d.value
								) }
								onChange={ ( on: boolean ) =>
									setAttributes( {
										devices: on
											? [
													...( a.devices || [] ),
													d.value,
											  ]
											: ( a.devices || [] ).filter(
													( x: string ) =>
														x !== d.value
											  ),
									} )
								}
							/>
						) ) }
					</fieldset>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<p className="neco-cond__label">
					{ __( '条件付き表示：', 'wp-neco' ) }
					{ summary( a ) }
				</p>
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: () => <InnerBlocks.Content />,
} );
