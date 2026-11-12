/**
 * Drag handles for sizes (F10, design §7.1.5): padding, margin, image width / height,
 * column width and container gap of the selected block.
 *
 * - The handles live in an overlay above the editor canvas (outside the iframe), so they
 *   never change the block's markup, reading order or focus order.
 * - Drag: snaps to spacing tokens (stored as token references). Shift: steps of 10.
 *   Alt: 1px steps without snapping. While dragging only the canvas preview changes; the
 *   value is committed once on release, so one drag is one undo step.
 * - Keyboard: focus a handle and use the arrow keys (next / previous token; Shift: 10;
 *   Alt: 1). Delete or Backspace removes the value for the current device.
 * - Values are stored for the device being edited (editor preview or the design bar's
 *   "PC｜スマホ" switch, both kept in the shared editing target).
 */
import { __, sprintf } from '@wordpress/i18n';
import { createPortal, useEffect, useRef, useState } from '@wordpress/element';
import { useSelect, dispatch, select } from '@wordpress/data';
import { useSettings } from '@wordpress/block-editor';
import { useEditDevice } from '../../../editor-core/src/editing-context';
import {
	changesFor,
	cssValue,
	CSS_PROPERTY,
	describe,
	snap,
	step,
	storedValue,
	type Device,
	type Spec,
	type Token,
} from './model';

export const DEVICE_LABEL: Record< Device, string > = {
	base: 'PC',
	tablet: 'タブレット',
	mobile: 'スマホ',
};

/**
 * Device being edited: the shared editing target (design S1), which follows the editor
 * preview and the design bar's "PC｜スマホ" switch.
 */
export function useDevice(): Device {
	return useEditDevice();
}

/** Editor canvas document and its frame (the editor may also render without an iframe). */
export function canvas(): { doc: Document; frame: HTMLIFrameElement | null } {
	const frame = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	return {
		doc: frame?.contentDocument || document,
		frame: frame?.contentDocument ? frame : null,
	};
}

export function blockElement( clientId: string ): HTMLElement | null {
	return canvas().doc.getElementById( `block-${ clientId }` );
}

/**
 * Spacing tokens with their size in pixels, measured in the canvas (sizes may be fluid).
 *
 * @param doc Canvas document.
 * @param raw Spacing sizes from the editor settings.
 */
export function measureTokens(
	doc: Document,
	raw: any[] | undefined
): Token[] {
	if ( ! raw?.length || ! doc.body ) {
		return [];
	}
	const probe = doc.createElement( 'div' );
	probe.style.cssText =
		'position:absolute;visibility:hidden;pointer-events:none;height:0;';
	doc.body.appendChild( probe );
	const tokens = raw
		.filter( ( item ) => item && item.slug )
		.map( ( item ) => {
			probe.style.width = cssValue( `var:preset|spacing|${ item.slug }` );
			return {
				slug: String( item.slug ),
				name: String( item.name || item.slug ),
				px: probe.getBoundingClientRect().width,
			};
		} )
		.filter( ( token ) => token.px > 0 );
	probe.remove();
	return tokens;
}

function targetOf( element: HTMLElement, spec: Spec ): HTMLElement | null {
	return spec.target === 'img'
		? element.querySelector< HTMLElement >( 'img' )
		: element;
}

/**
 * Current size in pixels (percent of the parent for % sizes), read from the canvas.
 *
 * @param element Block element.
 * @param spec    Size spec.
 */
export function measure( element: HTMLElement, spec: Spec ): number {
	const target = targetOf( element, spec );
	const view = element.ownerDocument.defaultView;
	if ( ! target || ! view ) {
		return 0;
	}
	const style = view.getComputedStyle( target );
	switch ( spec.key ) {
		case 'width':
			if ( spec.unit === '%' ) {
				const parent = target.parentElement;
				const width = parent ? parent.getBoundingClientRect().width : 0;
				return width
					? ( target.getBoundingClientRect().width / width ) * 100
					: 0;
			}
			return target.getBoundingClientRect().width;
		case 'height':
			return target.getBoundingClientRect().height;
		case 'gap':
			return parseFloat( style.columnGap ) || 0;
		default:
			return (
				parseFloat(
					style.getPropertyValue( CSS_PROPERTY[ spec.key ] )
				) || 0
			);
	}
}

