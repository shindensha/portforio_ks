import { useId } from '@wordpress/element';
/**
 * Scene backgrounds (design §8.5 "backgrounds → シーン背景"): several colors, gradients,
 * images or videos that switch at scroll positions, with a transition (28 kinds), an overlay
 * color, motion of the background itself (zoom / Ken Burns / parallax) and phone media.
 */
import { __, sprintf } from '@wordpress/i18n';
import { MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import {
	BaseControl,
	Button,
	ColorPicker,
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { BG_TRANSITIONS } from './transitions';

export interface SceneBackground {
	start: number;
	kind: 'color' | 'gradient' | 'image' | 'video';
	color?: string;
	gradient?: string;
	url?: string;
	id?: number;
	mobileUrl?: string;
	mobileId?: number;
	focal?: string;
	overlay?: string;
	motion?: 'none' | 'zoom' | 'kenburns' | 'parallax';
	/** Transition when this background comes in ("" = the scene's). */
	transition?: string;
	duration?: number;
}

const KINDS = [
	{ value: 'color', label: '単色' },
	{ value: 'gradient', label: 'グラデーション' },
	{ value: 'image', label: '画像' },
	{ value: 'video', label: '動画（mp4）' },
];

function absolute( url: string ): string {
	try {
		return new URL( url, window.location.href ).href;
	} catch {
		return url;
	}
}

const MOTIONS = [
	{ value: 'none', label: 'なし' },
	{ value: 'zoom', label: 'スクロールでズーム' },
	{ value: 'kenburns', label: 'ケンバーンズ（ゆっくり拡大・移動）' },
	{ value: 'parallax', label: 'パララックス（ゆっくり動く）' },
];

/**
 * Markup of the backgrounds (same as render.php), for the editor canvas.
 *
 * @param props             Props.
 * @param props.backgrounds Backgrounds.
 */
export function BackgroundLayers( {
	backgrounds,
}: {
	backgrounds: SceneBackground[];
} ) {
	if ( ! backgrounds.length ) {
		return null;
	}
	return (
		<div className="neco-scene__bgs" aria-hidden="true">
			{ backgrounds.map( ( bg, i ) => (
				<div
					key={ i }
					className={ `neco-scene__bg is-motion-${
						bg.motion || 'none'
					}${ i === 0 ? ' is-active' : '' }` }
					data-start={ bg.start }
					style={
						{
							background: {
								gradient: bg.gradient,
								color: bg.color,
								image: undefined,
								video: undefined,
							}[ bg.kind ],
						} as any
					}
				>
					{ bg.kind === 'image' && bg.url && (
						// A CSS background with an absolute URL (as the hero does): the editor
						// canvas is another document, where an <img> could show as broken.
						<span
							className="neco-scene__bg-media"
							style={ {
								backgroundImage: `url("${ absolute(
									bg.url
								) }")`,
								backgroundSize: 'cover',
								backgroundPosition: bg.focal || '50% 50%',
							} }
						/>
					) }
					{ bg.kind === 'video' && bg.url && (
						<video
							className="neco-scene__bg-media"
							src={ bg.url }
							muted
							loop
							playsInline
						/>
					) }
					{ bg.overlay && (
						<span
							className="neco-scene__bg-overlay"
							style={ { background: bg.overlay } }
						/>
					) }
				</div>
			) ) }
		</div>
	);
}

function MediaField( {
	label,
	type,
	url,
	onSelect,
	onClear,
}: {
	label: string;
	type: 'image' | 'video';
	url?: string;
	onSelect: ( media: { id: number; url: string } ) => void;
	onClear: () => void;
} ) {
	const id = useId();
	return (
		<BaseControl __nextHasNoMarginBottom label={ label } id={ id }>
			<MediaUploadCheck>
				<MediaUpload
					allowedTypes={ [ type ] }
					onSelect={ ( media: any ) =>
						onSelect( { id: media.id, url: media.url } )
					}
					render={ ( { open }: { open: () => void } ) => (
						<div className="neco-scene__media-field">
							{ url && type === 'image' && (
								<img src={ url } alt="" />
							) }
							<Button
								id={ id }
								variant="secondary"
								size="compact"
								onClick={ open }
							>
								{ url
									? __( '変更', 'wp-neco' )
									: __( '選ぶ', 'wp-neco' ) }
							</Button>
							{ url && (
								<Button
									variant="tertiary"
									size="compact"
									isDestructive
									onClick={ onClear }
								>
									{ __( '外す', 'wp-neco' ) }
								</Button>
							) }
						</div>
					) }
				/>
			</MediaUploadCheck>
		</BaseControl>
	);
}

export function BackgroundsPanel( {
	attributes: a,
	setAttributes,
}: {
	attributes: any;
	setAttributes: ( v: any ) => void;
} ) {
	const list: SceneBackground[] = Array.isArray( a.backgrounds )
		? a.backgrounds
		: [];
	const write = ( next: SceneBackground[] ) =>
		setAttributes( {
			backgrounds: [ ...next ].sort( ( x, y ) => x.start - y.start ),
		} );
	const update = ( index: number, patch: Partial< SceneBackground > ) =>
		write(
			list.map( ( bg, i ) => ( i === index ? { ...bg, ...patch } : bg ) )
		);
	const add = () => {
		const last = list.length ? list[ list.length - 1 ].start : -1;
		write( [
			...list,
			{
				start: list.length ? Math.min( 100, last + 25 ) : 0,
				kind: 'color',
				color: list.length ? '#1e1e1e' : '#f4efe6',
				motion: 'none',
			},
		] );
	};

	return (
		<PanelBody
			title={ __( '背景（スクロールで切替）', 'wp-neco' ) }
			initialOpen={ false }
		>
			<p className="components-base-control__help">
				{ __(
					'背景を複数追加すると、スクロールの指定位置で切り替わります。位置はタイムラインのマーカーでも動かせます。最初の背景は、演出がない環境でも表示されます。',
					'wp-neco'
				) }
			</p>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '切り替えの演出', 'wp-neco' ) }
				value={ a.bgTransition }
				options={ BG_TRANSITIONS.map( ( [ value, label ] ) => ( {
					value,
					label,
				} ) ) }
				onChange={ ( bgTransition: string ) =>
					setAttributes( { bgTransition } )
				}
			/>
			<RangeControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '切り替えの時間（ミリ秒）', 'wp-neco' ) }
				min={ 0 }
				max={ 3000 }
				step={ 100 }
				value={ a.bgDuration }
				onChange={ ( bgDuration?: number ) =>
					setAttributes( { bgDuration: bgDuration ?? 800 } )
				}
			/>
			{ list.map( ( bg, index ) => (
				<div className="neco-scene__bg-item" key={ index }>
					<strong>
						{ sprintf(
							/* translators: %d: background number */
							__( '背景 %d', 'wp-neco' ),
							index + 1
						) }
					</strong>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '切り替える位置（%）', 'wp-neco' ) }
						min={ 0 }
						max={ 100 }
						value={ bg.start }
						onChange={ ( start?: number ) =>
							update( index, { start: start ?? 0 } )
						}
					/>
					{ index > 0 && (
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __(
								'この背景に切り替わるときの演出',
								'wp-neco'
							) }
							value={ bg.transition || '' }
							options={ [
								{
									value: '',
									label: __(
										'シーンの設定に従う',
										'wp-neco'
									),
								},
								...BG_TRANSITIONS.map(
									( [ value, label ] ) => ( {
										value,
										label,
									} )
								),
							] }
							onChange={ ( transition: string ) =>
								update( index, { transition } )
							}
						/>
					) }
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '種類', 'wp-neco' ) }
						value={ bg.kind }
						options={ KINDS }
						onChange={ ( kind: string ) =>
							update( index, {
								kind: kind as SceneBackground[ 'kind' ],
							} )
						}
					/>
					{ bg.kind === 'color' && (
						<ColorPicker
							color={ bg.color || '#ffffff' }
							onChange={ ( color: string ) =>
								update( index, { color } )
							}
							enableAlpha
						/>
					) }
					{ bg.kind === 'gradient' && (
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'グラデーション（CSS）', 'wp-neco' ) }
							placeholder="linear-gradient(180deg, #0f6b5c, #1e1e1e)"
							value={ bg.gradient || '' }
							onChange={ ( gradient: string ) =>
								update( index, { gradient } )
							}
						/>
					) }
					{ ( bg.kind === 'image' || bg.kind === 'video' ) && (
						<>
							<MediaField
								label={ __( 'PC・共通', 'wp-neco' ) }
								type={ bg.kind }
								url={ bg.url }
								onSelect={ ( m ) =>
									update( index, { id: m.id, url: m.url } )
								}
								onClear={ () =>
									update( index, { id: 0, url: '' } )
								}
							/>
							<MediaField
								label={ __( 'スマホ用（任意）', 'wp-neco' ) }
								type={ bg.kind }
								url={ bg.mobileUrl }
								onSelect={ ( m ) =>
									update( index, {
										mobileId: m.id,
										mobileUrl: m.url,
									} )
								}
								onClear={ () =>
									update( index, {
										mobileId: 0,
										mobileUrl: '',
									} )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '背景の動き', 'wp-neco' ) }
								value={ bg.motion || 'none' }
								options={ MOTIONS }
								onChange={ ( motion: string ) =>
									update( index, {
										motion: motion as SceneBackground[ 'motion' ],
									} )
								}
							/>
							{ bg.kind === 'image' && (
								<TextControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __(
										'焦点（例：50% 30%）',
										'wp-neco'
									) }
									value={ bg.focal || '' }
									onChange={ ( focal: string ) =>
										update( index, { focal } )
									}
								/>
							) }
						</>
					) }
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '色のオーバーレイ（任意）', 'wp-neco' ) }
						placeholder="rgba(0,0,0,0.35)"
						value={ bg.overlay || '' }
						onChange={ ( overlay: string ) =>
							update( index, { overlay } )
						}
					/>
					<Button
						variant="tertiary"
						size="compact"
						isDestructive
						onClick={ () =>
							write( list.filter( ( _, i ) => i !== index ) )
						}
					>
						{ __( 'この背景を削除', 'wp-neco' ) }
					</Button>
				</div>
			) ) }
			<Button variant="secondary" onClick={ add }>
				{ __( '背景を追加', 'wp-neco' ) }
			</Button>
		</PanelBody>
	);
}
