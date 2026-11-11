/**
 * WP-NECO 見出しデザイン (neco/heading). Dynamic block: render.php builds the h2–h4.
 */
import { __ } from '@wordpress/i18n';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	RichText,
	useBlockProps,
	useSettings,
} from '@wordpress/block-editor';
import {
	BaseControl,
	Button,
	ColorPalette,
	Notice,
	PanelBody,
	SelectControl,
	TextControl,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { useEffect, useRef } from '@wordpress/element';
import metadata from './block.json';
import {
	ANIMATIONS,
	COUNTED,
	DEFAULT_LABEL,
	DESIGNS,
	GROUPS,
	THEMES,
	headingProps,
} from './designs';
import './style.css';
import './editor.css';

type Palette = Array< { name: string; slug: string; color: string } >;

const REVEAL_PREFIXES = [ 'reveal.', 'text.', 'heading.' ];

interface FxItem {
	id: string;
	trigger?: string;
	effect: string;
	params?: Record< string, unknown >;
}

function revealItems( fx: any ): FxItem[] {
	return ( Array.isArray( fx?.anim ) ? fx.anim : [] ).filter(
		( item: FxItem ) =>
			typeof item?.effect === 'string' &&
			REVEAL_PREFIXES.some( ( p ) => item.effect.startsWith( p ) )
	);
}

/**
 * The heading animation set through Motion (effect heading.<key>), or ''.
 * @param fx
 */
function currentAnimation( fx: any ): string {
	const item = revealItems( fx ).find( ( i ) =>
		i.effect.startsWith( 'heading.' )
	);
	return item ? item.effect.slice( 8 ) : '';
}

/**
 * Writes the entrance into necoFx. A block has one entrance (Motion's reveal group), so a
 * heading animation replaces any other entrance effect.
 * @param fx
 * @param key
 */
function withAnimation( fx: any, key: string ) {
	const keep = ( Array.isArray( fx?.anim ) ? fx.anim : [] ).filter(
		( item: FxItem ) => ! revealItems( { anim: [ item ] } ).length
	);
	const previous = revealItems( fx )[ 0 ];
	const anim = key
		? [
				{
					id: 'rv',
					trigger: previous?.trigger ?? 'inview',
					effect: `heading.${ key }`,
					params: previous?.params ?? {},
				},
				...keep,
		  ]
		: keep;
	const next: Record< string, unknown > = { ...( fx || {} ), v: 1, anim };
	if ( ! anim.length ) {
		delete next.anim;
	}
	return Object.keys( next ).length > 1 ? next : undefined;
}

function playPreview( clientId: string, ms: number ) {
	const iframe = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	const el = ( iframe?.contentDocument ?? document ).getElementById(
		`block-${ clientId }`
	);
	if ( ! el ) {
		return;
	}
	el.classList.remove( 'is-neco-in', 'is-neco-done' );
	el.classList.add( 'is-neco-armed' );
	void el.offsetWidth;
	window.setTimeout( () => {
		el.classList.add( 'is-neco-in' );
		window.setTimeout(
			() => el.classList.remove( 'is-neco-armed', 'is-neco-in' ),
			ms + 300
		);
	}, 30 );
}

/**
 * Converts between stored colours (preset reference or hex) and the palette's hex values.
 * @param hex
 * @param palette
 */
function toStored( hex: string | undefined, palette: Palette ): string {
	if ( ! hex ) {
		return '';
	}
	const match = palette.find(
		( c ) => c.color.toLowerCase() === hex.toLowerCase()
	);
	return match ? `var:preset|color|${ match.slug }` : hex;
}

function toHex( stored: string, palette: Palette ): string | undefined {
	if ( ! stored ) {
		return undefined;
	}
	const match = /^var:preset\|color\|(.+)$/.exec( stored );
	if ( match ) {
		return palette.find( ( c ) => c.slug === match[ 1 ] )?.color;
	}
	return stored;
}

function DesignPicker( { value, onChange }: any ) {
	return (
		<div className="neco-heading-picker">
			{ ( Object.keys( GROUPS ) as Array< keyof typeof GROUPS > ).map(
				( group ) => (
					<div key={ group } className="neco-heading-picker__group">
						<p className="neco-heading-picker__title">
							{ GROUPS[ group ] }
						</p>
						<div className="neco-heading-picker__grid">
							{ DESIGNS.filter( ( d ) => d.group === group ).map(
								( design ) => {
									const props = headingProps( {
										design: design.slug,
										level: 2,
										number: COUNTED.includes( design.slug )
											? '1'
											: '',
									} );
									return (
										<Button
											key={ design.slug }
											className="neco-heading-picker__item"
											isPressed={ value === design.slug }
											aria-label={ design.label }
											onClick={ () =>
												onChange( design.slug )
											}
										>
											<span
												aria-hidden="true"
												className={ `wp-block-neco-heading ${ props.className }` }
												data-level-label="H2"
												data-num={ props[ 'data-num' ] }
												data-label={
													props[ 'data-label' ]
												}
											>
												<span className="neco-heading__text">
													{ design.label }
												</span>
											</span>
										</Button>
									);
								}
							) }
						</div>
					</div>
				)
			) }
		</div>
	);
}

function Edit( {
	attributes,
	setAttributes,
	clientId,
	onReplace,
	mergeBlocks,
}: any ) {
	const { content, level, design } = attributes;
	const TagName = `h${ level }` as 'h2';
	const props = headingProps( attributes );
	const blockProps = useBlockProps( {
		className: props.className,
		style: props.style,
		'data-level-label': props[ 'data-level-label' ],
		'data-num': props[ 'data-num' ],
		'data-label': props[ 'data-label' ],
	} );

	const [ themeColors, customColors, defaultColors ] = useSettings(
		'color.palette.theme',
		'color.palette.custom',
		'color.palette.default'
	);
	const palette: Palette = [
		...( ( themeColors as Palette ) || [] ),
		...( ( customColors as Palette ) || [] ),
		...( ( defaultColors as Palette ) || [] ),
	];

	const siteAccent =
		palette.find( ( c ) => c.slug === 'accent-1' )?.color ?? '#0f6b5c';
	const siteSub =
		palette.find( ( c ) => c.slug === 'accent-2' )?.color ?? '#c45a12';

	const motionActive = !! ( window as any ).necoMotion;
	const animation = currentAnimation( attributes.necoFx );
	const otherEntrance =
		! animation && revealItems( attributes.necoFx ).length > 0;
	const replay = useRef( false );
	useEffect( () => {
		if ( replay.current && animation ) {
			replay.current = false;
			const timer = window.setTimeout(
				() => playPreview( clientId, 800 ),
				120
			);
			return () => window.clearTimeout( timer );
		}
		return undefined;
	}, [ animation, clientId ] );

	const counted = COUNTED.includes( design );

	return (
		<>
			<BlockControls group="block">
				<ToolbarGroup>
					{ [ 2, 3, 4 ].map( ( n ) => (
						<ToolbarButton
							key={ n }
							isPressed={ level === n }
							label={ `H${ n }` }
							showTooltip
							onClick={ () => setAttributes( { level: n } ) }
						>
							{ `H${ n }` }
						</ToolbarButton>
					) ) }
				</ToolbarGroup>
			</BlockControls>
			<InspectorControls>
				<PanelBody title={ __( 'デザイン', 'wp-neco' ) }>
					<DesignPicker
						value={ design }
						onChange={ ( slug: string ) =>
							setAttributes( { design: slug } )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( 'カラー', 'wp-neco' ) }>
					<BaseControl
						__nextHasNoMarginBottom
						id={ `neco-heading-theme-${ clientId }` }
						label={ __( 'カラーテーマ', 'wp-neco' ) }
						help={ __(
							'「サイトの色」はテーマのアクセントカラー（スタイル > 色）に合わせます。',
							'wp-neco'
						) }
					>
						<div
							className="neco-heading-themes"
							id={ `neco-heading-theme-${ clientId }` }
						>
							{ THEMES.map( ( theme ) => {
								const active =
									attributes.accentColor === theme.accent &&
									attributes.subColor === theme.sub;
								return (
									<Button
										key={ theme.slug }
										className="neco-heading-themes__item"
										isPressed={ active }
										onClick={ () =>
											setAttributes( {
												accentColor: theme.accent,
												subColor: theme.sub,
											} )
										}
									>
										<span
											aria-hidden="true"
											className="neco-heading-themes__swatch"
											style={ {
												background: `linear-gradient(135deg, ${
													theme.accent || siteAccent
												} 50%, ${
													theme.sub || siteSub
												} 50%)`,
											} }
										/>
										{ theme.label }
									</Button>
								);
							} ) }
						</div>
					</BaseControl>
					<BaseControl
						__nextHasNoMarginBottom
						id={ `neco-heading-accent-${ clientId }` }
						label={ __( 'キーカラー', 'wp-neco' ) }
					>
						<ColorPalette
							colors={ palette }
							value={ toHex( attributes.accentColor, palette ) }
							onChange={ ( hex?: string ) =>
								setAttributes( {
									accentColor: toStored( hex, palette ),
								} )
							}
						/>
					</BaseControl>
					<BaseControl
						__nextHasNoMarginBottom
						id={ `neco-heading-sub-${ clientId }` }
						label={ __( 'サブカラー', 'wp-neco' ) }
					>
						<ColorPalette
							colors={ palette }
							value={ toHex( attributes.subColor, palette ) }
							onChange={ ( hex?: string ) =>
								setAttributes( {
									subColor: toStored( hex, palette ),
								} )
							}
						/>
					</BaseControl>
				</PanelBody>
				{ counted && (
					<PanelBody title={ __( 'ナンバー', 'wp-neco' ) }>
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( '番号', 'wp-neco' ) }
							help={ __(
								'空欄なら自動で連番になります（H2ごとにH3、H3ごとにH4の番号が1に戻ります）。',
								'wp-neco'
							) }
							value={ attributes.number }
							maxLength={ 8 }
							onChange={ ( number: string ) =>
								setAttributes( { number } )
							}
						/>
						{ design in DEFAULT_LABEL && (
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( 'ラベル', 'wp-neco' ) }
								placeholder={ DEFAULT_LABEL[ design ] }
								value={ attributes.numberLabel }
								maxLength={ 16 }
								onChange={ ( numberLabel: string ) =>
									setAttributes( { numberLabel } )
								}
							/>
						) }
					</PanelBody>
				) }
				<PanelBody
					title={ __( '登場アニメーション', 'wp-neco' ) }
					initialOpen={ false }
				>
					{ motionActive ? (
						<>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '文字と装飾の動き', 'wp-neco' ) }
								value={ animation }
								options={ ANIMATIONS }
								help={
									otherEntrance
										? __(
												'「エフェクト」パネルで別の登場エフェクトが設定されています。ここで選ぶと置き換わります。',
												'wp-neco'
										  )
										: __(
												'画面に入ったときに一度だけ再生します。動きを減らす設定の閲覧者には表示しません。',
												'wp-neco'
										  )
								}
								onChange={ ( key: string ) => {
									replay.current = true;
									setAttributes( {
										necoFx: withAnimation(
											attributes.necoFx,
											key
										),
									} );
								} }
							/>
							{ animation && (
								<Button
									variant="secondary"
									className="neco-heading-preview"
									onClick={ () =>
										playPreview( clientId, 800 )
									}
								>
									{ __( 'プレビュー', 'wp-neco' ) }
								</Button>
							) }
						</>
					) : (
						<Notice status="info" isDismissible={ false }>
							{ __(
								'登場アニメーションを使うには、WP-NECO の設定で「モーション」モジュールを有効にしてください。',
								'wp-neco'
							) }
						</Notice>
					) }
				</PanelBody>
			</InspectorControls>
			<TagName { ...blockProps }>
				<RichText
					identifier="content"
					tagName="span"
					className="neco-heading__text"
					value={ content }
					onChange={ ( value: string ) =>
						setAttributes( { content: value } )
					}
					onReplace={ onReplace }
					onMerge={ mergeBlocks }
					onRemove={ () => onReplace?.( [] ) }
					placeholder={ __( '見出しを入力', 'wp-neco' ) }
				/>
			</TagName>
		</>
	);
}

