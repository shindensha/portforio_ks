/**
 * Brand kit (design S4 / C3) and parts types (C5) of the design studio.
 *
 * - 配色：pick one main colour (or take it from the logo) → a whole palette is built in OKLCH,
 *   with the contrast of the key pairs checked against WCAG 2.2 AA (text 4.5:1) and fixed
 *   before it is offered.
 * - 書体：pairs of the installed typefaces with samples, and how strong the size steps of
 *   headings are ("メリハリ").
 * - 雰囲気：three sliders that move several settings at once (角の丸み・余白のゆとり・動きの量).
 * - スタイルの見本：use only the colours or only the typefaces of a theme style variation.
 * - Button types (塗り・線・文字だけ) for "ボタンと部品".
 *
 * Every action only changes the draft, like the single fields; the changes are listed and
 * can be reverted before publishing.
 */
import { __, sprintf } from '@wordpress/i18n';
import { Button, ColorPicker, RangeControl } from '@wordpress/components';
import { useMemo, useState } from '@wordpress/element';
import { contrast, mainColorOf, paletteFrom } from './color';
import type { StudioData } from './types';

interface Props {
	data: StudioData;
	valueOf: ( id: string ) => unknown;
	applyMany: ( changes: Record< string, unknown > ) => void;
}

const PAIRS: Array< [ string, string, string ] > = [
	[ 'sans', 'sans', 'すっきり（見出しも本文もゴシック）' ],
	[ 'serif', 'sans', '上品（見出し明朝・本文ゴシック）' ],
	[ 'serif', 'serif', '読み物（見出しも本文も明朝）' ],
	[ 'rounded', 'sans', 'やわらか（見出し丸ゴシック・本文ゴシック）' ],
	[ 'rounded', 'rounded', 'かわいい（すべて丸ゴシック）' ],
];

const SCALES: Array< [ string, string, string[] ] > = [
	[ 'calm', '控えめ', [ '2xl', 'xl', 'l', 'm' ] ],
	[ 'normal', '標準', [ '3xl', '2xl', 'xl', 'l' ] ],
	[ 'bold', '大胆', [ '4xl', '3xl', '2xl', 'xl' ] ],
];

const ROUND = [
	[ '0', '0', '0' ],
	[ '2px', '4px', '8px' ],
	[ '4px', '8px', '16px' ],
	[ '8px', '16px', '24px' ],
	[ '12px', '24px', '32px' ],
];
const ROOM: Array< [ string, string ] > = [
	[ 's', '16px' ],
	[ 'm', '24px' ],
	[ 'l', 'clamp(16px, 4vw, 40px)' ],
	[ 'xl', 'clamp(20px, 5vw, 56px)' ],
];
/** Duration, slow duration, reveal distance, loop strength. */
const MOTION: Array< [ string, string, string, string ] > = [
	[ '200ms', '400ms', '8px', '0.5' ],
	[ '300ms', '600ms', '16px', '0.75' ],
	[ '400ms', '800ms', '24px', '1' ],
	[ '500ms', '1100ms', '40px', '1.4' ],
	[ '600ms', '1400ms', '64px', '1.8' ],
];

/**
 * Shadow presets (小・中・大) for a strength from 0 (none) to 4.
 *
 * @param level Strength.
 */
function shadowsFor( level: number ): Record< string, string > {
	if ( level <= 0 ) {
		return { s: 'none', m: 'none', l: 'none' };
	}
	const a = ( base: number ) => Math.round( base * level * 1000 ) / 1000;
	return {
		s: `0 1px ${ 2 * level }px rgba(0, 0, 0, ${ a( 0.03 ) })`,
		m: `0 ${ 2 * level }px ${ 6 * level }px rgba(0, 0, 0, ${ a( 0.04 ) })`,
		l: `0 ${ 5 * level }px ${ 14 * level }px rgba(0, 0, 0, ${ a( 0.05 ) })`,
	};
}

