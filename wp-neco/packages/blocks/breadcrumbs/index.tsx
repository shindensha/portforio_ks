/**
 * WP-NECO パンくず (neco/breadcrumbs) — editor. The public page shows the real trail.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import metadata from './block.json';
import './style.css';

function Edit( { attributes, setAttributes }: any ) {
	const blockProps = useBlockProps();
	const items = [
		...( attributes.showHome ? [ attributes.homeLabel || 'ホーム' ] : [] ),
		__( '親ページ', 'wp-neco' ),
		...( attributes.showCurrent ? [ __( 'このページ', 'wp-neco' ) ] : [] ),
	];
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'パンくず', 'wp-neco' ) }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '先頭にホームを表示', 'wp-neco' ) }
						checked={ attributes.showHome }
						onChange={ ( showHome: boolean ) =>
							setAttributes( { showHome } )
						}
					/>
					{ attributes.showHome && (
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'ホームの表示名', 'wp-neco' ) }
							value={ attributes.homeLabel }
							onChange={ ( homeLabel: string ) =>
								setAttributes( { homeLabel } )
							}
						/>
					) }
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'最後に表示中のページ名を表示',
							'wp-neco'
						) }
						checked={ attributes.showCurrent }
						onChange={ ( showCurrent: boolean ) =>
							setAttributes( { showCurrent } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '区切り', 'wp-neco' ) }
						value={ attributes.separator }
						options={ [ '›', '/', '>', '・', '→' ].map(
							( value ) => ( { value, label: value } )
						) }
						onChange={ ( separator: string ) =>
							setAttributes( { separator } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'検索エンジン向けの構造化データを出力',
							'wp-neco'
						) }
						checked={ attributes.structuredData }
						onChange={ ( structuredData: boolean ) =>
							setAttributes( { structuredData } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<nav
				{ ...blockProps }
				aria-label={ __( 'パンくずリスト', 'wp-neco' ) }
			>
				<ol className="neco-breadcrumbs__list">
					{ items.map( ( label, i ) => (
						<li key={ i } className="neco-breadcrumbs__item">
							<span>{ label }</span>
							{ i < items.length - 1 && (
								<span
									className="neco-breadcrumbs__separator"
									aria-hidden="true"
								>
									{ attributes.separator }
								</span>
							) }
						</li>
					) ) }
				</ol>
			</nav>
		</>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: () => null } );
