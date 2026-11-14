/**
 * Side panels of シーンスタジオ: the selected layer (content, look, position, entrance /
 * exit, movement) and, with nothing selected, the scene (length, backgrounds).
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	ColorPalette,
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { BG_TRANSITIONS } from '../../blocks/scroll-scene/transitions';
import {
	boxOf,
	EFFECTS,
	LOOPS,
	SLIDE_TRANSITIONS,
	SLIDER_DEFAULTS,
	type Box,
	type Device,
	type Layer,
	type Motion,
	type Scene,
	type SceneBackground,
} from './model';

const config = ( window as any ).necoSceneStudio || {};
const palette: Array< { name: string; color: string; slug?: string } > = (
	Array.isArray( config.palette ) ? config.palette : []
).filter( ( c: any ) => c && c.color );
const COLORS = palette.length
	? palette
	: [
			{ name: '白', color: '#ffffff' },
			{ name: '黒', color: '#111111' },
			{ name: '灰', color: '#8a8f98' },
			{ name: '緑', color: '#0f6b5c' },
			{ name: '金', color: '#c8a24a' },
	  ];

/**
 * Pick a file from the media library (falls back to nothing when it is not available).
 *
 * @param type     "image" or "video".
 * @param onSelect Called with the chosen file.
 */
export function pickMedia(
	type: 'image' | 'video',
	onSelect: ( media: { id: number; url: string; alt: string } ) => void
): void {
	const wp = ( window as any ).wp;
	if ( ! wp?.media ) {
		return;
	}
	const frame = wp.media( {
		title: type === 'image' ? '画像を選ぶ' : '動画を選ぶ',
		library: { type },
		multiple: false,
	} );
	frame.on( 'select', () => {
		const file = frame.state().get( 'selection' ).first()?.toJSON();
		if ( file?.url ) {
			onSelect( { id: file.id, url: file.url, alt: file.alt || '' } );
		}
	} );
	frame.open();
}

function MediaChooser( {
	type,
	url,
	label,
	onChange,
}: {
	type: 'image' | 'video';
	url?: string;
	label: string;
	onChange: ( media: { id?: number; url: string; alt?: string } ) => void;
} ) {
	const hasLibrary = Boolean( ( window as any ).wp?.media );
	return (
		<div className="neco-studio-media">
			{ url && type === 'image' && <img src={ url } alt="" /> }
			{ hasLibrary && (
				<Button
					variant="secondary"
					onClick={ () => pickMedia( type, onChange ) }
				>
					{ url
						? __( '置き換え', 'wp-neco' )
						: sprintf(
								/* translators: %s: image or video */
								__( '%sを選ぶ', 'wp-neco' ),
								label
						  ) }
				</Button>
			) }
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ sprintf(
					/* translators: %s: image or video */
					__( '%sのURL', 'wp-neco' ),
					label
				) }
				value={ url || '' }
				onChange={ ( next: string ) => onChange( { url: next } ) }
			/>
		</div>
	);
}

function Num( {
	label,
	value,
	min,
	max,
	step = 0.5,
	onChange,
}: {
	label: string;
	value: number;
	min: number;
	max: number;
	step?: number;
	onChange: ( v: number ) => void;
} ) {
	return (
		<TextControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			type="number"
			label={ label }
			value={ String( value ) }
			min={ min }
			max={ max }
			step={ step }
			onChange={ ( next: string ) => {
				const n = Number( next );
				if ( next !== '' && Number.isFinite( n ) ) {
					onChange( Math.min( max, Math.max( min, n ) ) );
				}
			} }
		/>
	);
}

