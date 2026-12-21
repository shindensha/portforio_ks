/**
 * WP-NECO 追従ボックス (neco/floating-cta) — a box fixed to a corner or the bottom of the screen
 * ("お申し込みはこちら"), shown after scrolling a little, hidden near the footer, closable (stays
 * closed while the visitor browses the site in that tab). On phones it becomes a bar along the
 * bottom. In the editor it is shown in place, where it sits in the content.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	Button,
	ButtonGroup,
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useEffect } from '@wordpress/element';
import metadata from './block.json';
import './style.css';

export const POSITIONS = [
	{ value: 'bottom-right', label: __( '右下', 'wp-neco' ) },
	{ value: 'bottom-left', label: __( '左下', 'wp-neco' ) },
	{ value: 'bottom-center', label: __( '中央下', 'wp-neco' ) },
	{ value: 'bottom-bar', label: __( '下に帯', 'wp-neco' ) },
];

const clamp = (
	value: unknown,
	min: number,
	max: number,
	fallback: number
) => {
	const n = Number( value );
	return Number.isFinite( n )
		? Math.min( max, Math.max( min, Math.round( n ) ) )
		: fallback;
};

/**
 * Classes, variables and data attributes of the box (editor and saved markup).
 * @param a
 */
export function props( a: any ) {
	const corner = a.position !== 'bottom-bar';
	return {
		className: [
			`is-pos-${ a.position || 'bottom-right' }`,
			`is-sp-${ a.mobile || 'bar' }`,
			`is-appear-${ a.appear || 'slide' }`,
		].join( ' ' ),
		style: {
			'--neco-fcta-offset': `${ clamp( a.offset, 0, 80, 20 ) }px`,
			...( corner
				? {
						'--neco-fcta-width': `${ clamp(
							a.width,
							200,
							640,
							320
						) }px`,
				  }
				: {} ),
		} as Record< string, string >,
		'aria-label': a.label || undefined,
		'data-neco-show-after': String( clamp( a.showAfter, 0, 5000, 300 ) ),
		'data-neco-hide-footer': a.hideNearFooter ? '1' : undefined,
		'data-neco-remember':
			a.closable && a.remember && a.boxId ? a.boxId : undefined,
	};
}

const TEMPLATE: any[] = [
	[
		'core/paragraph',
		{
			content: __( '<strong>無料体験 受付中</strong>', 'wp-neco' ),
			placeholder: __( 'ひとこと（例：無料体験 受付中）', 'wp-neco' ),
		},
	],
	[
		'core/buttons',
		{},
		[ [ 'core/button', { text: __( 'お申し込みはこちら', 'wp-neco' ) } ] ],
	],
];

