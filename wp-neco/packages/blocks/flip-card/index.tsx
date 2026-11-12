/**
 * WP-NECO インタラクティブカード (neco/flip-card) — a card with a front and a back.
 * flip: the card turns over (click or hover). expand: the back opens below the front.
 * view.ts adds a real button (aria-pressed / aria-expanded); without JavaScript both faces
 * are shown one after the other.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { PanelBody, SelectControl, TextControl } from '@wordpress/components';
import metadata from './block.json';
import './style.css';

const LOCK = { move: true, remove: true };
const TEMPLATE: any[] = [
	[
		'core/group',
		{
			className: 'neco-flip-card__front',
			lock: LOCK,
			metadata: { name: '表' },
		},
		[
			[
				'core/heading',
				{ level: 3, placeholder: __( '表の見出し', 'wp-neco' ) },
			],
			[ 'core/paragraph', { placeholder: __( '表の説明', 'wp-neco' ) } ],
		],
	],
	[
		'core/group',
		{
			className: 'neco-flip-card__back',
			lock: LOCK,
			metadata: { name: '裏' },
		},
		[
			[
				'core/paragraph',
				{ placeholder: __( '裏面の内容', 'wp-neco' ) },
			],
		],
	],
];

function props( a: any ) {
	return {
		className: [
			`is-mode-${ a.mode }`,
			`is-trigger-${ a.trigger }`,
			`is-direction-${ a.direction }`,
		].join( ' ' ),
		style: {
			'--neco-flip-min-height': a.minHeight || '18rem',
		} as Record< string, string >,
		'data-neco-toggle-label': a.toggleLabel || undefined,
	};
}

function Edit( { attributes: a, setAttributes }: any ) {
	const blockProps = useBlockProps( {
		...props( a ),
		className: `${ props( a ).className } is-editing`,
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-flip-card__inner' },
		{
			template: TEMPLATE,
			templateLock: false,
			allowedBlocks: [ 'core/group' ],
		}
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'カードの動き', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '表示方法', 'wp-neco' ) }
						value={ a.mode }
						options={ [
							{ value: 'flip', label: __( '裏返す', 'wp-neco' ) },
							{
								value: 'expand',
								label: __( '下に開く', 'wp-neco' ),
							},
						] }
						onChange={ ( mode: string ) =>
							setAttributes( { mode } )
						}
					/>
					{ a.mode === 'flip' && (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( 'きっかけ', 'wp-neco' ) }
								help={ __(
									'ホバーを選んでも、タッチ端末とキーボードではボタンで裏返せます。',
									'wp-neco'
								) }
								value={ a.trigger }
								options={ [
									{
										value: 'click',
										label: __(
											'クリック・タップ',
											'wp-neco'
										),
									},
									{
										value: 'hover',
										label: __( 'ホバー', 'wp-neco' ),
									},
								] }
								onChange={ ( trigger: string ) =>
									setAttributes( { trigger } )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '回転の向き', 'wp-neco' ) }
								value={ a.direction }
								options={ [
									{
										value: 'horizontal',
										label: __( '左右', 'wp-neco' ),
									},
									{
										value: 'vertical',
										label: __( '上下', 'wp-neco' ),
									},
								] }
								onChange={ ( direction: string ) =>
									setAttributes( { direction } )
								}
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( 'カードの高さ', 'wp-neco' ) }
								help={ __(
									'裏返すカードは表と裏が同じ高さになります。',
									'wp-neco'
								) }
								value={ a.minHeight }
								onChange={ ( minHeight: string ) =>
									setAttributes( { minHeight } )
								}
							/>
						</>
					) }
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'ボタンの文字', 'wp-neco' ) }
						value={ a.toggleLabel }
						onChange={ ( toggleLabel: string ) =>
							setAttributes( { toggleLabel } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<div { ...useBlockProps.save( props( a ) ) }>
			<div
				{ ...useInnerBlocksProps.save( {
					className: 'neco-flip-card__inner',
				} ) }
			/>
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
