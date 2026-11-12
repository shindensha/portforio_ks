/**
 * WP-NECO パラパラ (neco/frames, F08) — frame-by-frame animation from a sequence of images.
 * The first frame is saved as a normal <img> (still fallback); the store swaps frames.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { MediaList, type ImageItem } from '../shared/media-list';
import metadata from './block.json';
import './style.css';

const TRIGGERS = [
	{ value: 'inview', label: '見えたときに再生' },
	{ value: 'auto', label: 'すぐに再生' },
	{ value: 'hover', label: 'マウスを重ねたとき' },
	{ value: 'scroll', label: 'スクロールに合わせてコマ送り' },
];

function context( a: any ) {
	return JSON.stringify( {
		fps: a.fps,
		loop: a.loop,
		pingPong: a.pingPong,
		trigger: a.trigger,
		index: 0,
		ready: false,
	} );
}

function Edit( { attributes: a, setAttributes }: any ) {
	const frames: ImageItem[] = a.frames || [];
	const [ index, setIndex ] = useState( 0 );
	const [ playing, setPlaying ] = useState( false );
	useEffect( () => {
		if ( ! playing || frames.length < 2 ) {
			return;
		}
		const timer = window.setInterval(
			() => setIndex( ( i ) => ( i + 1 ) % frames.length ),
			1000 / Math.max( 1, a.fps )
		);
		return () => window.clearInterval( timer );
	}, [ playing, frames.length, a.fps ] );
	const blockProps = useBlockProps( {
		onMouseEnter: () => setPlaying( true ),
		onMouseLeave: () => {
			setPlaying( false );
			setIndex( 0 );
		},
	} );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'コマ（連番画像）', 'wp-neco' ) }>
					<MediaList
						items={ frames }
						onChange={ ( next ) =>
							setAttributes( { frames: next } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '代替テキスト（全体の説明）', 'wp-neco' ) }
						value={ a.alt }
						onChange={ ( alt: string ) => setAttributes( { alt } ) }
					/>
				</PanelBody>
				<PanelBody title={ __( '再生', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '再生のきっかけ', 'wp-neco' ) }
						value={ a.trigger }
						options={ TRIGGERS }
						onChange={ ( trigger: string ) =>
							setAttributes( { trigger } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '速さ（コマ／秒）', 'wp-neco' ) }
						min={ 1 }
						max={ 60 }
						value={ a.fps }
						onChange={ ( fps?: number ) =>
							setAttributes( { fps: fps ?? 12 } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '繰り返す', 'wp-neco' ) }
						checked={ a.loop }
						onChange={ ( loop: boolean ) =>
							setAttributes( { loop } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'往復する（最後まで行ったら戻る）',
							'wp-neco'
						) }
						checked={ a.pingPong }
						onChange={ ( pingPong: boolean ) =>
							setAttributes( { pingPong } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<figure { ...blockProps }>
				{ frames.length ? (
					<img
						className="neco-frames__img"
						src={
							frames[ Math.min( index, frames.length - 1 ) ].url
						}
						alt={ a.alt }
					/>
				) : (
					<p className="neco-frames__empty">
						{ __(
							'右の設定で連番画像を選んでください（マウスを重ねるとエディターでも再生します）。',
							'wp-neco'
						) }
					</p>
				) }
				{ frames.length > 0 && (
					<figcaption className="neco-frames__count">
						{ sprintf(
							/* translators: %d: number of frames */
							__( '%d コマ', 'wp-neco' ),
							frames.length
						) }
					</figcaption>
				) }
			</figure>
		</>
	);
}

function Save( { attributes: a }: any ) {
	const frames: ImageItem[] = a.frames || [];
	if ( ! frames.length ) {
		return null;
	}
	const blockProps = useBlockProps.save( {
		className: `is-trigger-${ a.trigger }`,
		'data-wp-interactive': 'neco/frames',
		'data-wp-context': context( a ),
		'data-wp-init': 'callbacks.init',
		'data-wp-on--mouseenter': 'actions.hoverOn',
		'data-wp-on--mouseleave': 'actions.hoverOff',
		'data-neco-frames': JSON.stringify( frames.map( ( f ) => f.url ) ),
	} );
	return (
		<figure { ...blockProps }>
			<img
				className="neco-frames__img"
				src={ frames[ 0 ].url }
				alt={ a.alt }
				width={ frames[ 0 ].width }
				height={ frames[ 0 ].height }
				data-wp-bind--src="state.src"
			/>
		</figure>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