function Edit( { attributes: a, setAttributes }: any ) {
	useEffect( () => {
		if ( ! a.boxId ) {
			setAttributes( {
				boxId: 'f' + Math.random().toString( 36 ).slice( 2, 9 ),
			} );
		}
	}, [ a.boxId, setAttributes ] );
	const p = props( a );
	const blockProps = useBlockProps( {
		className: `${ p.className } is-editing`,
		style: p.style,
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-fcta__body' },
		{ template: TEMPLATE }
	);
	const where =
		POSITIONS.find( ( o ) => o.value === a.position )?.label ||
		POSITIONS[ 0 ].label;
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '追従ボックス', 'wp-neco' ) }>
					<p className="components-base-control__label">
						{ __( '表示する場所', 'wp-neco' ) }
					</p>
					<ButtonGroup className="neco-fcta-positions">
						{ POSITIONS.map( ( o ) => (
							<Button
								key={ o.value }
								size="compact"
								variant={
									a.position === o.value
										? 'primary'
										: 'secondary'
								}
								isPressed={ a.position === o.value }
								onClick={ () =>
									setAttributes( { position: o.value } )
								}
							>
								{ o.label }
							</Button>
						) ) }
					</ButtonGroup>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'スマホでは', 'wp-neco' ) }
						value={ a.mobile }
						options={ [
							{
								value: 'bar',
								label: __( '画面の下に帯で出す', 'wp-neco' ),
							},
							{
								value: 'same',
								label: __( 'パソコンと同じ', 'wp-neco' ),
							},
							{
								value: 'hide',
								label: __( '出さない', 'wp-neco' ),
							},
						] }
						onChange={ ( mobile: string ) =>
							setAttributes( { mobile } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __(
							'この量だけスクロールしたら出す（px）',
							'wp-neco'
						) }
						help={ __(
							'0 にすると最初から出ています。',
							'wp-neco'
						) }
						min={ 0 }
						max={ 2000 }
						step={ 50 }
						value={ a.showAfter }
						onChange={ ( showAfter?: number ) =>
							setAttributes( { showAfter: showAfter ?? 300 } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'フッターが見えたら隠す', 'wp-neco' ) }
						help={ __(
							'ページの最後でフッターの文字に重ならないようにします。',
							'wp-neco'
						) }
						checked={ a.hideNearFooter }
						onChange={ ( hideNearFooter: boolean ) =>
							setAttributes( { hideNearFooter } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '閉じるボタンを付ける', 'wp-neco' ) }
						checked={ a.closable }
						onChange={ ( closable: boolean ) =>
							setAttributes( { closable } )
						}
					/>
					{ a.closable && (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'閉じたら、サイトを見ている間は出さない',
								'wp-neco'
							) }
							help={ __(
								'ブラウザのタブを閉じると元に戻ります（Cookie は使いません）。',
								'wp-neco'
							) }
							checked={ a.remember }
							onChange={ ( remember: boolean ) =>
								setAttributes( { remember } )
							}
						/>
					) }
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '出るときの動き', 'wp-neco' ) }
						value={ a.appear }
						options={ [
							{
								value: 'slide',
								label: __( '下からすっと出る', 'wp-neco' ),
							},
							{
								value: 'fade',
								label: __( 'ふわっと出る', 'wp-neco' ),
							},
							{
								value: 'none',
								label: __( 'そのまま出る', 'wp-neco' ),
							},
						] }
						onChange={ ( appear: string ) =>
							setAttributes( { appear } )
						}
					/>
				</PanelBody>
				<PanelBody
					title={ __( '大きさ・名前', 'wp-neco' ) }
					initialOpen={ false }
				>
					{ a.position !== 'bottom-bar' && (
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '幅（px）', 'wp-neco' ) }
							min={ 200 }
							max={ 640 }
							step={ 10 }
							value={ a.width }
							onChange={ ( width?: number ) =>
								setAttributes( { width: width ?? 320 } )
							}
						/>
					) }
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '画面の端からの距離（px）', 'wp-neco' ) }
						min={ 0 }
						max={ 80 }
						value={ a.offset }
						onChange={ ( offset?: number ) =>
							setAttributes( { offset: offset ?? 20 } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '読み上げ用の名前', 'wp-neco' ) }
						help={ __(
							'画面読み上げで「〇〇」の領域として伝えます。',
							'wp-neco'
						) }
						value={ a.label }
						onChange={ ( label: string ) =>
							setAttributes( { label } )
						}
					/>
					{ a.closable && (
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '閉じるボタンの名前', 'wp-neco' ) }
							value={ a.closeLabel }
							onChange={ ( closeLabel: string ) =>
								setAttributes( { closeLabel } )
							}
						/>
					) }
				</PanelBody>
			</InspectorControls>
			<aside { ...blockProps }>
				<span className="neco-fcta__where" aria-hidden="true">
					{ sprintf(
						/* translators: %s: position such as 右下 */
						__(
							'追従ボックス：公開ページでは画面の%sに固定',
							'wp-neco'
						),
						where
					) }
				</span>
				<div { ...innerBlocksProps } />
				{ a.closable && (
					<span className="neco-fcta__close" aria-hidden="true">
						×
					</span>
				) }
			</aside>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<aside { ...useBlockProps.save( props( a ) ) }>
			<div
				{ ...useInnerBlocksProps.save( {
					className: 'neco-fcta__body',
				} ) }
			/>
			{ a.closable && (
				<button
					type="button"
					className="neco-fcta__close"
					aria-label={ a.closeLabel || '閉じる' }
				>
					×
				</button>
			) }
		</aside>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: Save,
} );