function MotionFields( {
	title,
	motion,
	p,
	exit,
	onChange,
}: {
	title: string;
	motion: Motion | null;
	p: number;
	exit?: boolean;
	onChange: ( m: Motion | null ) => void;
} ) {
	const on = Boolean( motion );
	return (
		<div className="neco-studio-motion">
			<ToggleControl
				__nextHasNoMarginBottom
				label={ title }
				checked={ on }
				onChange={ ( value: boolean ) =>
					onChange(
						value
							? {
									effect: exit ? 'fade' : 'fade-up',
									at: Math.round( p ),
									dur: exit ? 10 : 15,
							  }
							: null
					)
				}
			/>
			{ motion && (
				<>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '動き方', 'wp-neco' ) }
						value={ motion.effect }
						options={ EFFECTS.map( ( [ value, label ] ) => ( {
							value,
							label: exit
								? label
										.replace( 'から', 'へ' )
										.replace(
											'拡大しながら',
											'拡大して消える'
										)
										.replace(
											'縮小しながら',
											'縮小して消える'
										)
								: label,
						} ) ) }
						onChange={ ( effect: string ) =>
							onChange( { ...motion, effect } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '始まる位置（%）', 'wp-neco' ) }
						min={ 0 }
						max={ 100 }
						value={ motion.at }
						onChange={ ( at?: number ) =>
							onChange( { ...motion, at: at ?? 0 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'かける長さ（%）', 'wp-neco' ) }
						min={ 0 }
						max={ 60 }
						value={ motion.dur }
						onChange={ ( dur?: number ) =>
							onChange( { ...motion, dur: dur ?? 0 } )
						}
					/>
					<Button
						variant="link"
						onClick={ () =>
							onChange( { ...motion, at: Math.round( p ) } )
						}
					>
						{ sprintf(
							/* translators: %d: current position */
							__( '今の位置（%d%%）から始める', 'wp-neco' ),
							Math.round( p )
						) }
					</Button>
				</>
			) }
		</div>
	);
}

