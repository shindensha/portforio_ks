/**
 * The stage as visitors see it at one scroll position — used by シーンスタジオ (with
 * dragging) and by the block's preview in the editor. Same classes and look as the public
 * markup (packages/blocks/scene/style.css), positions written inline for the device shown.
 */
import { useRef } from '@wordpress/element';
import {
	backgroundAt,
	boxOf,
	layerState,
	REFERENCE,
	type Device,
	type Layer,
	type Scene,
} from './model';

export interface StageProps {
	scene: Scene;
	/** Proportion of the stage (CSS aspect-ratio), e.g. a slider's height on a screen. */
	aspect?: string;
	/** Scroll position, 0…100. */
	p: number;
	device: Device;
	selected?: string | null;
	/** Show layers that are not visible at this position as faint outlines (studio). */
	ghosts?: boolean;
	onSelect?: ( id: string | null ) => void;
	/** Start of a drag (one undo step). */
	onDragStart?: () => void;
	onMove?: (
		id: string,
		box: { x?: number; y?: number; w?: number }
	) => void;
}

const round = ( v: number ) => Math.round( v * 2 ) / 2;

/**
 * CSS background of a color / gradient background (images and videos are elements).
 *
 * @param bg Background.
 */
function fill( bg: Scene[ 'backgrounds' ][ number ] ): string | undefined {
	if ( bg.kind === 'color' ) {
		return bg.color;
	}
	return bg.kind === 'gradient' ? bg.gradient : undefined;
}

export function LayerBody( { layer }: { layer: Layer } ) {
	const text = String( layer.text ?? '' )
		.split( '\n' )
		.flatMap( ( line, i ) =>
			i ? [ <br key={ `b${ i }` } />, line ] : [ line ]
		);
	const radius =
		layer.radius !== undefined ? `${ layer.radius }px` : undefined;
	switch ( layer.type ) {
		case 'heading': {
			const Tag = `h${ layer.level || 2 }` as any;
			return <Tag className="neco-ss__text">{ text }</Tag>;
		}
		case 'button':
			return (
				<span
					className="neco-ss__button"
					style={ { background: layer.bg, borderRadius: radius } }
				>
					{ text }
				</span>
			);
		case 'image':
			return layer.url ? (
				<img
					className="neco-ss__media"
					src={ layer.url }
					alt={ layer.alt || '' }
					draggable={ false }
					style={ { borderRadius: radius } }
				/>
			) : (
				<div className="neco-ss__placeholder">画像</div>
			);
		case 'video':
			return layer.url ? (
				<video
					className="neco-ss__media"
					src={ layer.url }
					muted
					loop
					autoPlay
					playsInline
					style={ { borderRadius: radius } }
				/>
			) : (
				<div className="neco-ss__placeholder">動画</div>
			);
		default:
			return <p className="neco-ss__text">{ text }</p>;
	}
}

