/**
 * Ratio handles between grid columns (F10, design §7.1.5 / §7.8.1).
 * Drag with the pointer, or focus a handle and use the arrow keys (Shift: larger steps,
 * Alt: finer steps). The handles are absolutely positioned, so they never take a grid cell
 * and the DOM order of the content (= reading and focus order) is unchanged.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useRef, useState } from '@wordpress/element';
import { useRefEffect } from '@wordpress/compose';

interface Props {
	container: HTMLElement | null;
	ratios: number[];
	onChange: ( ratios: number[] ) => void;
	onPreview: ( ratios: number[] | null ) => void;
}

const MIN_SHARE = 0.1;

function round( value: number ): number {
	return Math.round( value * 100 ) / 100;
}

/**
 * Moves the boundary between column i and i + 1 so column i gets `share` of their total width.
 * @param ratios
 * @param i
 * @param share
 */
export function moveBoundary(
	ratios: number[],
	i: number,
	share: number
): number[] {
	const total = ratios[ i ] + ratios[ i + 1 ];
	const clamped = Math.min( 1 - MIN_SHARE, Math.max( MIN_SHARE, share ) );
	const next = [ ...ratios ];
	next[ i ] = round( total * clamped );
	next[ i + 1 ] = round( total - next[ i ] );
	return next;
}

function columnEdges( container: HTMLElement ): number[] {
	const view = container.ownerDocument.defaultView;
	if ( ! view ) {
		return [];
	}
	const style = view.getComputedStyle( container );
	const tracks = style.gridTemplateColumns
		.split( ' ' )
		.map( ( track ) => parseFloat( track ) )
		.filter( ( n ) => Number.isFinite( n ) );
	const gap = parseFloat( style.columnGap ) || 0;
	const padding = parseFloat( style.paddingLeft ) || 0;
	const edges: number[] = [];
	let x = padding;
	tracks.forEach( ( width, index ) => {
		x += width;
		if ( index < tracks.length - 1 ) {
			edges.push( x + gap / 2 );
			x += gap;
		}
	} );
	return edges;
}

export function RatioHandles( {
	container,
	ratios,
	onChange,
	onPreview,
}: Props ) {
	const [ edges, setEdges ] = useState< number[] >( [] );
	const drag = useRef< {
		index: number;
		startX: number;
		widths: [ number, number ];
	} | null >( null );
	const live = useRef< number[] | null >( null );

	useEffect( () => {
		if ( ! container ) {
			return;
		}
		const update = () => setEdges( columnEdges( container ) );
		update();
		const view = container.ownerDocument.defaultView as any;
		const observer = view?.ResizeObserver
			? new view.ResizeObserver( update )
			: null;
		observer?.observe( container );
		return () => observer?.disconnect();
	}, [ container, ratios ] );

	const trackWidths = (): number[] => {
		if ( ! container ) {
			return [];
		}
		const view = container.ownerDocument.defaultView;
		return ( view?.getComputedStyle( container ).gridTemplateColumns || '' )
			.split( ' ' )
			.map( ( track ) => parseFloat( track ) )
			.filter( ( n ) => Number.isFinite( n ) );
	};

	const onPointerDown =
		( index: number ) =>
		( event: React.PointerEvent< HTMLDivElement > ) => {
			event.preventDefault();
			event.stopPropagation();
			const widths = trackWidths();
			drag.current = {
				index,
				startX: event.clientX,
				widths: [ widths[ index ], widths[ index + 1 ] ],
			};
			( event.target as HTMLElement ).setPointerCapture(
				event.pointerId
			);
		};

	const onPointerMove = ( event: React.PointerEvent< HTMLDivElement > ) => {
		if ( ! drag.current ) {
			return;
		}
		const { index, startX, widths } = drag.current;
		const pair = widths[ 0 ] + widths[ 1 ];
		const share = ( widths[ 0 ] + ( event.clientX - startX ) ) / pair;
		live.current = moveBoundary( ratios, index, share );
		onPreview( live.current );
	};

	const onPointerUp = () => {
		if ( drag.current && live.current ) {
			onChange( live.current );
		}
		drag.current = null;
		live.current = null;
		onPreview( null );
	};

	// Keys are handled with a native listener on the handle: the editor's own arrow-key
	// navigation listens natively on an ancestor and would otherwise run first and move focus.
	const latest = useRef( { ratios, onChange } );
	latest.current = { ratios, onChange };
	const keyRef = useRefEffect( ( node: HTMLElement ) => {
		const handler = ( event: KeyboardEvent ) => {
			const index = Number( node.dataset.index );
			const { ratios: current, onChange: commit } = latest.current;
			const directions: Record< string, number > = {
				ArrowLeft: -1,
				ArrowRight: 1,
				ArrowDown: -1,
				ArrowUp: 1,
			};
			if ( event.key === 'Home' || event.key === 'End' ) {
				event.preventDefault();
				event.stopPropagation();
				commit(
					moveBoundary(
						current,
						index,
						event.key === 'Home' ? MIN_SHARE : 1 - MIN_SHARE
					)
				);
				return;
			}
			if ( ! ( event.key in directions ) ) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			let step = 0.05;
			if ( event.shiftKey ) {
				step = 0.1;
			} else if ( event.altKey ) {
				step = 0.01;
			}
			const share =
				current[ index ] / ( current[ index ] + current[ index + 1 ] );
			commit(
				moveBoundary(
					current,
					index,
					share + directions[ event.key ] * step
				)
			);
		};
		node.addEventListener( 'keydown', handler );
		return () => node.removeEventListener( 'keydown', handler );
	}, [] );

	if ( ! container || ratios.length < 2 ) {
		return null;
	}

	return (
		<>
			{ edges.slice( 0, ratios.length - 1 ).map( ( left, index ) => {
				const share = Math.round(
					( ratios[ index ] /
						( ratios[ index ] + ratios[ index + 1 ] ) ) *
						100
				);
				return (
					<div
						key={ index }
						className="neco-container__handle"
						style={ { left: `${ left }px` } }
						role="separator"
						aria-orientation="vertical"
						aria-valuemin={ MIN_SHARE * 100 }
						aria-valuemax={ ( 1 - MIN_SHARE ) * 100 }
						aria-valuenow={ share }
						aria-label={ sprintf(
							/* translators: 1, 2: column numbers */
							__(
								'列%1$dと列%2$dの境目（左の列の割合）',
								'wp-neco'
							),
							index + 1,
							index + 2
						) }
						tabIndex={ 0 }
						contentEditable={ false }
						onPointerDown={ onPointerDown( index ) }
						onPointerMove={ onPointerMove }
						onPointerUp={ onPointerUp }
						onPointerCancel={ onPointerUp }
						ref={ keyRef }
						data-index={ index }
					>
						<span className="neco-container__handle-label">
							{ `${ share }:${ 100 - share }` }
						</span>
					</div>
				);
			} ) }
		</>
	);
}
