/**
 * WP-NECO モーダル (neco/modal) — a button that opens its content in a <dialog>. Without
 * JavaScript the content is shown under the button (a <details>-like fallback).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	RichText,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import metadata from './block.json';
import './style.css';

function props( a: any ) {
	return {
		className: [
			`is-width-${ a.width }`,
			`is-button-${ a.buttonStyle }`,
		].join( ' ' ),
		'data-neco-backdrop': a.closeOnBackdrop ? '1' : undefined,
	};
}

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( {
		...props( a ),
		className: `${ props( a ).className } is-editing`,
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-modal__body' },
		{
			template: [
				[
					'core/paragraph',
					{ placeholder: __( 'ダイアログの内容', 'wp-neco' ) },
				],
			],
		}
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'モーダル', 'wp-neco' ) }>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ダイアログの見出し', 'wp-neco' ) }
						help={ __(
							'読み上げでダイアログの名前になります。',
							'wp-neco'
						) }
						value={ a.title }
						onChange={ ( title: string ) =>
							setAttributes( { title } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '幅', 'wp-neco' ) }
						value={ a.width }
						options={ [
							{ value: 's', label: __( '小', 'wp-neco' ) },
							{ value: 'm', label: __( '中', 'wp-neco' ) },
							{ value: 'l', label: __( '大', 'wp-neco' ) },
							{
								value: 'full',
								label: __( '画面いっぱい', 'wp-neco' ),
							},
						] }
						onChange={ ( width: string ) =>
							setAttributes( { width } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ボタンの見た目', 'wp-neco' ) }
						value={ a.buttonStyle }
						options={ [
							{ value: 'fill', label: __( '塗り', 'wp-neco' ) },
							{
								value: 'outline',
								label: __( '枠線', 'wp-neco' ),
							},
							{
								value: 'link',
								label: __( 'リンク風', 'wp-neco' ),
							},
						] }
						onChange={ ( buttonStyle: string ) =>
							setAttributes( { buttonStyle } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '外側をクリックで閉じる', 'wp-neco' ) }
						checked={ a.closeOnBackdrop }
						onChange={ ( closeOnBackdrop: boolean ) =>
							setAttributes( { closeOnBackdrop } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<RichText
					tagName="span"
					className="neco-modal__open"
					value={ a.buttonText }
					allowedFormats={ [] }
					placeholder={ __( 'ボタンの文字', 'wp-neco' ) }
					onChange={ ( buttonText: string ) =>
						setAttributes( { buttonText } )
					}
				/>
				<div className="neco-modal__dialog">
					{ a.title && (
						<h2 className="neco-modal__title">{ a.title }</h2>
					) }
					<div { ...innerBlocksProps } />
				</div>
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<div { ...useBlockProps.save( props( a ) ) }>
			<RichText.Content
				tagName="span"
				className="neco-modal__open"
				value={ a.buttonText }
			/>
			<div className="neco-modal__dialog">
				{ a.title && (
					<h2 className="neco-modal__title">{ a.title }</h2>
				) }
				<div
					{ ...useInnerBlocksProps.save( {
						className: 'neco-modal__body',
					} ) }
				/>
			</div>
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