export function Stage( props: StageProps ) {
	const {
		scene,
		aspect,
		p,
		device,
		selected,
		ghosts,
		onSelect,
		onDragStart,
		onMove,
	} = props;
	const stage = useRef< HTMLDivElement >( null );
	const drag = useRef< {
		id: string;
		mode: 'move' | 'width';
		startX: number;
		startY: number;
		box: { x: number; y: number; w: number };
	} | null >( null );
	const bgIndex = backgroundAt( scene.backgrounds, p );
	const ref = REFERENCE[ device ];

	const start = (
		event: React.PointerEvent,
		layer: Layer,
		mode: 'move' | 'width'
	) => {
		if ( ! onMove || event.button !== 0 ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		onSelect?.( layer.id );
		onDragStart?.();
		const box = boxOf( layer, device );
		drag.current = {
			id: layer.id,
			mode,
			startX: event.clientX,
			startY: event.clientY,
			box: { x: box.x, y: box.y, w: box.w },
		};
		( event.currentTarget as HTMLElement ).setPointerCapture?.(
			event.pointerId
		);
	};
	const move = ( event: React.PointerEvent ) => {
		const d = drag.current;
		if ( ! d || ! stage.current || ! onMove ) {
			return;
		}
		const rect = stage.current.getBoundingClientRect();
		const dx = ( ( event.clientX - d.startX ) / rect.width ) * 100;
		const dy = ( ( event.clientY - d.startY ) / rect.height ) * 100;
		if ( d.mode === 'width' ) {
			onMove( d.id, { w: Math.max( 2, round( d.box.w + dx ) ) } );
			return;
		}
		let x = round( d.box.x + dx );
		const y = round( d.box.y + dy );
		// Snap the layer's centre to the stage's centre line.
		if ( ! event.altKey && Math.abs( x + d.box.w / 2 - 50 ) < 1.5 ) {
			x = round( 50 - d.box.w / 2 );
		}
		onMove( d.id, { x, y } );
	};
	const end = () => {
		drag.current = null;
	};

	return (
		<div
			className={ `wp-block-neco-scene is-neco-running neco-ss-preview is-device-${ device }` }
			style={
				{
					'--neco-scene-progress': String( p / 100 ),
				} as React.CSSProperties
			}
		>
			{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- clicking the empty stage only clears the selection. */ }
			<div
				ref={ stage }
				className="neco-ss__stage"
				style={ aspect ? { aspectRatio: aspect } : undefined }
				onPointerDown={ ( event ) => {
					if ( event.target === event.currentTarget ) {
						onSelect?.( null );
					}
				} }
			>
				{ scene.backgrounds.length > 0 && (
					<div className="neco-scene__bgs" aria-hidden="true">
						{ scene.backgrounds.map( ( bg, i ) => (
							<div
								key={ i }
								className={ `neco-scene__bg is-motion-${
									bg.motion || 'none'
								}${ i === bgIndex ? ' is-active' : '' }` }
								style={ { background: fill( bg ) } }
							>
								{ bg.kind === 'image' && bg.url && (
									<img
										className="neco-scene__bg-media"
										src={
											( device === 'sp' &&
												bg.mobileUrl ) ||
											bg.url
										}
										alt=""
										draggable={ false }
										style={ {
											objectPosition:
												bg.focal || '50% 50%',
										} }
									/>
								) }
								{ bg.kind === 'video' && bg.url && (
									<video
										className="neco-scene__bg-media"
										src={ bg.url }
										muted
										loop
										autoPlay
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
				) }
				<div className="neco-ss__layers">
					{ scene.layers.map( ( layer ) => {
						const box = boxOf( layer, device );
						const state = layerState( layer, p );
						const faint = state.gone || box.hidden;
						if ( faint && ! ghosts ) {
							return null;
						}
						const isSelected = selected === layer.id;
						return (
							<div
								key={ layer.id }
								data-layer={ layer.id }
								className={ [
									'neco-ss__layer',
									`is-type-${ layer.type }`,
									`is-loop-${ layer.loop || 'none' }`,
									layer.vertical ? 'is-vertical' : '',
									layer.shadow ? 'has-shadow' : '',
									isSelected ? 'is-selected' : '',
									faint ? 'is-ghost' : '',
								]
									.filter( Boolean )
									.join( ' ' ) }
								style={ {
									left: `${ box.x }%`,
									top: `${ box.y }%`,
									width: `${ box.w }%`,
									fontSize: `calc(${ box.size } * 100cqw / ${ ref })`,
									color: layer.color,
									textAlign: layer.align || 'left',
									fontWeight: layer.weight,
									opacity: faint ? undefined : state.opacity,
									transform: state.transform || undefined,
									filter: state.filter || undefined,
									clipPath: state.clipPath || undefined,
									letterSpacing:
										state.letterSpacing || undefined,
									transformOrigin:
										state.transformOrigin || undefined,
								} }
								onPointerDown={ ( event ) =>
									start( event, layer, 'move' )
								}
								onPointerMove={ move }
								onPointerUp={ end }
								onPointerCancel={ end }
							>
								<div className="neco-ss__inner">
									<LayerBody layer={ layer } />
								</div>
								{ isSelected && onMove && (
									<span
										className="neco-ss__resize"
										aria-hidden="true"
										onPointerDown={ ( event ) =>
											start( event, layer, 'width' )
										}
										onPointerMove={ move }
										onPointerUp={ end }
										onPointerCancel={ end }
									/>
								) }
							</div>
						);
					} ) }
				</div>
			</div>
		</div>
	);
}