export function LayerPanel( {
	layer,
	device,
	p,
	onChange,
	onRemove,
	onDuplicate,
}: {
	layer: Layer;
	device: Device;
	p: number;
	onChange: ( patch: Partial< Layer > ) => void;
	onRemove: () => void;
	onDuplicate: () => void;
} ) {
	const box = boxOf( layer, device );
	const setBox = ( patch: Partial< Box > ) => {
		if ( device === 'pc' ) {
			onChange( { pc: { ...layer.pc, ...patch } } );
		} else {
			onChange( { sp: { ...( layer.sp || {} ), ...patch } } );
		}
	};
	const isText = [ 'heading', 'text', 'button' ].includes( layer.type );
	const isMedia = layer.type === 'image' || layer.type === 'video';
	return (
		<div className="neco-studio-panel" data-panel="layer">
			<PanelBody title={ __( '内容', 'wp-neco' ) }>
				{ isText && (
					<TextareaControl
						__nextHasNoMarginBottom
						label={
							layer.type === 'button'
								? __( 'ボタンの文字', 'wp-neco' )
								: __( '文字', 'wp-neco' )
						}
						help={ __( '改行はそのまま反映されます。', 'wp-neco' ) }
						rows={ layer.type === 'text' ? 4 : 2 }
						value={ layer.text || '' }
						onChange={ ( text: string ) => onChange( { text } ) }
					/>
				) }
				{ layer.type === 'heading' && (
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '見出しのレベル', 'wp-neco' ) }
						value={ String( layer.level || 2 ) }
						options={ [ 1, 2, 3, 4 ].map( ( n ) => ( {
							value: String( n ),
							label: `H${ n }`,
						} ) ) }
						onChange={ ( v: string ) =>
							onChange( { level: Number( v ) } )
						}
					/>
				) }
				{ layer.type === 'button' && (
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'リンク先（URL）', 'wp-neco' ) }
						value={ layer.href || '' }
						onChange={ ( href: string ) => onChange( { href } ) }
					/>
				) }
				{ isMedia && (
					<>
						<MediaChooser
							type={ layer.type as 'image' | 'video' }
							label={
								layer.type === 'image'
									? __( '画像', 'wp-neco' )
									: __( '動画', 'wp-neco' )
							}
							url={ layer.url }
							onChange={ ( m ) =>
								onChange( {
									url: m.url,
									...( m.alt !== undefined && ! layer.alt
										? { alt: m.alt }
										: {} ),
								} )
							}
						/>
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '代替テキスト', 'wp-neco' ) }
							value={ layer.alt || '' }
							onChange={ ( alt: string ) => onChange( { alt } ) }
						/>
					</>
				) }
			</PanelBody>
			<PanelBody
				title={
					device === 'pc'
						? __( '位置と大きさ（PC）', 'wp-neco' )
						: __( '位置と大きさ（スマホ）', 'wp-neco' )
				}
			>
				<p className="neco-studio-help">
					{ __(
						'舞台の上でドラッグしても動かせます（右端のつまみで幅）。値は舞台の幅・高さに対する %です。',
						'wp-neco'
					) }
				</p>
				<div className="neco-studio-grid">
					<Num
						label={ __( '左右の位置（%）', 'wp-neco' ) }
						value={ box.x }
						min={ -50 }
						max={ 150 }
						onChange={ ( x ) => setBox( { x } ) }
					/>
					<Num
						label={ __( '上下の位置（%）', 'wp-neco' ) }
						value={ box.y }
						min={ -50 }
						max={ 150 }
						onChange={ ( y ) => setBox( { y } ) }
					/>
					<Num
						label={ __( '幅（%）', 'wp-neco' ) }
						value={ box.w }
						min={ 1 }
						max={ 200 }
						onChange={ ( w ) => setBox( { w } ) }
					/>
					{ ! isMedia && (
						<Num
							label={ __( '文字の大きさ（px）', 'wp-neco' ) }
							value={ box.size }
							min={ 6 }
							max={ 400 }
							step={ 1 }
							onChange={ ( size ) => setBox( { size } ) }
						/>
					) }
				</div>
				<div className="neco-studio-row">
					<Button
						variant="secondary"
						size="compact"
						onClick={ () => setBox( { x: 0 } ) }
					>
						{ __( '左端', 'wp-neco' ) }
					</Button>
					<Button
						variant="secondary"
						size="compact"
						onClick={ () =>
							setBox( {
								x:
									Math.round( ( ( 100 - box.w ) / 2 ) * 2 ) /
									2,
							} )
						}
					>
						{ __( '左右中央', 'wp-neco' ) }
					</Button>
					<Button
						variant="secondary"
						size="compact"
						onClick={ () =>
							setBox( { x: Math.max( 0, 100 - box.w ) } )
						}
					>
						{ __( '右端', 'wp-neco' ) }
					</Button>
				</div>
				<ToggleControl
					__nextHasNoMarginBottom
					label={
						device === 'pc'
							? __( 'PCでは表示しない', 'wp-neco' )
							: __( 'スマホでは表示しない', 'wp-neco' )
					}
					checked={ Boolean( box.hidden ) }
					onChange={ ( hidden: boolean ) =>
						setBox( { hidden: hidden || undefined } )
					}
				/>
				{ device === 'sp' && layer.sp && (
					<Button
						variant="link"
						onClick={ () => onChange( { sp: undefined } ) }
					>
						{ __( 'スマホの値をやめてPCに合わせる', 'wp-neco' ) }
					</Button>
				) }
			</PanelBody>
			<PanelBody
				title={ __( '見た目', 'wp-neco' ) }
				initialOpen={ false }
			>
				{ isText && (
					<>
						<span className="neco-studio-label">
							{ __( '文字の色', 'wp-neco' ) }
						</span>
						<ColorPalette
							colors={ COLORS }
							value={ layer.color }
							onChange={ ( color?: string ) =>
								onChange( { color } )
							}
						/>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '文字の太さ', 'wp-neco' ) }
							value={ String( layer.weight || 400 ) as any }
							options={ [
								{
									value: '300',
									label: __( '細い', 'wp-neco' ),
								},
								{
									value: '400',
									label: __( '標準', 'wp-neco' ),
								},
								{
									value: '500',
									label: __( 'やや太い', 'wp-neco' ),
								},
								{
									value: '700',
									label: __( '太い', 'wp-neco' ),
								},
								{
									value: '900',
									label: __( '極太', 'wp-neco' ),
								},
							] }
							onChange={ ( v: string ) =>
								onChange( { weight: Number( v ) } )
							}
						/>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '文字の揃え', 'wp-neco' ) }
							value={ layer.align || 'left' }
							options={ [
								{ value: 'left', label: __( '左', 'wp-neco' ) },
								{
									value: 'center',
									label: __( '中央', 'wp-neco' ),
								},
								{
									value: 'right',
									label: __( '右', 'wp-neco' ),
								},
							] }
							onChange={ ( align: any ) => onChange( { align } ) }
						/>
					</>
				) }
				{ layer.type === 'button' && (
					<>
						<span className="neco-studio-label">
							{ __( 'ボタンの色', 'wp-neco' ) }
						</span>
						<ColorPalette
							colors={ COLORS }
							value={ layer.bg }
							onChange={ ( bg?: string ) => onChange( { bg } ) }
						/>
					</>
				) }
				{ ( isMedia || layer.type === 'button' ) && (
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '角の丸み（px）', 'wp-neco' ) }
						min={ 0 }
						max={ layer.type === 'button' ? 999 : 200 }
						value={ layer.radius ?? 0 }
						onChange={ ( radius?: number ) =>
							onChange( { radius: radius ?? 0 } )
						}
					/>
				) }
				{ ( layer.type === 'heading' || layer.type === 'text' ) && (
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '縦書き', 'wp-neco' ) }
						checked={ Boolean( layer.vertical ) }
						onChange={ ( vertical: boolean ) =>
							onChange( { vertical: vertical || undefined } )
						}
					/>
				) }
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '影を付ける', 'wp-neco' ) }
					checked={ Boolean( layer.shadow ) }
					onChange={ ( shadow: boolean ) =>
						onChange( { shadow: shadow || undefined } )
					}
				/>
			</PanelBody>
			<PanelBody title={ __( '登場・退出', 'wp-neco' ) }>
				<MotionFields
					title={ __( '登場させる', 'wp-neco' ) }
					motion={ layer.in }
					p={ p }
					onChange={ ( m ) => onChange( { in: m } ) }
				/>
				<MotionFields
					title={ __( '途中で消す（退出）', 'wp-neco' ) }
					motion={ layer.out }
					p={ p }
					exit
					onChange={ ( m ) => onChange( { out: m } ) }
				/>
			</PanelBody>
			<PanelBody
				title={ __( '表示中の動き', 'wp-neco' ) }
				initialOpen={ false }
			>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'くり返しの動き', 'wp-neco' ) }
					value={ layer.loop || 'none' }
					options={ LOOPS.map( ( [ value, label ] ) => ( {
						value,
						label,
					} ) ) }
					onChange={ ( loop: any ) => onChange( { loop } ) }
				/>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __(
						'パララックス（スクロールでずれる量 px）',
						'wp-neco'
					) }
					help={ __(
						'プラスは上へ、マイナスは下へずれます。',
						'wp-neco'
					) }
					min={ -300 }
					max={ 300 }
					step={ 10 }
					value={ layer.parallax ?? 0 }
					onChange={ ( parallax?: number ) =>
						onChange( { parallax: parallax ?? 0 } )
					}
				/>
			</PanelBody>
			<div className="neco-studio-row neco-studio-actions">
				<Button variant="secondary" onClick={ onDuplicate }>
					{ __( '複製', 'wp-neco' ) }
				</Button>
				<Button variant="secondary" isDestructive onClick={ onRemove }>
					{ __( '削除', 'wp-neco' ) }
				</Button>
			</div>
		</div>
	);
}