/**
 * Heading sizes from a body size (px) and a ratio (modular scale): H4 = base × ratio …
 * H1 = base × ratio⁴, in rem.
 *
 * @param base  Body size in px.
 * @param ratio Ratio between steps.
 */
function scaleSizes( base: number, ratio: number ): Record< string, string > {
	const rem = ( n: number ) =>
		`${
			Math.round( ( ( base * Math.pow( ratio, n ) ) / 16 ) * 1000 ) / 1000
		}rem`;
	return {
		'studio.type.bodySize': rem( 0 ),
		'studio.type.h4Size': rem( 1 ),
		'studio.type.h3Size': rem( 2 ),
		'studio.type.h2Size': rem( 3 ),
		'studio.type.h1Size': rem( 4 ),
	};
}

function Swatches( { palette }: { palette: Record< string, string > } ) {
	return (
		<div className="neco-brand__swatches" aria-hidden="true">
			{ Object.entries( palette ).map( ( [ slug, color ] ) => (
				<span
					key={ slug }
					className="neco-brand__swatch"
					style={ { background: color } }
					title={ `${ slug } ${ color }` }
				/>
			) ) }
		</div>
	);
}

function Check( {
	label,
	fg,
	bg,
	ratio = 4.5,
}: {
	label: string;
	fg: string;
	bg: string;
	ratio?: number;
} ) {
	const value = contrast( fg, bg );
	const ok = value >= ratio;
	return (
		<li className={ ok ? 'is-ok' : 'is-ng' }>
			<span
				className="neco-brand__sample"
				style={ { color: fg, background: bg } }
			>
				Aa
			</span>
			{ label }
			<strong>
				{ value.toFixed( 1 ) }:1{ ' ' }
				{ ok ? '✓' : __( '要調整', 'wp-neco' ) }
			</strong>
		</li>
	);
}

