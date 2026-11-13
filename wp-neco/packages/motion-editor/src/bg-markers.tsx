/**
 * Background markers of a scroll scene in the timeline (design §8.5 M-2): each background of
 * the scene is a marker at its switch position (scroll %). Drag a marker (or use the arrow keys,
 * Shift for 10) to move it; the change is one undo step. The canvas shows the background that
 * is active at the preview position.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useRef, useState } from '@wordpress/element';
import { dispatch, useSelect } from '@wordpress/data';

interface SceneBackground {
	start: number;
	[ key: string ]: unknown;
}

function canvasScene( clientId: string ): HTMLElement | null {
	const frame = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	const doc = frame?.contentDocument || document;
	return doc.getElementById( `block-${ clientId }` );
}

/**
 * Index of the background shown at a scroll percent.
 *
 * @param list    Backgrounds.
 * @param percent Scroll percent.
 */
export function activeBackground(
	list: SceneBackground[],
	percent: number
): number {
	let index = 0;
	list.forEach( ( bg, i ) => {
		if ( ( Number( bg.start ) || 0 ) <= percent + 1e-6 ) {
			index = i;
		}
	} );
	return index;
}

export function BackgroundMarkers( {
	sceneId,
	progress,
}: {
	sceneId: string;
	progress: number;
} ) {
	const backgrounds = useSelect(
		( s: any ) =>
			( s( 'core/block-editor' ).getBlockAttributes( sceneId )
				?.backgrounds || [] ) as SceneBackground[],
		[ sceneId ]
	);
	const row = useRef< HTMLDivElement | null >( null );
	const [ live, setLive ] = useState< {
		index: number;
		start: number;
	} | null >( null );

	const write = ( index: number, start: number ) => {
		const next = backgrounds.map( ( bg, i ) =>
			i === index ? { ...bg, start } : bg
		);
		next.sort(
			( a, b ) => ( Number( a.start ) || 0 ) - ( Number( b.start ) || 0 )
		);
		( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
			sceneId,
			{ backgrounds: next }
		);
	};

	// Show the background of the preview position in the canvas.
	useEffect( () => {
		const scene = canvasScene( sceneId );
		if ( ! scene ) {
			return;
		}
		const index = activeBackground( backgrounds, progress * 100 );
		scene
			.querySelectorAll< HTMLElement >( '.neco-scene__bg' )
			.forEach( ( node, i ) =>
				node.classList.toggle( 'is-active', i === index )
			);
		scene.style.setProperty( '--neco-scene-progress', String( progress ) );
	}, [ backgrounds, progress, sceneId ] );

	if ( backgrounds.length < 2 ) {
		return (
			<p className="neco-tl__bg-empty">
				{ __(
					'背景の切替：シーンのブロック設定「背景」で2つ以上の背景を追加すると、ここに切替位置のマーカーが出ます。',
					'wp-neco'
				) }
			</p>
		);
	}

	const percentAt = ( clientX: number ) => {
		const rect = row.current?.getBoundingClientRect();
		if ( ! rect ) {
			return 0;
		}
		return Math.round(
			Math.min(
				100,
				Math.max( 0, ( ( clientX - rect.left ) / rect.width ) * 100 )
			)
		);
	};

	return (
		<div
			className="neco-tl__bgs"
			ref={ row }
			aria-label={ __( '背景の切替位置', 'wp-neco' ) }
		>
			<span className="neco-tl__bgs-label">
				{ __( '背景', 'wp-neco' ) }
			</span>
			{ backgrounds.map( ( bg, index ) => {
				const start =
					live?.index === index
						? live.start
						: Number( bg.start ) || 0;
				return (
					<button
						type="button"
						key={ index }
						className="neco-tl__bg-marker"
						style={ { left: `${ start }%` } }
						aria-label={ sprintf(
							/* translators: 1: background number, 2: percent */
							__( '背景 %1$d：%2$d%% で切替', 'wp-neco' ),
							index + 1,
							start
						) }
						onPointerDown={ ( event ) => {
							event.preventDefault();
							( event.target as HTMLElement ).setPointerCapture(
								event.pointerId
							);
							setLive( { index, start } );
						} }
						onPointerMove={ ( event ) => {
							if ( live?.index === index ) {
								setLive( {
									index,
									start: percentAt( event.clientX ),
								} );
							}
						} }
						onPointerUp={ () => {
							if ( live?.index === index ) {
								write( index, live.start );
							}
							setLive( null );
						} }
						onKeyDown={ ( event ) => {
							const step = event.shiftKey ? 10 : 1;
							const delta =
								{ ArrowLeft: -step, ArrowRight: step }[
									event.key as 'ArrowLeft' | 'ArrowRight'
								] ?? 0;
							if ( delta ) {
								event.preventDefault();
								write(
									index,
									Math.min(
										100,
										Math.max( 0, start + delta )
									)
								);
							}
						} }
					>
						<span>{ index + 1 }</span>
					</button>
				);
			} ) }
		</div>
	);
}