/**
 * Attributes both heading blocks understand (typography, spacing, anchor, classes).
 * @param attributes
 */
function shared( attributes: any ) {
	const out: Record< string, unknown > = {};
	for ( const key of [
		'anchor',
		'className',
		'fontSize',
		'fontFamily',
		'style',
	] ) {
		if ( attributes[ key ] !== undefined ) {
			out[ key ] = attributes[ key ];
		}
	}
	return out;
}

registerBlockType(
	metadata as any,
	{
		edit: Edit,
		save: () => null,
		__experimentalLabel( attributes: any, { context }: any ) {
			if ( context === 'list-view' || context === 'accessibility' ) {
				const text = String( attributes.content ?? '' )
					.replace( /<[^>]+>/g, '' )
					.trim();
				return text || undefined;
			}
			return undefined;
		},
		transforms: {
			from: [
				{
					type: 'block',
					blocks: [ 'core/heading' ],
					transform: ( attributes: any ) =>
						createBlock( 'neco/heading', {
							...shared( attributes ),
							content: String( attributes.content ?? '' ),
							level: Math.min(
								4,
								Math.max( 2, attributes.level || 2 )
							),
						} ),
				},
				{
					type: 'block',
					blocks: [ 'core/paragraph' ],
					transform: ( attributes: any ) =>
						createBlock( 'neco/heading', {
							...shared( attributes ),
							content: String( attributes.content ?? '' ),
						} ),
				},
			],
			to: [
				{
					type: 'block',
					blocks: [ 'core/heading' ],
					transform: ( attributes: any ) =>
						createBlock( 'core/heading', {
							...shared( attributes ),
							content: attributes.content,
							level: attributes.level,
						} ),
				},
				{
					type: 'block',
					blocks: [ 'core/paragraph' ],
					transform: ( attributes: any ) =>
						createBlock( 'core/paragraph', {
							...shared( attributes ),
							content: attributes.content,
						} ),
				},
			],
		},
	} as any
);