const GRADIENTS = [
	'linear-gradient(160deg, #0f2027, #2c5364)',
	'linear-gradient(135deg, #f6d365, #fda085)',
	'linear-gradient(180deg, #1e1e1e, #434343)',
	'radial-gradient(circle at 30% 30%, #6a85b6, #bac8e0)',
];

function BackgroundFields( {
	bg,
	index,
	p,
	onChange,
	onRemove,
}: {
	bg: SceneBackground;
	index: number;
	p: number;
	onChange: ( patch: Partial< SceneBackground > ) => void;
	onRemove: () => void;
} ) {
	return (
		<div className="neco-studio-bg" data-bg={ index }>
			<strong>
				{ sprintf(
					/* translators: %d: background number */
					__( '背景 %d', 'wp-neco' ),
					index + 1
				) }
			</strong>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '種類', 'wp-neco' ) }
				value={ bg.kind }
				options={ [
					{ value: 'color', label: __( '単色', 'wp-neco' ) },
					{
						value: 'gradient',
						label: __( 'グラデーション', 'wp-neco' ),
					},
					{ value: 'image', label: __( '画像', 'wp-neco' ) },
					{ value: 'video', label: __( '動画（mp4）', 'wp-neco' ) },
				] }
				onChange={ ( kind: any ) => onChange( { kind } ) }
			/>
			{ bg.kind === 'color' && (
				<ColorPalette
					colors={ COLORS }
					value={ bg.color }
					onChange={ ( color?: string ) => onChange( { color } ) }
				/>
			) }
			{ bg.kind === 'gradient' && (
				<>
					<div className="neco-studio-row">
						{ GRADIENTS.map( ( g ) => (
							<button
								type="button"
								key={ g }
								className="neco-studio-swatch"
								style={ { background: g } }
								aria-label={ g }
								onClick={ () => onChange( { gradient: g } ) }
							/>
						) ) }
					</div>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'グラデーション（CSS）', 'wp-neco' ) }
						value={ bg.gradient || '' }
						onChange={ ( gradient: string ) =>
							onChange( { gradient } )
						}
					/>
				</>
			) }
			{ ( bg.kind === 'image' || bg.kind === 'video' ) && (
				<>
					<MediaChooser
						type={ bg.kind }
						label={
							bg.kind === 'image'
								? __( '画像', 'wp-neco' )
								: __( '動画', 'wp-neco' )
						}
						url={ bg.url }
						onChange={ ( m ) =>
							onChange( { url: m.url, id: m.id } )
						}
					/>
					<MediaChooser
						type={ bg.kind }
						label={ __( 'スマホ用', 'wp-neco' ) }
						url={ bg.mobileUrl }
						onChange={ ( m ) =>
							onChange( { mobileUrl: m.url, mobileId: m.id } )
						}
					/>
					{ bg.kind === 'image' && (
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '焦点（例：50% 30%）', 'wp-neco' ) }
							value={ bg.focal || '' }
							onChange={ ( focal: string ) =>
								onChange( { focal } )
							}
						/>
					) }
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '背景の動き', 'wp-neco' ) }
						value={ bg.motion || 'none' }
						options={ [
							{ value: 'none', label: __( 'なし', 'wp-neco' ) },
							{
								value: 'zoom',
								label: __( 'スクロールでズーム', 'wp-neco' ),
							},
							{
								value: 'kenburns',
								label: __( 'ケンバーンズ', 'wp-neco' ),
							},
							{
								value: 'parallax',
								label: __( 'パララックス', 'wp-neco' ),
							},
						] }
						onChange={ ( motion: any ) => onChange( { motion } ) }
					/>
				</>
			) }
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __(
					'色のオーバーレイ（任意。例：rgba(0,0,0,0.35)）',
					'wp-neco'
				) }
				value={ bg.overlay || '' }
				onChange={ ( overlay: string ) => onChange( { overlay } ) }
			/>
			{ index > 0 && (
				<>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '切り替える位置（%）', 'wp-neco' ) }
						min={ 0 }
						max={ 100 }
						value={ bg.start }
						onChange={ ( start?: number ) =>
							onChange( { start: start ?? 0 } )
						}
					/>
					<Button
						variant="link"
						onClick={ () => onChange( { start: Math.round( p ) } ) }
					>
						{ sprintf(
							/* translators: %d: current position */
							__( '今の位置（%d%%）で切り替える', 'wp-neco' ),
							Math.round( p )
						) }
					</Button>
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
								label: __( 'シーンの設定に従う', 'wp-neco' ),
							},
							...BG_TRANSITIONS.map( ( [ value, label ] ) => ( {
								value,
								label,
							} ) ),
						] }
						onChange={ ( transition: string ) =>
							onChange( { transition: transition || undefined } )
						}
					/>
				</>
			) }
			<Button variant="link" isDestructive onClick={ onRemove }>
				{ __( 'この背景を削除', 'wp-neco' ) }
			</Button>
		</div>
	);
}

