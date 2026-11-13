/**
 * WP-NECO ホットスポット (neco/hotspot) — numbered markers on an image that open a short
 * explanation. Markers are saved as an ordered list after the image, so the reading order is
 * the marker order; without JavaScript the explanations are listed under the image.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
} from '@wordpress/block-editor';
import { useEffect, useRef, useState } from '@wordpress/element';
import {
	Button,
	ToolbarButton,
	ToolbarGroup,
	PanelBody,
	Placeholder,
	RangeControl,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import { colorCss } from '../shared/design';
import { ColorField, MediaField } from '../shared/controls';
import metadata from './block.json';
import './style.css';

interface Spot {
	x: number;
	y: number;
	title: string;
	text: string;
}

function marker( style: string, index: number ): string {
	if ( style === 'plus' ) {
		return '+';
	}
	return style === 'number' ? String( index + 1 ) : '';
}

function Body( { a, editing }: { a: any; editing?: boolean } ) {
	const spots: Spot[] = Array.isArray( a.spots ) ? a.spots : [];
	return (
		<>
			{ a.mediaUrl && (
				<img
					className={ `neco-hotspot__image${
						a.mediaId ? ` wp-image-${ a.mediaId }` : ''
					}` }
					src={ a.mediaUrl }
					alt={ a.mediaAlt }
				/>
			) }
			<ol className="neco-hotspot__spots">
				{ spots.map( ( spot, i ) => (
					<li
						key={ i }
						className="neco-hotspot__spot"
						style={
							{
								'--x': `${ spot.x }%`,
								'--y': `${ spot.y }%`,
							} as Record< string, string >
						}
					>
						<span
							className="neco-hotspot__marker"
							data-label={ marker( a.markerStyle, i ) }
							data-index={ i }
							aria-hidden="true"
						/>
						<span className="neco-hotspot__content">
							<strong className="neco-hotspot__title">
								{ spot.title ||
									( editing
										? sprintf(
												/* translators: %d: marker number */
												__( 'マーカー %d', 'wp-neco' ),
												i + 1
										  )
										: '' ) }
							</strong>
							{ spot.text && (
								<span className="neco-hotspot__text">
									{ spot.text }
								</span>
							) }
						</span>
					</li>
				) ) }
			</ol>
		</>
	);
}

