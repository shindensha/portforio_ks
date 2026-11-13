/**
 * Free placement inside a container (design E3): a move handle above a block that sits in a
 * WP-NECO container. Dragging moves the block from its place in the layout (snapping to 8px;
 * Alt: 1px); the value is saved once on release. Arrow keys move by 8px (Shift: 1px).
 * Stacking order (前面へ・背面へ) is in the design bar "形". Stored in
 * `necoFx.static.offset` and printed by the Motion module (desktop and tablet only).
 */
import { __, sprintf } from '@wordpress/i18n';
import { createPortal, useEffect, useRef, useState } from '@wordpress/element';
import { dispatch, select } from '@wordpress/data';
import { blockElement, canvas } from './handles';
import { put } from './model';
import { notifyChange } from '../design-bar/notify';

export const OFFSET_PARENTS = [ 'neco/container' ];

/**
 * Whether a block can be placed freely (its parent is a container).
 *
 * @param clientId Block.
 */
export function canOffset( clientId: string ): boolean {
	if ( ! ( window as any ).necoMotion ) {
		return false;
	}
	const editor = select( 'core/block-editor' ) as any;
	const parent = editor.getBlockRootClientId( clientId );
	return (
		Boolean( parent ) &&
		OFFSET_PARENTS.includes( editor.getBlockName( parent ) )
	);
}

/**
 * Save an offset / stacking value (undefined removes it).
 *
 * @param clientId Block.
 * @param patch    Values to set.
 * @param patch.x
 * @param patch.y
 * @param patch.z
 */
export function saveOffset(
	clientId: string,
	patch: { x?: number; y?: number; z?: number }
): void {
	const attributes =
		( select( 'core/block-editor' ) as any ).getBlockAttributes(
			clientId
		) || {};
	let fx = attributes.necoFx || {};
	for ( const [ axis, value ] of Object.entries( patch ) ) {
		fx = put(
			fx,
			[ 'static', 'offset', axis ],
			value ? Math.round( value ) : undefined
		);
	}
	const keys = Object.keys( fx ).filter( ( key ) => key !== 'v' );
	( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
		clientId,
		{
			necoFx: keys.length ? { ...fx, v: 1 } : undefined,
		}
	);
	notifyChange( clientId, __( '位置', 'wp-neco' ), attributes );
}

export function OffsetHandle( {
	clientId,
	attributes,
}: {
	clientId: string;
	attributes: Record< string, any >;
} ) {
	const [ , setTick ] = useState( 0 );
	const [ dragging, setDragging ] = useState< {
		x: number;
		y: number;
	} | null >( null );
	const start = useRef< {
		px: number;
		py: number;
		x: number;
		y: number;
	} | null >( null );

	useEffect( () => {
		let frame = 0;
		let last = '';
		const loop = () => {
			const rect = blockElement( clientId )?.getBoundingClientRect();
			const frameRect = canvas().frame?.getBoundingClientRect();
			const key = rect
				? `${ rect.left },${ rect.top },${ rect.width },${ frameRect?.left },${ frameRect?.top }`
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

	const element = blockElement( clientId );
	if ( ! element ) {
		return null;
	}
	const frameRect = canvas().frame?.getBoundingClientRect();
	const rect = element.getBoundingClientRect();
	const stored = attributes.necoFx?.static?.offset || {};
	const value = dragging ?? { x: stored.x || 0, y: stored.y || 0 };

	const show = ( next: { x: number; y: number } ) => {
		element.style.setProperty( '--neco-ox', `${ next.x }px` );
		element.style.setProperty( '--neco-oy', `${ next.y }px` );
		element.style.position = 'relative';
		element.style.left = `${ next.x }px`;
		element.style.top = `${ next.y }px`;
	};
	const clear = () => {
		for ( const property of [
			'--neco-ox',
			'--neco-oy',
			'position',
			'left',
			'top',
		] ) {
			element.style.removeProperty( property );
		}
	};

	return createPortal(
		<button
			type="button"
			className={ 'neco-offset' + ( dragging ? ' is-active' : '' ) }
			style={ {
				left: ( frameRect?.left ?? 0 ) + rect.left + rect.width / 2,
				top: ( frameRect?.top ?? 0 ) + rect.top - 16,
			} }
			aria-label={ __( '位置をずらす（ドラッグ・矢印キー）', 'wp-neco' ) }
			title={ sprintf(
				/* translators: 1: horizontal offset, 2: vertical offset */
				__(
					'ドラッグで位置をずらします（横 %1$dpx・縦 %2$dpx）。スマホでは元の位置に表示します。',
					'wp-neco'
				),
				value.x,
				value.y
			) }
			onPointerDown={ ( event ) => {
				event.preventDefault();
				event.stopPropagation();
				( event.target as HTMLElement ).setPointerCapture(
					event.pointerId
				);
				start.current = {
					px: event.clientX,
					py: event.clientY,
					x: stored.x || 0,
					y: stored.y || 0,
				};
				document.body.classList.add( 'neco-dragging' );
			} }
			onPointerMove={ ( event ) => {
				if ( ! start.current ) {
					return;
				}
				const grid = event.altKey ? 1 : 8;
				const next = {
					x:
						Math.round(
							( start.current.x +
								event.clientX -
								start.current.px ) /
								grid
						) * grid,
					y:
						Math.round(
							( start.current.y +
								event.clientY -
								start.current.py ) /
								grid
						) * grid,
				};
				setDragging( next );
				show( next );
			} }
			onPointerUp={ () => {
				document.body.classList.remove( 'neco-dragging' );
				if ( dragging ) {
					saveOffset( clientId, dragging );
				}
				start.current = null;
				setDragging( null );
				window.requestAnimationFrame( clear );
			} }
			onKeyDown={ ( event ) => {
				const amount = event.shiftKey ? 1 : 8;
				const moves: Record< string, [ number, number ] > = {
					ArrowLeft: [ -amount, 0 ],
					ArrowRight: [ amount, 0 ],
					ArrowUp: [ 0, -amount ],
					ArrowDown: [ 0, amount ],
				};
				const move = moves[ event.key ];
				if ( ! move ) {
					return;
				}
				event.preventDefault();
				event.stopPropagation();
				saveOffset( clientId, {
					x: ( stored.x || 0 ) + move[ 0 ],
					y: ( stored.y || 0 ) + move[ 1 ],
				} );
			} }
		>
			<span aria-hidden="true">✥</span>
		</button>,
		document.body
	);
}