export function ScenePanel( {
	scene,
	p,
	onChange,
}: {
	scene: Scene;
	p: number;
	onChange: ( patch: Partial< Scene > ) => void;
} ) {
	const setBg = ( index: number, patch: Partial< SceneBackground > ) =>
		onChange( {
			backgrounds: scene.backgrounds
				.map( ( bg, i ) => ( i === index ? { ...bg, ...patch } : bg ) )
				.sort( ( a, b ) => a.start - b.start ),
		} );
	return (
		<div className="neco-studio-panel" data-panel="scene">
			<PanelBody title={ __( 'シーン', 'wp-neco' ) }>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __(
						'スクロールの長さ（画面の高さの %）',
						'wp-neco'
					) }
					help={ __(
						'300 なら画面3枚分スクロールする間に 0→100% が進みます。',
						'wp-neco'
					) }
					min={ 100 }
					max={ 2000 }
					step={ 50 }
					value={ scene.length }
					onChange={ ( length?: number ) =>
						onChange( { length: length ?? 300 } )
					}
				/>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'スマホでの長さ（0 = PC と同じ）', 'wp-neco' ) }
					min={ 0 }
					max={ 2000 }
					step={ 50 }
					value={ scene.lengthMobile }
					onChange={ ( lengthMobile?: number ) =>
						onChange( { lengthMobile: lengthMobile ?? 0 } )
					}
				/>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '舞台の高さ', 'wp-neco' ) }
					value={ scene.stageHeight }
					options={ [
						'100svh',
						'90svh',
						'80svh',
						'70svh',
						'60svh',
					].map( ( v ) => ( {
						value: v,
						label: sprintf(
							/* translators: %s: percent of the screen height */
							__( '画面の高さの %s', 'wp-neco' ),
							v.replace( 'svh', '%' )
						),
					} ) ) }
					onChange={ ( stageHeight: string ) =>
						onChange( { stageHeight } )
					}
				/>
			</PanelBody>
			<PanelBody
				title={ __( '背景（スクロールで切り替え）', 'wp-neco' ) }
			>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '切り替えの演出', 'wp-neco' ) }
					value={ scene.bgTransition }
					options={ BG_TRANSITIONS.map( ( [ value, label ] ) => ( {
						value,
						label,
					} ) ) }
					onChange={ ( bgTransition: string ) =>
						onChange( { bgTransition } )
					}
				/>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '切り替えの時間（ミリ秒）', 'wp-neco' ) }
					min={ 0 }
					max={ 3000 }
					step={ 100 }
					value={ scene.bgDuration }
					onChange={ ( bgDuration?: number ) =>
						onChange( { bgDuration: bgDuration ?? 800 } )
					}
				/>
				{ scene.backgrounds.map( ( bg, index ) => (
					<BackgroundFields
						key={ index }
						bg={ bg }
						index={ index }
						p={ p }
						onChange={ ( patch ) => setBg( index, patch ) }
						onRemove={ () =>
							onChange( {
								backgrounds: scene.backgrounds.filter(
									( _, i ) => i !== index
								),
							} )
						}
					/>
				) ) }
				<Button
					variant="secondary"
					onClick={ () =>
						onChange( {
							backgrounds: [
								...scene.backgrounds,
								{
									start: scene.backgrounds.length
										? Math.max(
												Math.round( p ),
												Math.min(
													100,
													scene.backgrounds[
														scene.backgrounds
															.length - 1
													].start + 1
												)
										  )
										: 0,
									kind: 'image' as const,
									motion: 'none' as const,
								},
							].sort( ( a, b ) => a.start - b.start ),
						} )
					}
				>
					{ __( '背景を追加', 'wp-neco' ) }
				</Button>
			</PanelBody>
		</div>
	);
}