function props( a: any ) {
	return {
		className: [
			`is-marker-${ a.markerStyle }`,
			a.listOnMobile ? 'has-mobile-list' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style: {
			'--neco-hotspot-color': colorCss( a.markerColor, '#0f6b5c' ),
		} as Record< string, string >,
	};
}

/**
 * Position (0-100 %, one decimal) of a pointer inside an element.
 * @param element
 * @param clientX
 * @param clientY
 */
function percentAt(
	element: HTMLElement,
	clientX: number,
	clientY: number
): { x: number; y: number } {
	const rect = element.getBoundingClientRect();
	const clamp = ( v: number ) =>
		Math.round( Math.min( 100, Math.max( 0, v ) ) * 10 ) / 10;
	return {
		x: clamp( ( ( clientX - rect.left ) / rect.width ) * 100 ),
		y: clamp( ( ( clientY - rect.top ) / rect.height ) * 100 ),
	};
}

/**
 * Editor stage: the image with draggable markers. A marker is added by clicking the image
 * while 「マーカーを置く」 is on, by double-clicking it, or with Alt + click. Markers move by
 * dragging, or with the arrow keys (Shift: 5 %); Delete removes the focused marker.
 *
 * @param root0            Props.
 * @param root0.a          Block attributes.
 * @param root0.spots      Markers.
 * @param root0.placing    Whether a click on the image adds a marker.
 * @param root0.active     Index of the marker being edited (-1: none).
 * @param root0.onAdd      Adds a marker at a point (%).
 * @param root0.onMove     Moves a marker to a point (%).
 * @param root0.onRemove   Removes a marker.
 * @param root0.onActivate Marks a marker as the one being edited.
 */
function Stage( {
	a,
	spots,
	placing,
	active,
	onAdd,
	onMove,
	onRemove,
	onActivate,
}: {
	a: any;
	spots: Spot[];
	placing: boolean;
	active: number;
	onAdd: ( point: { x: number; y: number } ) => void;
	onMove: ( i: number, point: { x: number; y: number } ) => void;
	onRemove: ( i: number ) => void;
	onActivate: ( i: number ) => void;
} ) {
	const stage = useRef< HTMLDivElement >( null );
	const [ drag, setDrag ] = useState< {
		i: number;
		x: number;
		y: number;
		moved: boolean;
	} | null >( null );
	// Keyboard on a marker. A native listener on the stage runs before the editor's own arrow
	// key navigation (which listens higher up and would move focus to the next marker).
	const latest = useRef( { spots, onMove, onRemove } );
	latest.current = { spots, onMove, onRemove };
	useEffect( () => {
		const node = stage.current;
		if ( ! node ) {
			return;
		}
		const onKeyDown = ( event: KeyboardEvent ) => {
			const target = (
				event.target as HTMLElement
			 ).closest< HTMLElement >( '.neco-hotspot__handle' );
			if ( ! target ) {
				return;
			}
			const i = Number( target.dataset.index );
			const spot = latest.current.spots[ i ];
			if ( ! spot ) {
				return;
			}
			const step = event.shiftKey ? 5 : 1;
			const moves: Record< string, [ number, number ] > = {
				ArrowLeft: [ -step, 0 ],
				ArrowRight: [ step, 0 ],
				ArrowUp: [ 0, -step ],
				ArrowDown: [ 0, step ],
			};
			const clamp = ( v: number ) =>
				Math.round( Math.min( 100, Math.max( 0, v ) ) * 10 ) / 10;
			if ( moves[ event.key ] ) {
				const [ dx, dy ] = moves[ event.key ];
				latest.current.onMove( i, {
					x: clamp( spot.x + dx ),
					y: clamp( spot.y + dy ),
				} );
			} else if ( event.key === 'Delete' || event.key === 'Backspace' ) {
				latest.current.onRemove( i );
			} else {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
		};
		node.addEventListener( 'keydown', onKeyDown );
		return () => node.removeEventListener( 'keydown', onKeyDown );
	}, [] );
	const add = ( event: React.MouseEvent ) => {
		if (
			! stage.current ||
			( event.target as HTMLElement ).closest( '.neco-hotspot__handle' )
		) {
			return;
		}
		onAdd( percentAt( stage.current, event.clientX, event.clientY ) );
	};
	// Pointer-only placement; keyboard users add a marker from the sidebar and move it with the
	// arrow keys on the marker.
	return (
		// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
		<div
			ref={ stage }
			className={ `neco-hotspot__stage${ placing ? ' is-placing' : '' }` }
			onClick={ ( event ) => {
				if ( placing || event.altKey ) {
					event.preventDefault();
					add( event );
				}
			} }
			onDoubleClick={ ( event ) => {
				if ( ! placing && ! event.altKey ) {
					event.preventDefault();
					add( event );
				}
			} }
		>
			<img
				className="neco-hotspot__image"
				src={ a.mediaUrl }
				alt={ a.mediaAlt }
				draggable={ false }
			/>
			{ spots.map( ( spot, i ) => {
				const here = drag && drag.i === i ? drag : spot;
				return (
					<button
						key={ i }
						type="button"
						className={ `neco-hotspot__handle${
							active === i ? ' is-active' : ''
						}${ drag?.i === i ? ' is-dragging' : '' }` }
						style={ { left: `${ here.x }%`, top: `${ here.y }%` } }
						data-label={ marker( a.markerStyle, i ) }
						data-index={ i }
						aria-label={ sprintf(
							/* translators: 1: marker number, 2: horizontal %, 3: vertical % */
							__(
								'マーカー %1$d（横 %2$s%%・縦 %3$s%%）。ドラッグか矢印キーで移動、Delete で削除',
								'wp-neco'
							),
							i + 1,
							String( here.x ),
							String( here.y )
						) }
						onPointerDown={ ( event ) => {
							if ( event.button !== 0 ) {
								return;
							}
							event.preventDefault();
							event.stopPropagation();
							(
								event.currentTarget as HTMLElement
							 ).setPointerCapture?.( event.pointerId );
							( event.currentTarget as HTMLElement ).focus();
							onActivate( i );
							setDrag( {
								i,
								x: spot.x,
								y: spot.y,
								moved: false,
							} );
						} }
						onPointerMove={ ( event ) => {
							if ( ! drag || drag.i !== i || ! stage.current ) {
								return;
							}
							const point = percentAt(
								stage.current,
								event.clientX,
								event.clientY
							);
							setDrag( { i, ...point, moved: true } );
						} }
						onPointerUp={ () => {
							if ( drag && drag.i === i && drag.moved ) {
								onMove( i, { x: drag.x, y: drag.y } );
							}
							setDrag( null );
						} }
						onPointerCancel={ () => setDrag( null ) }
						onClick={ ( event ) => event.stopPropagation() }
						onDoubleClick={ ( event ) => event.stopPropagation() }
					/>
				);
			} ) }
		</div>
	);
}

function Edit( { attributes: a, setAttributes }: any ) {
	const spots: Spot[] = Array.isArray( a.spots ) ? a.spots : [];
	const [ placing, setPlacing ] = useState( false );
	const [ active, setActive ] = useState( -1 );
	const setSpots = ( next: Spot[] ) => setAttributes( { spots: next } );
	const update = ( i: number, patch: Partial< Spot > ) =>
		setSpots(
			spots.map( ( s, j ) => ( j === i ? { ...s, ...patch } : s ) )
		);
	const remove = ( i: number ) => {
		setSpots( spots.filter( ( _, j ) => j !== i ) );
		setActive( -1 );
	};
	const addAt = ( point: { x: number; y: number } ) => {
		setSpots( [ ...spots, { ...point, title: '', text: '' } ] );
		setActive( spots.length );
	};
	const blockProps = useBlockProps( {
		...props( a ),
		className: `${ props( a ).className } is-editing`,
	} );
	return (
		<>
			{ a.mediaUrl && (
				<BlockControls>
					<ToolbarGroup>
						<ToolbarButton
							icon="location"
							label={ __(
								'クリックでマーカーを置く',
								'wp-neco'
							) }
							showTooltip
							isPressed={ placing }
							onClick={ () => setPlacing( ! placing ) }
						>
							{ placing
								? __( '配置を終える', 'wp-neco' )
								: __( 'マーカーを置く', 'wp-neco' ) }
						</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }
			<InspectorControls>
				<PanelBody title={ __( '画像', 'wp-neco' ) }>
					<MediaField
						label={ __( '画像', 'wp-neco' ) }
						value={ { id: a.mediaId, url: a.mediaUrl } }
						onChange={ ( m ) =>
							setAttributes( {
								mediaId: m?.id || 0,
								mediaUrl: m?.url || '',
								mediaAlt: m?.alt || '',
							} )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '代替テキスト', 'wp-neco' ) }
						value={ a.mediaAlt }
						onChange={ ( mediaAlt: string ) =>
							setAttributes( { mediaAlt } )
						}
					/>
				</PanelBody>
				<PanelBody title={ __( 'マーカー', 'wp-neco' ) }>
					<p className="description">
						{ __(
							'ツールバーの「マーカーを置く」を押してから画像をクリックすると、その位置にマーカーを追加します（画像のダブルクリック、Alt＋クリックでも追加できます）。置いたマーカーはドラッグで動かせます。読み上げはこの一覧の順です。',
							'wp-neco'
						) }
					</p>
					<Button
						variant={ placing ? 'primary' : 'secondary' }
						onClick={ () => setPlacing( ! placing ) }
						disabled={ ! a.mediaUrl }
					>
						{ placing
							? __( '配置を終える', 'wp-neco' )
							: __( 'クリックでマーカーを置く', 'wp-neco' ) }
					</Button>
					{ spots.map( ( spot, i ) => (
						<div
							className={ `neco-hotspot__editor-item${
								active === i ? ' is-active' : ''
							}` }
							key={ i }
						>
							<strong>
								{ sprintf(
									/* translators: %d: marker number */
									__( 'マーカー %d', 'wp-neco' ),
									i + 1
								) }
							</strong>
							<TextControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '見出し', 'wp-neco' ) }
								value={ spot.title }
								onChange={ ( title: string ) =>
									update( i, { title } )
								}
							/>
							<TextareaControl
								__nextHasNoMarginBottom
								label={ __( '説明', 'wp-neco' ) }
								value={ spot.text }
								onChange={ ( text: string ) =>
									update( i, { text } )
								}
							/>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '横の位置（%）', 'wp-neco' ) }
								min={ 0 }
								max={ 100 }
								step={ 0.5 }
								value={ spot.x }
								onChange={ ( x?: number ) =>
									update( i, { x: x ?? 50 } )
								}
							/>
							<RangeControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '縦の位置（%）', 'wp-neco' ) }
								min={ 0 }
								max={ 100 }
								step={ 0.5 }
								value={ spot.y }
								onChange={ ( y?: number ) =>
									update( i, { y: y ?? 50 } )
								}
							/>
							<Button
								variant="link"
								isDestructive
								onClick={ () => remove( i ) }
							>
								{ __( 'このマーカーを削除', 'wp-neco' ) }
							</Button>
						</div>
					) ) }
					<Button
						variant="tertiary"
						onClick={ () => addAt( { x: 50, y: 50 } ) }
					>
						{ __( '中央にマーカーを追加', 'wp-neco' ) }
					</Button>
				</PanelBody>
				<PanelBody
					title={ __( '表示', 'wp-neco' ) }
					initialOpen={ false }
				>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'マーカーの形', 'wp-neco' ) }
						value={ a.markerStyle }
						options={ [
							{ value: 'number', label: __( '番号', 'wp-neco' ) },
							{ value: 'dot', label: __( '点', 'wp-neco' ) },
							{ value: 'plus', label: __( 'プラス', 'wp-neco' ) },
						] }
						onChange={ ( markerStyle: string ) =>
							setAttributes( { markerStyle } )
						}
					/>
					<ColorField
						label={ __( 'マーカーの色', 'wp-neco' ) }
						value={ a.markerColor }
						onChange={ ( markerColor: string ) =>
							setAttributes( { markerColor } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'スマホでは説明を画像の下に一覧で表示',
							'wp-neco'
						) }
						checked={ a.listOnMobile }
						onChange={ ( listOnMobile: boolean ) =>
							setAttributes( { listOnMobile } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<figure { ...blockProps }>
				{ a.mediaUrl ? (
					<Stage
						a={ a }
						spots={ spots }
						placing={ placing }
						active={ active }
						onAdd={ addAt }
						onMove={ ( i, point ) => update( i, point ) }
						onRemove={ remove }
						onActivate={ setActive }
					/>
				) : (
					<Placeholder
						icon="location"
						label={ __( 'WP-NECO ホットスポット', 'wp-neco' ) }
						instructions={ __(
							'画像を選ぶと、その上にマーカーを置けます。',
							'wp-neco'
						) }
					>
						<MediaField
							label={ __( '画像', 'wp-neco' ) }
							value={ { id: a.mediaId, url: a.mediaUrl } }
							onChange={ ( m ) =>
								setAttributes( {
									mediaId: m?.id || 0,
									mediaUrl: m?.url || '',
									mediaAlt: m?.alt || '',
								} )
							}
						/>
					</Placeholder>
				) }
			</figure>
		</>
	);
}

function Save( { attributes: a }: any ) {
	return (
		<figure { ...useBlockProps.save( props( a ) ) }>
			<Body a={ a } />
		</figure>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
