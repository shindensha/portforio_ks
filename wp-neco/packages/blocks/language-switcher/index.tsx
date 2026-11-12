/**
 * WP-NECO 言語切替 (neco/language-switcher) — links to the translations of the current page.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { PanelBody, SelectControl, ToggleControl } from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import metadata from './block.json';
import './style.css';

function Edit( { attributes: a, setAttributes }: any ) {
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '言語切替', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '表示方法', 'wp-neco' ) }
						value={ a.display }
						options={ [
							{
								value: 'list',
								label: __( '並べて表示', 'wp-neco' ),
							},
							{
								value: 'dropdown',
								label: __( '開閉するメニュー', 'wp-neco' ),
							},
						] }
						onChange={ ( display: string ) =>
							setAttributes( { display } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '表記', 'wp-neco' ) }
						value={ a.label }
						options={ [
							{
								value: 'name',
								label: __(
									'言語名（日本語、English）',
									'wp-neco'
								),
							},
							{
								value: 'slug',
								label: __( '略号（JA、EN）', 'wp-neco' ),
							},
						] }
						onChange={ ( label: string ) =>
							setAttributes( { label } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '向き', 'wp-neco' ) }
						value={ a.orientation }
						options={ [
							{
								value: 'horizontal',
								label: __( '横', 'wp-neco' ),
							},
							{ value: 'vertical', label: __( '縦', 'wp-neco' ) },
						] }
						onChange={ ( orientation: string ) =>
							setAttributes( { orientation } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '表示中の言語を出さない', 'wp-neco' ) }
						checked={ a.hideCurrent }
						onChange={ ( hideCurrent: boolean ) =>
							setAttributes( { hideCurrent } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '翻訳がない言語を出さない', 'wp-neco' ) }
						help={ __(
							'オフのときは、翻訳がない言語はその言語のトップページへ移動します。',
							'wp-neco'
						) }
						checked={ a.hideUntranslated }
						onChange={ ( hideUntranslated: boolean ) =>
							setAttributes( { hideUntranslated } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...useBlockProps() }>
				<ServerSideRender
					block="neco/language-switcher"
					attributes={ a }
					skipBlockSupportAttributes
				/>
			</div>
		</>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: () => null } );