const HEIGHTS = [
	'100svh',
	'90svh',
	'80svh',
	'70svh',
	'60svh',
	'50svh',
	'480px',
	'360px',
];

/**
 * Settings of a slider (how slides change, size) and the current slide's background.
 *
 * @param root0          Props.
 * @param root0.scene    Slider.
 * @param root0.slide    Current slide.
 * @param root0.p        Position in the slide's display time.
 * @param root0.onChange Change the slider.
 */
export function SliderPanel( {
	scene,
	slide,
	p,
	onChange,
}: {
	scene: Scene;
	slide: number;
	p: number;
	onChange: ( patch: Partial< Scene > ) => void;
} ) {
	const settings = { ...SLIDER_DEFAULTS, ...( scene.slider || {} ) };
	const set = ( patch: Partial< typeof settings > ) =>
		onChange( { slider: { ...settings, ...patch } } );
	const slides = scene.slides || [];
	const current = slides[ slide ];
	const heightOptions = ( value: string, phone = false ) => [
		...( phone
			? [ { value: '', label: __( 'PC と同じ', 'wp-neco' ) } ]
			: [] ),
		...HEIGHTS.map( ( h ) => ( {
			value: h,
			label: h.endsWith( 'svh' )
				? sprintf(
						/* translators: %s: percent of the screen height */
						__( '画面の高さの %s', 'wp-neco' ),
						h.replace( 'svh', '%' )
				  )
				: h,
		} ) ),
		...( value && ! HEIGHTS.includes( value )
			? [ { value, label: value } ]
			: [] ),
	];
	return (
		<div className="neco-studio-panel" data-panel="slider">
			<PanelBody title={ __( 'スライダー', 'wp-neco' ) }>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '切り替え方', 'wp-neco' ) }
					value={ settings.transition }
					options={ SLIDE_TRANSITIONS.map( ( [ value, label ] ) => ( {
						value,
						label,
					} ) ) }
					onChange={ ( transition: string ) => set( { transition } ) }
				/>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '切り替えの時間（ミリ秒）', 'wp-neco' ) }
					min={ 0 }
					max={ 3000 }
					step={ 100 }
					value={ settings.speed }
					onChange={ ( speed?: number ) =>
						set( { speed: speed ?? 800 } )
					}
				/>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '1枚を表示する時間（秒）', 'wp-neco' ) }
					help={ __(
						'タイムラインの 0〜100% がこの時間です。文字の登場はこの中で決めます。',
						'wp-neco'
					) }
					min={ 2 }
					max={ 30 }
					step={ 0.5 }
					value={ settings.interval / 1000 }
					onChange={ ( sec?: number ) =>
						set( { interval: Math.round( ( sec ?? 6 ) * 1000 ) } )
					}
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '自動で切り替える', 'wp-neco' ) }
					help={ __(
						'停止ボタンを表示し、ポインターやフォーカスがある間、動きを減らす設定の閲覧者には止めます。',
						'wp-neco'
					) }
					checked={ settings.autoplay }
					onChange={ ( autoplay: boolean ) => set( { autoplay } ) }
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '最後から最初へ戻る', 'wp-neco' ) }
					checked={ settings.loop }
					onChange={ ( loop: boolean ) => set( { loop } ) }
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( '前後ボタン', 'wp-neco' ) }
					checked={ settings.arrows }
					onChange={ ( arrows: boolean ) => set( { arrows } ) }
				/>
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'ドット', 'wp-neco' ) }
					checked={ settings.dots }
					onChange={ ( dots: boolean ) => set( { dots } ) }
				/>
			</PanelBody>
			<PanelBody title={ __( '大きさ', 'wp-neco' ) }>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '高さ（PC）', 'wp-neco' ) }
					value={ settings.height }
					options={ heightOptions( settings.height ) }
					onChange={ ( height: string ) => set( { height } ) }
				/>
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '高さ（スマホ）', 'wp-neco' ) }
					value={ settings.heightMobile }
					options={ heightOptions( settings.heightMobile, true ) }
					onChange={ ( heightMobile: string ) =>
						set( { heightMobile } )
					}
				/>
				<p className="neco-studio-help">
					{ __(
						'幅は、ページに置いたブロックの「配置」（全幅・幅広・標準）で決まります。ブロック側で高さを上書きすることもできます。',
						'wp-neco'
					) }
				</p>
			</PanelBody>
			{ current && (
				<PanelBody
					title={ sprintf(
						/* translators: %d: slide number */
						__( 'スライド %d の背景', 'wp-neco' ),
						slide + 1
					) }
				>
					<BackgroundFields
						bg={
							current.bg || {
								start: 0,
								kind: 'color',
								color: '#222222',
							}
						}
						index={ 0 }
						p={ p }
						onChange={ ( patch ) =>
							onChange( {
								slides: slides.map( ( sl, i ) =>
									i === slide
										? {
												...sl,
												bg: {
													...( sl.bg || {
														start: 0,
														kind: 'color' as const,
													} ),
													...patch,
													start: 0,
												},
										  }
										: sl
								),
							} )
						}
						onRemove={ () =>
							onChange( {
								slides: slides.map( ( sl, i ) =>
									i === slide ? { ...sl, bg: undefined } : sl
								),
							} )
						}
					/>
				</PanelBody>
			) }
		</div>
	);
}
