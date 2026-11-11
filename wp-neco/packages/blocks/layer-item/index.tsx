/**
 * WP-NECO レイヤー項目 (neco/layer-item). Drag the handle to move, the right edge to change the
 * width; arrow keys on the handle move by 1% (Shift: 5%).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { useRef } from '@wordpress/element';
import metadata from './block.json';
import { num } from '../shared/design';
import './style.css';

export function itemProps( a: any ) {
	return {
		style: {
			'--x': `${ num( a.x, 10, -50, 150 ) }%`,
			'--y': `${ num( a.y, 10, -50, 150 ) }%`,
			'--w': `${ num( a.w, 40, 1, 100 ) }%`,
			'--z': String( Math.round( num( a.z, 1, -99, 999 ) ) ),
		} as Record< string, string >,
	};
}

const round = ( v: number ) => Math.round( v * 10 ) / 10;

function Edit( { attributes: a, setAttributes, isSelected }: any ) {
	const ref = useRef< HTMLDivElement >( null );
	const blockProps = useBlockProps( { ...itemProps( a ), ref } );
	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		templateLock: false,
	} );

	const drag =
		( mode: 'move' | 'width' ) => ( event: React.PointerEvent ) => {
			const el = ref.current;
			const layer = el?.parentElement?.closest(
				'.wp-block-neco-layer'
			) as HTMLElement | null;
			if ( ! el || ! layer || event.button !== 0 ) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			const box = layer.getBoundingClientRect();
			const start = {
				x: event.clientX,
				y: event.clientY,
				ax: a.x,
				ay: a.y,
				aw: a.w,
			};
			const target = event.currentTarget as HTMLElement;
			target.setPointerCapture( event.pointerId );
			const move = ( e: PointerEvent ) => {
				const dx = ( ( e.clientX - start.x ) / box.width ) * 100;
				const dy = ( ( e.clientY - start.y ) / box.height ) * 100;
				if ( mode === 'move' ) {
					setAttributes( {
						x: round( num( start.ax + dx, 0, -50, 150 ) ),
						y: round( num( start.ay + dy, 0, -50, 150 ) ),
					} );
				} else {
					setAttributes( {
						w: round( num( start.aw + dx, 40, 1, 100 ) ),
					} );
				}
			};
			const up = () => {
				target.removeEventListener( 'pointermove', move );
				target.removeEventListener( 'pointerup', up );
				target.removeEventListener( 'pointercancel', up );
			};
			target.addEventListener( 'pointermove', move );
			target.addEventListener( 'pointerup', up );
			target.addEventListener( 'pointercancel', up );
		};
	const keys = ( event: React.KeyboardEvent ) => {
		const step = event.shiftKey ? 5 : 1;
		const map: Record< string, [ number, number ] > = {
			ArrowLeft: [ -step, 0 ],
			ArrowRight: [ step, 0 ],
			ArrowUp: [ 0, -step ],
			ArrowDown: [ 0, step ],
		};
		const delta = map[ event.key ];
		if ( ! delta ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		setAttributes( {
			x: round( num( a.x + delta[ 0 ], 0, -50, 150 ) ),
			y: round( num( a.y + delta[ 1 ], 0, -50, 150 ) ),
		} );
	};

	return (
		<>
			<BlockControls group="block">
				<ToolbarGroup>
					<ToolbarButton
						icon="arrow-up-alt"
						label={ __( '前面へ', 'wp-neco' ) }
						onClick={ () =>
							setAttributes( { z: Math.round( a.z ) + 1 } )
						}
					/>
					<ToolbarButton
						icon="arrow-down-alt"
						label={ __( '背面へ', 'wp-neco' ) }
						onClick={ () =>
							setAttributes( { z: Math.round( a.z ) - 1 } )
						}
					/>
				</ToolbarGroup>
			</BlockControls>
			<InspectorControls>
				<PanelBody title={ __( '位置と重なり', 'wp-neco' ) }>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '左からの位置（%）', 'wp-neco' ) }
						value={ a.x }
						min={ -50 }
						max={ 150 }
						step={ 0.5 }
						onChange={ ( x?: number ) =>
							setAttributes( { x: x ?? 0 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '上からの位置（%）', 'wp-neco' ) }
						value={ a.y }
						min={ -50 }
						max={ 150 }
						step={ 0.5 }
						onChange={ ( y?: number ) =>
							setAttributes( { y: y ?? 0 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '幅（%）', 'wp-neco' ) }
						value={ a.w }
						min={ 1 }
						max={ 100 }
						step={ 0.5 }
						onChange={ ( w?: number ) =>
							setAttributes( { w: w ?? 40 } )
						}
					/>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '重なり順（z）', 'wp-neco' ) }
						help={ __(
							'大きいほど手前。読み上げ順は一覧の並び順のままです。',
							'wp-neco'
						) }
						value={ a.z }
						min={ -99 }
						max={ 999 }
						onChange={ ( z?: number ) =>
							setAttributes( { z: z ?? 1 } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...innerBlocksProps }>
				{ innerBlocksProps.children }
				{ isSelected && (
					<>
						<button
							type="button"
							className="neco-layer-item__move"
							aria-label={ __(
								'移動（ドラッグ、または矢印キー）',
								'wp-neco'
							) }
							onPointerDown={ drag( 'move' ) }
							onKeyDown={ keys }
						>
							✥
						</button>
						<span
							className="neco-layer-item__width"
							role="presentation"
							onPointerDown={ drag( 'width' ) }
						/>
					</>
				) }
			</div>
		</>
	);
}

registerBlockType(
	metadata as any,
	{
		edit: Edit,
		save: ( { attributes }: any ) => (
			<div
				{ ...useInnerBlocksProps.save(
					useBlockProps.save( itemProps( attributes ) )
				) }
			/>
		),
	} as any
);
