/**
 * Focal point handle (design S3 / E3): a dot on the image of an image, cover or media & text
 * block. Dragging it chooses which part of the image stays visible when the image is
 * cropped; the image follows while dragging, and the value is saved once on release (one
 * undo step). Arrow keys move it by 5 % (Shift: 1 %).
 *
 * - core/cover, core/media-text: their own `focalPoint` attribute.
 * - core/image: `necoFx.static.focal` (object-position, printed by the Motion module).
 */
import { __, sprintf } from '@wordpress/i18n';
import { createPortal, useEffect, useRef, useState } from '@wordpress/element';
import { dispatch } from '@wordpress/data';
import { blockElement, canvas } from './handles';
import { put } from './model';
import { notifyChange } from '../design-bar/notify';

export const FOCAL_BLOCKS = [ 'core/image', 'core/cover', 'core/media-text' ];

interface Point {
	x: number;
	y: number;
}

function imageOf( element: HTMLElement | null ): HTMLImageElement | null {
	return (
		element?.querySelector< HTMLImageElement >(
			'.wp-block-cover__image-background, .wp-block-media-text__media img, img'
		) ?? null
	);
}

function stored( name: string, attributes: Record< string, any > ): Point {
	const value =
		name === 'core/image'
			? attributes.necoFx?.static?.focal
			: attributes.focalPoint;
	return {
		x: typeof value?.x === 'number' ? value.x : 0.5,
		y: typeof value?.y === 'number' ? value.y : 0.5,
	};
}

function save(
	clientId: string,
	name: string,
	attributes: Record< string, any >,
	point: Point
): void {
	const value = {
		x: Math.round( point.x * 1000 ) / 1000,
		y: Math.round( point.y * 1000 ) / 1000,
	};
	let changes: Record< string, unknown >;
	if ( name === 'core/image' ) {
		const fx = put( attributes.necoFx || {}, [ 'static', 'focal' ], value );
		changes = { necoFx: { ...fx, v: 1 } };
	} else {
		changes = { focalPoint: value };
	}
	( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
		clientId,
		changes
	);
	notifyChange( clientId, __( '見せたい位置', 'wp-neco' ), attributes );
}

export function FocalHandle( {
	clientId,
	name,
	attributes,
}: {
	clientId: string;
	name: string;
	attributes: Record< string, any >;
} ) {
	const [ , setTick ] = useState( 0 );
	const [ dragging, setDragging ] = useState< Point | null >( null );
	const start = useRef< DOMRect | null >( null );

	// Follow the image every frame (scrolling, resizing, layout changes).
	useEffect( () => {
		let frame = 0;
		let last = '';
		const loop = () => {
			const rect = imageOf(
				blockElement( clientId )
			)?.getBoundingClientRect();
			const frameRect = canvas().frame?.getBoundingClientRect();
			const key = rect
				? `${ rect.left },${ rect.top },${ rect.width },${ rect.height },${ frameRect?.left },${ frameRect?.top }`
				: '';
			if ( key !== last ) {
				last = key;
				setTick( ( value ) => value + 1 );
			}
			frame = window.requestAnimationFrame( loop );
		};
		frame = window.requestAnimationFrame( loop );
		return () => window.cancelAnimationFrame( frame );
	}, [ clientId ] );

	if ( name === 'core/image' && ! ( window as any ).necoMotion ) {
		return null;
	}
	const image = imageOf( blockElement( clientId ) );
	if ( ! image ) {
		return null;
	}
	const frameRect = canvas().frame?.getBoundingClientRect();
	const offset = { x: frameRect?.left ?? 0, y: frameRect?.top ?? 0 };
	const rect = image.getBoundingClientRect();
	if ( rect.width < 40 || rect.height < 40 ) {
		return null;
	}
	const point = dragging ?? stored( name, attributes );

	const show = ( next: Point ) => {
		image.style.objectPosition = `${ next.x * 100 }% ${ next.y * 100 }%`;
	};
	const fromEvent = ( event: React.PointerEvent ): Point => {
		const box = start.current || rect;
		return {
			x: Math.min(
				1,
				Math.max(
					0,
					( event.clientX - offset.x - box.left ) / box.width
				)
			),
			y: Math.min(
				1,
				Math.max(
					0,
					( event.clientY - offset.y - box.top ) / box.height
				)
			),
		};
	};

	return createPortal(
		<button
			type="button"
			className="neco-focal"
			style={ {
				left: offset.x + rect.left + rect.width * point.x,
				top: offset.y + rect.top + rect.height * point.y,
			} }
			role="slider"
			aria-label={ __( '見せたい位置（焦点）', 'wp-neco' ) }
			aria-valuetext={ sprintf(
				/* translators: 1: horizontal percent, 2: vertical percent */
				__( '横 %1$d%%、縦 %2$d%%', 'wp-neco' ),
				Math.round( point.x * 100 ),
				Math.round( point.y * 100 )
			) }
			title={ __(
				'ドラッグして、切り抜かれても残したい位置を選びます',
				'wp-neco'
			) }
			onPointerDown={ ( event ) => {
				event.preventDefault();
				start.current = rect;
				( event.target as HTMLElement ).setPointerCapture(
					event.pointerId
				);
				document.body.classList.add( 'neco-dragging' );
				const next = fromEvent( event );
				setDragging( next );
				show( next );
			} }
			onPointerMove={ ( event ) => {
				if ( ! dragging ) {
					return;
				}
				const next = fromEvent( event );
				setDragging( next );
				show( next );
			} }
			onPointerUp={ () => {
				document.body.classList.remove( 'neco-dragging' );
				if ( dragging ) {
					save( clientId, name, attributes, dragging );
				}
				setDragging( null );
				start.current = null;
				window.requestAnimationFrame( () =>
					image.style.removeProperty( 'object-position' )
				);
			} }
			onKeyDown={ ( event ) => {
				const step = event.shiftKey ? 0.01 : 0.05;
				const moves: Record< string, [ number, number ] > = {
					ArrowLeft: [ -step, 0 ],
					ArrowRight: [ step, 0 ],
					ArrowUp: [ 0, -step ],
					ArrowDown: [ 0, step ],
				};
				const move = moves[ event.key ];
				if ( ! move ) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				save( clientId, name, attributes, {
					x: Math.min( 1, Math.max( 0, point.x + move[ 0 ] ) ),
					y: Math.min( 1, Math.max( 0, point.y + move[ 1 ] ) ),
				} );
			} }
		/>,
		document.body
	);
}
