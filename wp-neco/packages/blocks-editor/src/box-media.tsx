/**
 * "枠の中の画像をそろえる" on standard blocks: グループ / 横並び / 縦積み / グリッド (core/group)
 * and カラム (core/columns). The first image of every inner box gets the same frame, so cards
 * with portrait and landscape images line up.
 *
 * - Saved as `necoBoxMedia: { on, ratio, fit, bg }`; the saved HTML is not changed (the
 *   server adds the class and variables when rendering: Blocks\Module::render_box_media).
 * - Same rules as the WP-NECO container's setting (packages/blocks/container/shared.ts).
 */
import { __ } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment } from '@wordpress/element';
import { InspectorControls, useSettings } from '@wordpress/block-editor';
import {
	ColorPalette,
	PanelBody,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';

export const BOX_MEDIA_TARGETS = [ 'core/group', 'core/columns' ];

export interface BoxMedia {
	on?: boolean;
	ratio?: string;
	fit?: string;
	bg?: string;
}

const RATIOS = [ 'auto', '16/9', '4/3', '1/1', '3/4' ];

/**
 * Class and CSS variables for a setting (null when off).
 *
 * @param setting necoBoxMedia attribute.
 */
export function boxMediaStyle(
	setting: BoxMedia | undefined
): { className: string; style: Record< string, string > } | null {
	if ( ! setting?.on ) {
		return null;
	}
	const ratio = RATIOS.includes( setting.ratio ?? '4/3' )
		? setting.ratio ?? '4/3'
		: '4/3';
	const fit = setting.fit === 'cover' ? 'cover' : 'contain';
	let frame = ratio.replace( '/', ' / ' );
	if ( ratio === 'auto' ) {
		frame = fit === 'cover' ? 'auto' : '4 / 3';
	}
	const style: Record< string, string > = {
		'--neco-box-ratio': frame,
		'--neco-box-fit': fit,
	};
	if ( setting.bg ) {
		style[ '--neco-box-bg' ] = setting.bg;
	}
	return { className: 'has-box-media', style };
}

function BoxMediaPanel( props: any ) {
	const [ palette ] = useSettings( 'color.palette' );
	const setting: BoxMedia = props.attributes.necoBoxMedia ?? {};
	const fit = setting.fit ?? 'contain';
	const update = ( patch: Partial< BoxMedia > ) => {
		const next = { ...setting, ...patch };
		props.setAttributes( {
			necoBoxMedia: next.on ? next : undefined,
		} );
	};
	return (
		<InspectorControls>
			<PanelBody
				title={ __( '枠の中の画像をそろえる', 'wp-neco' ) }
				initialOpen={ !! setting.on }
				className="neco-box-media-panel"
			>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '画像の大きさをそろえる', 'wp-neco' ) }
					help={ __(
						'中に並べた各ボックス（カード）の先頭の画像を、同じ大きさの枠にそろえます。縦長と横長の画像が混ざっていても、見出しや本文の位置がそろいます。',
						'wp-neco'
					) }
					checked={ !! setting.on }
					onChange={ ( on: boolean ) => update( { on } ) }
				/>
				{ setting.on && (
					<>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '画像の縦横比', 'wp-neco' ) }
							value={ ( setting.ratio ?? '4/3' ) as any }
							options={ [
								{
									value: 'auto',
									label: __( '元の比率', 'wp-neco' ),
								},
								{ value: '16/9', label: '16:9' },
								{ value: '4/3', label: '4:3' },
								{ value: '1/1', label: '1:1' },
								{ value: '3/4', label: '3:4' },
							] }
							onChange={ ( ratio: string ) =>
								update( { ratio } )
							}
						/>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '画像の収め方', 'wp-neco' ) }
							help={
								fit === 'contain'
									? __(
											'画像全体を枠に収め、足りないところ（縦長なら左右、横長なら上下）を余白で埋めます。「元の比率」のときは 4:3 の枠です。',
											'wp-neco'
									  )
									: __(
											'枠いっぱいに広げ、はみ出したところを切り取ります。',
											'wp-neco'
									  )
							}
							value={ fit as any }
							options={ [
								{
									value: 'cover',
									label: __(
										'枠いっぱい（はみ出しは切り取る）',
										'wp-neco'
									),
								},
								{
									value: 'contain',
									label: __(
										'画像全体を見せる（余白を入れる）',
										'wp-neco'
									),
								},
							] }
							onChange={ ( value: string ) =>
								update( { fit: value } )
							}
						/>
						{ fit === 'contain' && (
							<div className="neco-box-media-panel__bg">
								<span className="components-base-control__label">
									{ __( '余白の色', 'wp-neco' ) }
								</span>
								<ColorPalette
									colors={ ( palette as any[] ) ?? [] }
									value={ setting.bg || undefined }
									onChange={ ( bg?: string ) =>
										update( { bg: bg ?? '' } )
									}
									clearable
								/>
							</div>
						) }
					</>
				) }
			</PanelBody>
		</InspectorControls>
	);
}

const withControls = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		if ( ! BOX_MEDIA_TARGETS.includes( props.name ) ) {
			return <BlockEdit { ...props } />;
		}
		return (
			<Fragment>
				<BlockEdit { ...props } />
				{ props.isSelected && <BoxMediaPanel { ...props } /> }
			</Fragment>
		);
	},
	'withNecoBoxMedia'
);

const withCanvasClass = createHigherOrderComponent(
	( BlockListBlock: any ) => ( props: any ) => {
		const frame = BOX_MEDIA_TARGETS.includes( props.name )
			? boxMediaStyle( props.attributes?.necoBoxMedia )
			: null;
		if ( ! frame ) {
			return <BlockListBlock { ...props } />;
		}
		const className = [ props.className, frame.className ]
			.filter( Boolean )
			.join( ' ' );
		const wrapperProps = {
			...props.wrapperProps,
			style: { ...props.wrapperProps?.style, ...frame.style },
		};
		return (
			<BlockListBlock
				{ ...props }
				className={ className }
				wrapperProps={ wrapperProps }
			/>
		);
	},
	'withNecoBoxMediaClass'
);

export function registerBoxMedia(): void {
	addFilter(
		'blocks.registerBlockType',
		'neco/box-media-attribute',
		( settings: any, name: string ) => {
			if (
				! BOX_MEDIA_TARGETS.includes( name ) ||
				settings.attributes?.necoBoxMedia
			) {
				return settings;
			}
			return {
				...settings,
				attributes: {
					...settings.attributes,
					necoBoxMedia: { type: 'object' },
				},
			};
		}
	);
	addFilter( 'editor.BlockEdit', 'neco/box-media-controls', withControls );
	addFilter(
		'editor.BlockListBlock',
		'neco/box-media-class',
		withCanvasClass
	);
}
