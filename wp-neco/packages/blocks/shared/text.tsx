/**
 * Main text, body and button shared by the cover-type blocks (attributes heading, headingTag,
 * body, buttonText, buttonUrl, buttonColor, buttonTextColor).
 */
import { __ } from '@wordpress/i18n';
import { RichText } from '@wordpress/block-editor';
import { PanelBody, SelectControl, TextControl } from '@wordpress/components';
import { colorCss, media } from './design';
import { ColorField } from './controls';

export const HEADING_TAGS = [ 'p', 'h1', 'h2', 'h3' ];

export function buttonStyle( a: any ) {
	return {
		backgroundColor: colorCss( a.buttonColor ) || undefined,
		color: colorCss( a.buttonTextColor ) || undefined,
	};
}

export function TextSave( { attributes: a }: { attributes: any } ) {
	const url = media( { url: a.buttonUrl } ).url;
	const tag = HEADING_TAGS.includes( a.headingTag ) ? a.headingTag : 'p';
	return (
		<>
			{ a.heading && (
				<RichText.Content
					tagName={ tag }
					className="neco-cover__heading"
					value={ a.heading }
					data-neco-split-target=""
				/>
			) }
			{ a.body && (
				<RichText.Content
					tagName="p"
					className="neco-cover__body"
					value={ a.body }
				/>
			) }
			{ a.buttonText && url && (
				<div className="neco-cover__actions">
					<RichText.Content
						tagName="a"
						className="neco-cover__button"
						href={ url }
						style={ buttonStyle( a ) }
						value={ a.buttonText }
					/>
				</div>
			) }
		</>
	);
}

export function TextEdit( {
	attributes: a,
	setAttributes,
}: {
	attributes: any;
	setAttributes: ( v: any ) => void;
} ) {
	return (
		<>
			<RichText
				tagName={
					HEADING_TAGS.includes( a.headingTag ) ? a.headingTag : 'p'
				}
				className="neco-cover__heading"
				value={ a.heading }
				onChange={ ( heading: string ) => setAttributes( { heading } ) }
				placeholder={ __( 'メインテキスト', 'wp-neco' ) }
			/>
			<RichText
				tagName="p"
				className="neco-cover__body"
				value={ a.body }
				onChange={ ( body: string ) => setAttributes( { body } ) }
				placeholder={ __( '本文（任意）', 'wp-neco' ) }
			/>
			<div className="neco-cover__actions">
				<RichText
					tagName="span"
					className="neco-cover__button"
					style={ buttonStyle( a ) }
					value={ a.buttonText }
					allowedFormats={ [] }
					withoutInteractiveFormatting
					onChange={ ( buttonText: string ) =>
						setAttributes( { buttonText } )
					}
					placeholder={ __( 'ボタン（任意）', 'wp-neco' ) }
				/>
			</div>
		</>
	);
}

export function TextPanel( {
	attributes: a,
	setAttributes,
}: {
	attributes: any;
	setAttributes: ( v: any ) => void;
} ) {
	return (
		<PanelBody
			title={ __( '文字とボタン', 'wp-neco' ) }
			initialOpen={ false }
		>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'メインテキストの要素', 'wp-neco' ) }
				help={ __(
					'ページの見出し構造に合わせて選びます。装飾だけなら「段落」のままにします。',
					'wp-neco'
				) }
				value={ a.headingTag }
				options={ [
					{ value: 'p', label: __( '段落', 'wp-neco' ) },
					{ value: 'h1', label: 'H1' },
					{ value: 'h2', label: 'H2' },
					{ value: 'h3', label: 'H3' },
				] }
				onChange={ ( headingTag: string ) =>
					setAttributes( { headingTag } )
				}
			/>
			<ColorField
				label={ __( '文字の色', 'wp-neco' ) }
				value={ a.textColor }
				onChange={ ( textColor ) => setAttributes( { textColor } ) }
			/>
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				type="url"
				label={ __( 'ボタンのリンク先 URL', 'wp-neco' ) }
				help={ __(
					'ボタンの文字は本文の下で直接入力します。URL と文字の両方があるときに表示します。',
					'wp-neco'
				) }
				value={ a.buttonUrl }
				onChange={ ( buttonUrl: string ) =>
					setAttributes( { buttonUrl } )
				}
			/>
			<ColorField
				label={ __( 'ボタンの背景色', 'wp-neco' ) }
				value={ a.buttonColor }
				onChange={ ( buttonColor ) => setAttributes( { buttonColor } ) }
			/>
			<ColorField
				label={ __( 'ボタンの文字色', 'wp-neco' ) }
				value={ a.buttonTextColor }
				onChange={ ( buttonTextColor ) =>
					setAttributes( { buttonTextColor } )
				}
			/>
		</PanelBody>
	);
}

/** block.json attributes for the text parts (copied into each block.json). */
export const TEXT_ATTRIBUTES = [
	'heading',
	'headingTag',
	'body',
	'buttonText',
	'buttonUrl',
	'buttonColor',
	'buttonTextColor',
	'textColor',
];
