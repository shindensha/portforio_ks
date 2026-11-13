/**
 * WP-NECO インタラクティブ動画 (neco/video) — explanations and buttons that appear at given
 * times of a video (optionally pausing it), plus a chapter list to jump to each point.
 * Without JavaScript the video plays normally and the chapter list shows every explanation.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { MediaField } from '../shared/controls';
import metadata from './block.json';
import './style.css';

interface Cue {
	time: number;
	duration: number;
	title: string;
	text: string;
	buttonText: string;
	buttonUrl: string;
	pause: boolean;
}

export function clock( seconds: number ): string {
	const s = Math.max( 0, Math.floor( seconds ) );
	return `${ Math.floor( s / 60 ) }:${ String( s % 60 ).padStart( 2, '0' ) }`;
}

function parseClock( text: string ): number {
	const parts = text.split( ':' ).map( Number );
	if ( parts.some( ( n ) => ! Number.isFinite( n ) ) ) {
		return 0;
	}
	return parts.reduce( ( total, n ) => total * 60 + n, 0 );
}

function Edit( { attributes: a, setAttributes }: any ) {
	const cues: Cue[] = a.cues || [];
	const setCues = ( next: Cue[] ) =>
		setAttributes( {
			cues: [ ...next ].sort( ( x, y ) => x.time - y.time ),
		} );
	const update = ( i: number, patch: Partial< Cue > ) =>
		setCues( cues.map( ( c, j ) => ( j === i ? { ...c, ...patch } : c ) ) );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '動画', 'wp-neco' ) }>
					<MediaField
						label={ __( '動画ファイル', 'wp-neco' ) }
						allowedTypes={ [ 'video' ] }
						value={ { id: a.id, url: a.src } }
						onChange={ ( m ) =>
							setAttributes( {
								id: m?.id || 0,
								src: m?.url || '',
							} )
						}
					/>
					<MediaField
						label={ __( 'ポスター画像（任意）', 'wp-neco' ) }
						value={ { url: a.poster } }
						onChange={ ( m ) =>
							setAttributes( { poster: m?.url || '' } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'チャプター一覧を表示', 'wp-neco' ) }
						checked={ a.showChapters }
						onChange={ ( showChapters: boolean ) =>
							setAttributes( { showChapters } )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( '説明を出す時点', 'wp-neco' ) }>
					{ cues.map( ( cue, i ) => (
						<div className="neco-ivideo__cue-edit" key={ i }>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '時点（分:秒）', 'wp-neco' ) }
								value={ clock( cue.time ) }
								onChange={ ( t: string ) =>
									update( i, { time: parseClock( t ) } )
								}
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '見出し', 'wp-neco' ) }
								value={ cue.title }
								onChange={ ( title: string ) =>
									update( i, { title } )
								}
							/>
							<TextareaControl
								__nextHasNoMarginBottom
								label={ __( '説明', 'wp-neco' ) }
								value={ cue.text }
								onChange={ ( text: string ) =>
									update( i, { text } )
								}
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __(
									'ボタンの文言（任意）',
									'wp-neco'
								) }
								value={ cue.buttonText }
								onChange={ ( buttonText: string ) =>
									update( i, { buttonText } )
								}
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( 'ボタンのリンク先', 'wp-neco' ) }
								type="url"
								value={ cue.buttonUrl }
								onChange={ ( buttonUrl: string ) =>
									update( i, { buttonUrl } )
								}
							/>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '表示する秒数', 'wp-neco' ) }
								type="number"
								value={ String( cue.duration ) }
								onChange={ ( d: string ) =>
									update( i, {
										duration: Math.max(
											1,
											Number( d ) || 6
										),
									} )
								}
							/>
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'この時点で一時停止する',
									'wp-neco'
								) }
								checked={ cue.pause }
								onChange={ ( pause: boolean ) =>
									update( i, { pause } )
								}
							/>
							<Button
								variant="link"
								isDestructive
								onClick={ () =>
									setCues(
										cues.filter( ( _, j ) => j !== i )
									)
								}
							>
								{ __( 'この時点を削除', 'wp-neco' ) }
							</Button>
						</div>
					) ) }
					<Button
						variant="secondary"
						onClick={ () =>
							setCues( [
								...cues,
								{
									time: cues.length
										? cues[ cues.length - 1 ].time + 10
										: 5,
									duration: 6,
									title: '',
									text: '',
									buttonText: '',
									buttonUrl: '',
									pause: false,
								},
							] )
						}
					>
						{ __( '時点を追加', 'wp-neco' ) }
					</Button>
				</PanelBody>
			</InspectorControls>
			<figure { ...useBlockProps() }>
				{ a.src ? (
					<video
						src={ a.src }
						poster={ a.poster || undefined }
						controls
					/>
				) : (
					<p className="neco-ivideo__empty">
						{ __( '右の設定で動画を選んでください。', 'wp-neco' ) }
					</p>
				) }
				{ cues.length > 0 && (
					<ol className="neco-ivideo__chapters">
						{ cues.map( ( cue, i ) => (
							<li key={ i }>
								<span className="neco-ivideo__time">
									{ clock( cue.time ) }
								</span>{ ' ' }
								{ cue.title ||
									sprintf(
										/* translators: %d: cue number */
										__( '時点 %d', 'wp-neco' ),
										i + 1
									) }
								{ cue.pause
									? __( '（一時停止）', 'wp-neco' )
									: '' }
							</li>
						) ) }
					</ol>
				) }
				<RichText
					tagName="figcaption"
					value={ a.caption }
					placeholder={ __( 'キャプション（任意）', 'wp-neco' ) }
					onChange={ ( caption: string ) =>
						setAttributes( { caption } )
					}
				/>
			</figure>
		</>
	);
}