/**
 * Shows a size in the canvas without saving it (null clears the preview).
 *
 * @param element Block element.
 * @param spec    Size spec.
 * @param px      Size, or null to clear.
 */
function preview( element: HTMLElement, spec: Spec, px: number | null ): void {
	const target = targetOf( element, spec );
	if ( ! target ) {
		return;
	}
	let property = CSS_PROPERTY[ spec.key ];
	if ( spec.key === 'width' && spec.unit === '%' ) {
		property = 'flex-basis';
	}
	if ( px === null ) {
		target.style.removeProperty( property );
		if ( spec.key === 'gap' ) {
			target.style.removeProperty( 'gap' );
		}
		return;
	}
	const value = `${ px }${ spec.unit }`;
	target.style.setProperty( property, value );
	if ( spec.key === 'gap' ) {
		target.style.setProperty( 'gap', value );
	}
}

/**
 * Commits a value for the device being edited. One dispatch = one undo step.
 *
 * @param clientId Block client ID.
 * @param spec     Size spec.
 * @param device   Device.
 * @param value    New value, undefined to remove.
 */
export function commit(
	clientId: string,
	spec: Spec,
	device: Device,
	value: string | undefined
): void {
	const attributes =
		( select( 'core/block-editor' ) as any ).getBlockAttributes(
			clientId
		) || {};
	const changes: Record< string, unknown > = changesFor(
		attributes,
		spec,
		device,
		value
	);
	const neco = ( window as any ).neco;
	if (
		device !== 'base' &&
		! neco?.isValidNecoId?.( attributes.necoId ) &&
		neco?.generateNecoId
	) {
		// Device values are printed as rules for the block's stable class.
		changes.necoId = neco.generateNecoId();
	}
	( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
		clientId,
		changes
	);
}

interface Box {
	left: number;
	top: number;
	width: number;
	height: number;
}

function rectOf( node: Element, offset: { x: number; y: number } ): Box {
	const rect = node.getBoundingClientRect();
	return {
		left: rect.left + offset.x,
		top: rect.top + offset.y,
		width: rect.width,
		height: rect.height,
	};
}

/**
 * Position of a handle (centre) in the parent document.
 *
 * @param element Block element.
 * @param spec    Size spec.
 * @param offset  Canvas frame offset.
 * @param offset.x
 * @param offset.y
 */
function handlePosition(
	element: HTMLElement,
	spec: Spec,
	offset: { x: number; y: number }
): { x: number; y: number; area: Box } | null {
	const view = element.ownerDocument.defaultView;
	const target = targetOf( element, spec );
	if ( ! view || ! target ) {
		return null;
	}
	const box = rectOf( target, offset );
	const style = view.getComputedStyle( target );
	const px = ( property: string ) =>
		parseFloat( style.getPropertyValue( property ) ) || 0;
	switch ( spec.key ) {
		case 'paddingTop': {
			const size = px( 'padding-top' );
			return {
				x: box.left + box.width / 2,
				y: box.top + size,
				area: { ...box, height: size },
			};
		}
		case 'paddingBottom': {
			const size = px( 'padding-bottom' );
			return {
				x: box.left + box.width / 2,
				y: box.top + box.height - size,
				area: {
					...box,
					top: box.top + box.height - size,
					height: size,
				},
			};
		}
		case 'paddingLeft': {
			const size = px( 'padding-left' );
			return {
				x: box.left + size,
				y: box.top + box.height / 2,
				area: { ...box, width: size },
			};
		}
		case 'paddingRight': {
			const size = px( 'padding-right' );
			return {
				x: box.left + box.width - size,
				y: box.top + box.height / 2,
				area: {
					...box,
					left: box.left + box.width - size,
					width: size,
				},
			};
		}
		case 'marginTop': {
			const size = px( 'margin-top' );
			return {
				x: box.left + box.width * 0.3,
				y: box.top - size,
				area: { ...box, top: box.top - size, height: size },
			};
		}
		case 'marginBottom': {
			const size = px( 'margin-bottom' );
			return {
				x: box.left + box.width * 0.3,
				y: box.top + box.height + size,
				area: { ...box, top: box.top + box.height, height: size },
			};
		}
		case 'width':
			return {
				x: box.left + box.width,
				y: box.top + box.height * 0.7,
				area: { ...box, left: box.left + box.width - 1, width: 2 },
			};
		case 'height':
			return {
				x: box.left + box.width * 0.7,
				y: box.top + box.height,
				area: { ...box, top: box.top + box.height - 1, height: 2 },
			};
		case 'gap': {
			const children = Array.from( target.children ).filter(
				( child ) =>
					( child as HTMLElement ).offsetParent !== null &&
					! child.classList.contains( 'neco-container__handle' )
			);
			if ( children.length < 2 ) {
				return null;
			}
			const first = rectOf( children[ 0 ], offset );
			const second = rectOf( children[ 1 ], offset );
			if ( Math.abs( first.top - second.top ) > 4 ) {
				return null; // Stacked (mobile): no horizontal gap to drag.
			}
			const left = first.left + first.width;
			return {
				x: ( left + second.left ) / 2,
				y: box.top - 14,
				area: {
					left,
					top: box.top,
					width: Math.max( 0, second.left - left ),
					height: box.height,
				},
			};
		}
	}
	return null;
}