export function BrandKit( { data, valueOf, applyMany }: Props ) {
	const has = ( id: string ) =>
		data.fields.some( ( field ) => field.id === id );
	const current = String( valueOf( 'studio.palette.accent-1' ) || '#0f6b5c' );
	const [ main, setMain ] = useState( current );
	const [ picking, setPicking ] = useState( false );
	const [ message, setMessage ] = useState( '' );
	const [ base, setBase ] = useState( 16 );
	const [ ratio, setRatio ] = useState( 1.25 );
	const [ shadowLevel, setShadowLevel ] = useState( 2 );
	const palette = useMemo( () => paletteFrom( main ), [ main ] );
	const fonts = new Set( data.tokens.fonts.map( ( font ) => font.slug ) );
	const fontCss = ( slug: string ) =>
		data.tokens.fonts.find( ( font ) => font.slug === slug )?.css || '';

	const applyPalette = ( colors: Record< string, string > ) => {
		const changes: Record< string, unknown > = {};
		for ( const [ slug, color ] of Object.entries( colors ) ) {
			if ( has( `studio.palette.${ slug }` ) ) {
				changes[ `studio.palette.${ slug }` ] = color;
			}
		}
		applyMany( changes );
	};

	const fromLogo = async () => {
		if ( ! data.logo ) {
			return;
		}
		setMessage( __( 'ロゴの色を調べています…', 'wp-neco' ) );
		const color = await mainColorOf( data.logo );
		if ( color ) {
			setMain( color );
			setMessage( __( 'ロゴの色から配色を作りました。', 'wp-neco' ) );
		} else {
			setMessage( __( 'ロゴから色を取り出せませんでした。', 'wp-neco' ) );
		}
	};

	const roundStep = ROUND.findIndex(
		( row ) => row[ 1 ] === valueOf( 'studio.shape.radius-m' )
	);
	const roomStep = ROOM.findIndex(
		( row ) =>
			valueOf( 'studio.layout.blockGap' ) ===
			`var:preset|spacing|${ row[ 0 ] }`
	);
	const motionStep = MOTION.findIndex(
		( row ) => row[ 0 ] === valueOf( 'motion.duration.base' )
	);
	const toVar = ( css: string ) => {
		const match = /var\(--wp--preset--font-family--([a-z0-9-]+)\)/.exec(
			css
		);
		return match ? `var:preset|font-family|${ match[ 1 ] }` : '';
	};

	return (
		<div className="neco-brand">
			<section className="neco-brand__card">
				<h3>{ __( '配色をまとめて作る', 'wp-neco' ) }</h3>
				<p className="neco-studio-field__help">
					{ __(
						'メインの色を1つ選ぶと、背景・文字・アクセント・枠線の色をまとめて作ります。文字が読みにくくならないよう、コントラストを確かめて自動で調整します。',
						'wp-neco'
					) }
				</p>
				<div className="neco-brand__row">
					<button
						type="button"
						className="neco-brand__main"
						style={ { background: main } }
						aria-label={ __( 'メインの色を選ぶ', 'wp-neco' ) }
						aria-expanded={ picking }
						onClick={ () => setPicking( ! picking ) }
					/>
					<code>{ main }</code>
					{ data.logo && (
						<Button
							variant="secondary"
							size="compact"
							onClick={ fromLogo }
						>
							{ __( 'ロゴから色を取る', 'wp-neco' ) }
						</Button>
					) }
				</div>
				{ picking && (
					<ColorPicker
						color={ main }
						onChange={ ( color: string ) => setMain( color ) }
						enableAlpha={ false }
					/>
				) }
				{ message && (
					<p className="neco-studio-field__help" aria-live="polite">
						{ message }
					</p>
				) }
				<Swatches palette={ palette } />
				<ul className="neco-brand__checks">
					<Check
						label={ __( '本文', 'wp-neco' ) }
						fg={ palette.contrast }
						bg={ palette.base }
					/>
					<Check
						label={ __( '補助の文字', 'wp-neco' ) }
						fg={ palette[ 'contrast-2' ] }
						bg={ palette.base }
					/>
					<Check
						label={ __( 'リンク', 'wp-neco' ) }
						fg={ palette[ 'accent-1' ] }
						bg={ palette.base }
					/>
					<Check
						label={ __( 'ボタンの文字', 'wp-neco' ) }
						fg={ palette.base }
						bg={ palette[ 'accent-1' ] }
					/>
				</ul>
				<Button
					variant="primary"
					onClick={ () => applyPalette( palette ) }
				>
					{ __( 'この配色を使う', 'wp-neco' ) }
				</Button>
			</section>

			<section className="neco-brand__card">
				<h3>{ __( '書体の組み合わせ', 'wp-neco' ) }</h3>
				<div className="neco-brand__pairs">
					{ PAIRS.filter(
						( [ heading, body ] ) =>
							fonts.has( heading ) && fonts.has( body )
					).map( ( [ heading, body, label ] ) => (
						<button
							key={ `${ heading }-${ body }` }
							type="button"
							className="neco-brand__pair"
							onClick={ () =>
								applyMany( {
									'studio.type.headingFont': `var:preset|font-family|${ heading }`,
									'studio.type.bodyFont': `var:preset|font-family|${ body }`,
								} )
							}
						>
							<strong
								style={ { fontFamily: fontCss( heading ) } }
							>
								{ __( '見出しの見本', 'wp-neco' ) }
							</strong>
							<span style={ { fontFamily: fontCss( body ) } }>
								{ __(
									'本文の見本です。読みやすさを確かめます。',
									'wp-neco'
								) }
							</span>
							<small>{ label }</small>
						</button>
					) ) }
				</div>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '本文の文字の大きさ（px）', 'wp-neco' ) }
					value={ base }
					min={ 14 }
					max={ 20 }
					step={ 0.5 }
					onChange={ ( next?: number ) => {
						const value = next ?? 16;
						setBase( value );
						applyMany( scaleSizes( value, ratio ) );
					} }
				/>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __(
						'見出しとの大きさの比率（控えめ ↔ 大胆）',
						'wp-neco'
					) }
					value={ ratio }
					min={ 1.1 }
					max={ 1.6 }
					step={ 0.025 }
					onChange={ ( next?: number ) => {
						const value = next ?? 1.25;
						setRatio( value );
						applyMany( scaleSizes( base, value ) );
					} }
				/>
				<p className="neco-studio-field__help">
					{ __(
						'2つのスライダーで、本文と H1〜H4 の大きさをまとめて決めます（モジュラースケール）。下の3段階は、テーマの文字サイズから選ぶ方法です。',
						'wp-neco'
					) }
				</p>
				<p className="neco-studio-field__label">
					{ __( '見出しのメリハリ', 'wp-neco' ) }
				</p>
				<div className="neco-bar-chips">
					{ SCALES.map( ( [ id, label, sizes ] ) => (
						<button
							key={ id }
							type="button"
							className="neco-bar-chip"
							onClick={ () =>
								applyMany( {
									'studio.type.h1Size': `var:preset|font-size|${ sizes[ 0 ] }`,
									'studio.type.h2Size': `var:preset|font-size|${ sizes[ 1 ] }`,
									'studio.type.h3Size': `var:preset|font-size|${ sizes[ 2 ] }`,
									'studio.type.h4Size': `var:preset|font-size|${ sizes[ 3 ] }`,
								} )
							}
						>
							{ label }
						</button>
					) ) }
				</div>
			</section>

			<section className="neco-brand__card">
				<h3>{ __( '雰囲気', 'wp-neco' ) }</h3>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '角の丸み（四角い ↔ 丸い）', 'wp-neco' ) }
					value={ roundStep < 0 ? 2 : roundStep }
					min={ 0 }
					max={ ROUND.length - 1 }
					withInputField={ false }
					onChange={ ( step?: number ) => {
						const row = ROUND[ step ?? 2 ];
						applyMany( {
							'studio.shape.radius-s': row[ 0 ],
							'studio.shape.radius-m': row[ 1 ],
							'studio.shape.radius-l': row[ 2 ],
						} );
					} }
				/>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __(
						'余白のゆとり（詰める ↔ ゆったり）',
						'wp-neco'
					) }
					value={ roomStep < 0 ? 1 : roomStep }
					min={ 0 }
					max={ ROOM.length - 1 }
					withInputField={ false }
					onChange={ ( step?: number ) => {
						const row = ROOM[ step ?? 1 ];
						applyMany( {
							'studio.layout.blockGap': `var:preset|spacing|${ row[ 0 ] }`,
							'studio.layout.gutter': row[ 1 ],
							'studio.layout.sectionPadY': [
								'2rem',
								'3rem',
								'4rem',
								'5.5rem',
							][ step ?? 1 ],
							'studio.layout.boxPad': [
								'1rem',
								'1.5rem',
								'2rem',
								'2.5rem',
							][ step ?? 1 ],
						} );
					} }
				/>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '動きの量（控えめ ↔ 大きく）', 'wp-neco' ) }
					value={ motionStep < 0 ? 2 : motionStep }
					min={ 0 }
					max={ MOTION.length - 1 }
					withInputField={ false }
					onChange={ ( step?: number ) => {
						const row = MOTION[ step ?? 2 ];
						applyMany( {
							'motion.duration.base': row[ 0 ],
							'studio.motion.durationSlow': row[ 1 ],
							'studio.motion.revealDistance': row[ 2 ],
							'studio.motion.loopStrength': row[ 3 ],
						} );
					} }
				/>
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '影の強さ（なし ↔ はっきり）', 'wp-neco' ) }
					value={ shadowLevel }
					min={ 0 }
					max={ 4 }
					withInputField={ false }
					onChange={ ( level?: number ) => {
						const value = level ?? 2;
						setShadowLevel( value );
						const shadows = shadowsFor( value );
						applyMany( {
							'studio.shadow.s': shadows.s,
							'studio.shadow.m': shadows.m,
							'studio.shadow.l': shadows.l,
						} );
					} }
				/>
			</section>

			{ data.variants.length > 0 && (
				<section className="neco-brand__card">
					<h3>
						{ __( 'スタイルの見本から一部だけ使う', 'wp-neco' ) }
					</h3>
					<ul className="neco-brand__variants">
						{ data.variants.map( ( variant ) => {
							const colors = Object.keys(
								variant.palette || {}
							).length;
							const body = toVar( variant.body || '' );
							const heading = toVar( variant.heading || '' );
							return (
								<li key={ variant.slug }>
									<strong>{ variant.title }</strong>
									{ colors > 0 && (
										<Swatches
											palette={ variant.palette || {} }
										/>
									) }
									<div className="neco-bar-chips">
										<Button
											variant="secondary"
											size="compact"
											disabled={ ! colors }
											onClick={ () =>
												applyPalette(
													variant.palette || {}
												)
											}
										>
											{ __( '配色だけ使う', 'wp-neco' ) }
										</Button>
										<Button
											variant="secondary"
											size="compact"
											disabled={ ! body && ! heading }
											onClick={ () =>
												applyMany( {
													...( body
														? {
																'studio.type.bodyFont':
																	body,
														  }
														: {} ),
													...( heading
														? {
																'studio.type.headingFont':
																	heading,
														  }
														: {} ),
												} )
											}
										>
											{ __( '書体だけ使う', 'wp-neco' ) }
										</Button>
										<Button
											variant="secondary"
											size="compact"
											disabled={
												! Object.keys(
													variant.radius || {}
												).length
											}
											onClick={ () => {
												const radius =
													variant.radius || {};
												const changes: Record<
													string,
													unknown
												> = {};
												for ( const slug of [
													's',
													'm',
													'l',
												] ) {
													if (
														radius[ slug ] !==
														undefined
													) {
														changes[
															`studio.shape.radius-${ slug }`
														] = radius[ slug ];
													}
												}
												applyMany( changes );
											} }
										>
											{ __( '形だけ使う', 'wp-neco' ) }
										</Button>
									</div>
								</li>
							);
						} ) }
					</ul>
				</section>
			) }
		</div>
	);
}