function Save( { attributes: a }: any ) {
	if ( ! a.src ) {
		return null;
	}
	const cues: Cue[] = a.cues || [];
	const blockProps = useBlockProps.save( {
		'data-wp-interactive': 'neco/video',
		'data-wp-context': JSON.stringify( {
			active: -1,
			paused: -1,
			ready: false,
			cues: cues.map( ( c ) => ( {
				time: c.time,
				duration: c.duration || 6,
				pause: Boolean( c.pause ),
			} ) ),
		} ),
		'data-wp-init': 'callbacks.init',
		'data-wp-class--is-neco-ready': 'context.ready',
	} );
	return (
		<figure { ...blockProps }>
			<div className="neco-ivideo__stage">
				<video
					src={ a.src }
					poster={ a.poster || undefined }
					controls
					preload="metadata"
					playsInline
				/>
				<div className="neco-ivideo__layer" aria-live="polite">
					{ cues.map( ( cue, i ) => (
						<div
							key={ i }
							className="neco-ivideo__cue"
							hidden
							data-wp-context={ JSON.stringify( { i } ) }
							data-wp-bind--hidden="!state.isActive"
						>
							{ cue.title && (
								<strong className="neco-ivideo__title">
									{ cue.title }
								</strong>
							) }
							{ cue.text && <p>{ cue.text }</p> }
							<div className="neco-ivideo__actions">
								{ cue.buttonText && cue.buttonUrl && (
									<a
										className="neco-ivideo__button"
										href={ cue.buttonUrl }
									>
										{ cue.buttonText }
									</a>
								) }
								{ cue.pause && (
									<button
										type="button"
										className="neco-ivideo__resume"
										data-wp-on--click="actions.resume"
									>
										{ __( '続きを再生', 'wp-neco' ) }
									</button>
								) }
							</div>
						</div>
					) ) }
				</div>
			</div>
			{ a.showChapters && cues.length > 0 && (
				<ol className="neco-ivideo__chapters">
					{ cues.map( ( cue, i ) => (
						<li
							key={ i }
							data-wp-context={ JSON.stringify( { i } ) }
						>
							<button
								type="button"
								data-wp-on--click="actions.seek"
								data-wp-class--is-active="state.isActive"
							>
								<span className="neco-ivideo__time">
									{ clock( cue.time ) }
								</span>{ ' ' }
								{ cue.title || clock( cue.time ) }
							</button>
							{ cue.text && (
								<span className="neco-ivideo__chapter-text">
									{ cue.text }
								</span>
							) }
						</li>
					) ) }
				</ol>
			) }
			{ a.caption && (
				<RichText.Content tagName="figcaption" value={ a.caption } />
			) }
		</figure>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