interface HandleProps {
	clientId: string;
	spec: Spec;
	device: Device;
	tokens: Token[];
	attributes: Record< string, any >;
	tick: number;
}

function Handle( {
	clientId,
	spec,
	device,
	tokens,
	attributes,
	tick,
}: HandleProps ) {
	const [ active, setActive ] = useState< string | null >( null );
	const drag = useRef< {
		start: number;
		size: number;
		last: { value: string; px: number } | null;
	} | null >( null );
	const element = blockElement( clientId );
	const { frame } = canvas();
	const frameRect = frame?.getBoundingClientRect();
	const offset = { x: frameRect?.left ?? 0, y: frameRect?.top ?? 0 };
	const position = element ? handlePosition( element, spec, offset ) : null;
	// eslint-disable-next-line @typescript-eslint/no-unused-expressions
	tick; // Re-render on every animation frame tick while the block is selected.
	if ( ! element || ! position ) {
		return null;
	}
	const stored = storedValue( attributes, spec, device );
	const own = device === 'base' || stored !== undefined;
	const label = sprintf(
		/* translators: 1: size name, 2: device */
		__( '%1$s（%2$s）', 'wp-neco' ),
		spec.label,
		DEVICE_LABEL[ device ]
	);
	const current = describe( stored, tokens ) || __( '未設定', 'wp-neco' );

	const onPointerDown = (
		event: React.PointerEvent< HTMLButtonElement >
	) => {
		event.preventDefault();
		event.stopPropagation();
		drag.current = {
			start: spec.axis === 'x' ? event.clientX : event.clientY,
			size: measure( element, spec ),
			last: null,
		};
		( event.target as HTMLElement ).setPointerCapture( event.pointerId );
		document.body.classList.add( 'neco-dragging' );
	};
	const onPointerMove = (
		event: React.PointerEvent< HTMLButtonElement >
	) => {
		if ( ! drag.current ) {
			return;
		}
		let delta =
			( ( spec.axis === 'x' ? event.clientX : event.clientY ) -
				drag.current.start ) *
			spec.sign;
		if ( spec.unit === '%' ) {
			const parent = targetOf( element, spec )?.parentElement;
			const width = parent?.getBoundingClientRect().width || 1;
			delta = ( delta / width ) * 100;
		}
		const next = snap( spec, drag.current.size + delta, tokens, {
			shift: event.shiftKey,
			alt: event.altKey,
		} );
		drag.current.last = next;
		preview( element, spec, next.px );
		setActive( describe( next.value, tokens ) );
	};
	const onPointerUp = () => {
		const last = drag.current?.last;
		drag.current = null;
		document.body.classList.remove( 'neco-dragging' );
		setActive( null );
		if ( last ) {
			commit( clientId, spec, device, last.value );
		}
		// Let the editor render the committed value, then drop the preview.
		window.requestAnimationFrame( () => preview( element, spec, null ) );
	};
	const onKeyDown = ( event: React.KeyboardEvent< HTMLButtonElement > ) => {
		const grow: Record< string, 1 | -1 > = {
			ArrowUp: 1,
			ArrowRight: 1,
			ArrowDown: -1,
			ArrowLeft: -1,
		};
		if ( event.key === 'Delete' || event.key === 'Backspace' ) {
			event.preventDefault();
			event.stopPropagation();
			commit( clientId, spec, device, undefined );
			return;
		}
		if ( ! ( event.key in grow ) ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		const next = step(
			spec,
			measure( element, spec ),
			grow[ event.key ],
			tokens,
			{ shift: event.shiftKey, alt: event.altKey }
		);
		commit( clientId, spec, device, next.value );
	};

	return (
		<>
			<div
				className={ `neco-drag__area is-${ spec.key }${
					active ? ' is-active' : ''
				}` }
				style={ {
					left: position.area.left,
					top: position.area.top,
					width: position.area.width,
					height: position.area.height,
				} }
				aria-hidden="true"
			/>
			<button
				type="button"
				className={ `neco-drag__handle is-axis-${ spec.axis } is-${
					spec.key
				}${ own ? '' : ' is-inherited' }` }
				style={ { left: position.x, top: position.y } }
				role="slider"
				aria-label={ label }
				aria-valuetext={ current }
				aria-valuenow={ Math.round( measure( element, spec ) ) }
				aria-valuemin={ spec.min }
				aria-valuemax={ spec.max }
				aria-orientation={
					spec.axis === 'x' ? 'horizontal' : 'vertical'
				}
				data-neco-size={ spec.key }
				onPointerDown={ onPointerDown }
				onPointerMove={ onPointerMove }
				onPointerUp={ onPointerUp }
				onPointerCancel={ onPointerUp }
				onKeyDown={ onKeyDown }
			>
				<span className="neco-drag__tip">
					{ active ?? `${ spec.label }：${ current }` }
					{ device !== 'base' && (
						<span className="neco-drag__badge">
							{ own
								? sprintf(
										/* translators: %s: device */
										__( '%sで上書き', 'wp-neco' ),
										DEVICE_LABEL[ device ]
								  )
								: __( 'PCの値を継承', 'wp-neco' ) }
						</span>
					) }
				</span>
			</button>
		</>
	);
}

interface OverlayProps {
	clientId: string;
	specs: Spec[];
	attributes: Record< string, any >;
}

/** Handles for the selected block, drawn above the canvas and kept in place every frame. */
export function DragOverlay( { clientId, specs, attributes }: OverlayProps ) {
	const device = useDevice();
	const [ rawTokens ] = useSettings( 'spacing.spacingSizes' ) as [
		any[] | undefined,
	];
	const [ tokens, setTokens ] = useState< Token[] >( [] );
	const [ tick, setTick ] = useState( 0 );
	const isTyping = useSelect(
		( s: any ) => s( 'core/block-editor' ).isTyping?.() ?? false,
		[]
	);

	useEffect( () => {
		setTokens( measureTokens( canvas().doc, rawTokens ) );
	}, [ rawTokens, device ] );

	useEffect( () => {
		let frame = 0;
		let last = '';
		const loop = () => {
			const element = blockElement( clientId );
			const rect = element?.getBoundingClientRect();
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

	if ( isTyping || ! specs.length ) {
		return null;
	}
	// Keep the handles inside the canvas area so they never cover the toolbars or sidebar.
	const frameRect = canvas().frame?.getBoundingClientRect();
	const clip = frameRect
		? `inset(${ Math.max( 0, frameRect.top ) }px ${ Math.max(
				0,
				window.innerWidth - frameRect.right
		  ) }px ${ Math.max(
				0,
				window.innerHeight - frameRect.bottom
		  ) }px ${ Math.max( 0, frameRect.left ) }px)`
		: undefined;
	return createPortal(
		<div
			className="neco-drag"
			data-client-id={ clientId }
			data-tick={ tick }
			style={ { clipPath: clip } }
		>
			{ specs.map( ( spec ) => (
				<Handle
					key={ spec.key }
					clientId={ clientId }
					spec={ spec }
					device={ device }
					tokens={ tokens }
					attributes={ attributes }
					tick={ tick }
				/>
			) ) }
		</div>,
		document.body
	);
}