/**
 * Button types for "ボタンと部品" (design S4 / C5).
 *
 * @param props
 * @param props.applyMany Apply several draft values.
 */
export function ButtonTypes( {
	applyMany,
}: {
	applyMany: ( changes: Record< string, unknown > ) => void;
} ) {
	const accent = 'var:preset|color|accent-1';
	const types: Array< [ string, string, Record< string, unknown > ] > = [
		[
			'fill',
			__( '塗り', 'wp-neco' ),
			{
				'studio.button.background': accent,
				'studio.button.text': 'var:preset|color|base',
				'studio.button.borderWidth': '0px',
			},
		],
		[
			'outline',
			__( '線', 'wp-neco' ),
			{
				'studio.button.background': 'transparent',
				'studio.button.text': accent,
				'studio.button.borderColor': accent,
				'studio.button.borderWidth': '2px',
			},
		],
		[
			'text',
			__( '文字だけ', 'wp-neco' ),
			{
				'studio.button.background': 'transparent',
				'studio.button.text': accent,
				'studio.button.borderWidth': '0px',
			},
		],
	];
	return (
		<div className="neco-studio-field">
			<span className="neco-studio-field__label">
				{ __( 'ボタンの型', 'wp-neco' ) }
			</span>
			<div className="neco-brand__buttons">
				{ types.map( ( [ id, label, changes ] ) => (
					<button
						key={ id }
						type="button"
						className={ `neco-brand__button is-${ id }` }
						onClick={ () => applyMany( changes ) }
					>
						<span>{ label }</span>
					</button>
				) ) }
			</div>
			<p className="neco-studio-field__help">
				{ sprintf(
					/* translators: %s: name of the section */
					__(
						'型を選ぶと、下の「%s」の各項目がまとめて変わります。あとから一つずつ調整できます。',
						'wp-neco'
					),
					__( 'ボタン', 'wp-neco' )
				) }
			</p>
		</div>
	);
}
