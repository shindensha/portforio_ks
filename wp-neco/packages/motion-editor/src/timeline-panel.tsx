/**
 * タイムライン (design §7.2.6, D-17): a panel docked at the bottom of the editor.
 *
 * Scope follows the selection: a hero slide (time, F06), a scroll scene (scroll %), or the page
 * (time, F01 page entrance). Each track is the entrance effect of one block; drag the bar to
 * move it, its edges to change start / end, or place it "直前と同時" / "直前の後". Numbers can be
 * typed too. The canvas stays still; "再生" previews the order. All changes of one action are
 * written in one update (one undo step); the Motion panel edits the same attribute.
 *
 * The panel is portaled to <body> and the editor is shortened with a CSS variable, so it does
 * not depend on the editor's inner layout.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	createPortal,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { dispatch, select, useSelect } from '@wordpress/data';
import {
	Button,
	Notice,
	RangeControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import {
	drag,
	format,
	keyOf,
	resolve,
	rulerMax,
	snapValue,
	LIMITS,
	type Scope,
	type TimelineValue,
	type Track,
} from './timeline-model';
import { effectById, getItem, setItem, type FxAttr } from './fx';
import { previewReveal } from './preview';
import {
	createScrub,
	sceneLocal,
	type Scrubber,
} from '../../motion/src/scrub';
import { BackgroundMarkers } from './bg-markers';

const HEIGHT = 280;
const listeners = new Set< ( open: boolean ) => void >();
let isOpen = false;

export function toggleTimeline( open = ! isOpen ): void {
	isOpen = open;
	listeners.forEach( ( listener ) => listener( open ) );
}

function useOpen(): boolean {
	const [ open, setOpen ] = useState( isOpen );
	useEffect( () => {
		listeners.add( setOpen );
		return () => {
			listeners.delete( setOpen );
		};
	}, [] );
	return open;
}

interface ScopeInfo {
	scope: Scope;
	root: string | null; // clientId of the slide / scene, null for the page
	label: string;
}

const editor = () => select( 'core/block-editor' ) as any;

/** Scope of the selected block: the closest hero slide or scroll scene, else the page. */
function scopeOf( clientId: string | null ): ScopeInfo {
	if ( clientId ) {
		const chain = [
			clientId,
			...editor().getBlockParents( clientId, true ),
		];
		for ( const id of chain ) {
			const name = editor().getBlockName( id );
			if ( name === 'neco/hero-slide' ) {
				return {
					scope: 'hero',
					root: id,
					label: __( 'ヒーローのスライド', 'wp-neco' ),
				};
			}
			if ( name === 'neco/scroll-scene' ) {
				return {
					scope: 'scene',
					root: id,
					label: __( 'スクロールシーン', 'wp-neco' ),
				};
			}
		}
	}
	return {
		scope: 'page',
		root: null,
		label: __( 'ページの登場（F01）', 'wp-neco' ),
	};
}

/** Blocks that belong to a scope (descendants of the root, outside nested scopes). */
function blocksIn( info: ScopeInfo ): any[] {
	const out: any[] = [];
	const walk = ( blocks: any[] ) => {
		for ( const block of blocks ) {
			const nested =
				block.name === 'neco/hero-slide' ||
				block.name === 'neco/scroll-scene';
			if ( info.scope === 'page' && nested ) {
				continue;
			}
			out.push( block );
			walk( block.innerBlocks || [] );
		}
	};
	walk( info.root ? editor().getBlocks( info.root ) : editor().getBlocks() );
	return out;
}

function tracksIn( info: ScopeInfo ): Array< Track & { clientId: string } > {
	return blocksIn( info )
		.map( ( block ) => {
			const fx = block.attributes?.necoFx as FxAttr | undefined;
			const item = getItem( fx, 'reveal' );
			const neco = block.attributes?.necoId;
			if (
				! item?.timeline ||
				item.timeline.scope !== info.scope ||
				! neco
			) {
				return null;
			}
			const title =
				( select( 'core/blocks' ) as any ).getBlockType( block.name )
					?.title || block.name;
			return {
				key: keyOf( neco, item.id ),
				necoId: neco,
				fxId: item.id,
				clientId: block.clientId,
				label: `${ title }（${
					effectById( item.effect )?.label || item.effect
				}）`,
				timeline: item.timeline as TimelineValue,
			};
		} )
		.filter( Boolean ) as Array< Track & { clientId: string } >;
}

/** Write timelines of several blocks in one update (one undo step). */
function writeAll(
	changes: Array< { clientId: string; timeline: TimelineValue | null } >
): void {
	if ( ! changes.length ) {
		return;
	}
	const attributes: Record< string, any > = {};
	for ( const { clientId, timeline } of changes ) {
		const fx = editor().getBlockAttributes( clientId )?.necoFx as
			| FxAttr
			| undefined;
		const item = getItem( fx, 'reveal' );
		if ( ! item ) {
			continue;
		}
		const { id: _id, ...rest } = item;
		void _id;
		const nextItem = { ...rest } as any;
		if ( timeline ) {
			nextItem.timeline = timeline;
			nextItem.trigger = timeline.scope === 'page' ? 'load' : 'inview';
		} else {
			delete nextItem.timeline;
			nextItem.trigger = 'inview';
		}
		attributes[ clientId ] = { necoFx: setItem( fx, 'reveal', nextItem ) };
	}
	( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
		Object.keys( attributes ),
		attributes,
		{ uniqueByBlock: true }
	);
}

/** Apply a change to one track, re-resolve the timeline and write every track that moved. */
function commit(
	tracks: Array< Track & { clientId: string } >,
	key: string,
	value: TimelineValue | null
): void {
	const next = tracks
		.filter( ( track ) => value || track.key !== key )
		.map( ( track ) =>
			track.key === key && value ? { ...track, timeline: value } : track
		);
	const { tracks: resolved } = resolve( next );
	const changes: Array< {
		clientId: string;
		timeline: TimelineValue | null;
	} > = [];
	resolved.forEach( ( track ) => {
		const before = tracks.find( ( t ) => t.key === track.key );
		if (
			! before ||
			JSON.stringify( before.timeline ) !==
				JSON.stringify( track.timeline )
		) {
			changes.push( {
				clientId: ( track as any ).clientId,
				timeline: track.timeline,
			} );
		}
	} );
	if ( ! value ) {
		const removed = tracks.find( ( t ) => t.key === key );
		if ( removed ) {
			changes.push( { clientId: removed.clientId, timeline: null } );
		}
	}
	writeAll( changes );
}

function Row( {
	track,
	previous,
	max,
	unit,
	onChange,
	onRemove,
	problem,
}: {
	track: Track & { clientId: string };
	previous: ( Track & { clientId: string } ) | null;
	max: number;
	unit: 'ms' | 's';
	onChange: ( value: TimelineValue ) => void;
	onRemove: () => void;
	problem?: string;
} ) {
	const value = track.timeline;
	const bar = useRef< HTMLDivElement | null >( null );
	const dragState = useRef< {
		part: 'move' | 'start' | 'end';
		x: number;
		width: number;
	} | null >( null );
	const [ live, setLive ] = useState< TimelineValue | null >( null );
	const shown = live || value;

	const down =
		( part: 'move' | 'start' | 'end' ) => ( event: React.PointerEvent ) => {
			event.preventDefault();
			event.stopPropagation();
			const width =
				bar.current?.parentElement?.getBoundingClientRect().width || 1;
			dragState.current = { part, x: event.clientX, width };
			( event.target as HTMLElement ).setPointerCapture(
				event.pointerId
			);
		};
	const move = ( event: React.PointerEvent ) => {
		const state = dragState.current;
		if ( ! state ) {
			return;
		}
		const delta = snapValue(
			( ( event.clientX - state.x ) / state.width ) * max,
			value.scope,
			event.shiftKey
		);
		setLive( drag( value, state.part, delta ) );
	};
	const up = () => {
		dragState.current = null;
		if ( live ) {
			onChange( live );
		}
		setLive( null );
	};
	const key = ( event: React.KeyboardEvent ) => {
		const step = LIMITS[ value.scope ].step * ( event.shiftKey ? 10 : 1 );
		const map: Record< string, number > = {
			ArrowLeft: -step,
			ArrowRight: step,
		};
		if ( event.key in map ) {
			event.preventDefault();
			onChange(
				drag( value, event.altKey ? 'end' : 'move', map[ event.key ] )
			);
		}
	};
	const pct = ( n: number ) => `${ ( n / max ) * 100 }%`;

	return (
		<div
			className={ `neco-tl__row${ problem ? ' has-problem' : '' }` }
			data-client-id={ track.clientId }
		>
			<button
				type="button"
				className="neco-tl__label"
				onClick={ () =>
					( dispatch( 'core/block-editor' ) as any ).selectBlock(
						track.clientId
					)
				}
				title={ problem || track.label }
			>
				{ track.label }
			</button>
			<div className="neco-tl__lane">
				<div
					ref={ bar }
					className="neco-tl__bar"
					style={ {
						left: pct( shown.start ),
						width: pct( shown.end - shown.start ),
					} }
					role="slider"
					tabIndex={ 0 }
					aria-label={ sprintf(
						/* translators: 1: track label, 2: start, 3: end */
						__(
							'%1$s：%2$s から %3$s（矢印で移動、Alt+矢印で長さ）',
							'wp-neco'
						),
						track.label,
						format( shown.start, value.scope, unit ),
						format( shown.end, value.scope, unit )
					) }
					aria-valuemin={ 0 }
					aria-valuemax={ max }
					aria-valuenow={ shown.start }
					onPointerDown={ down( 'move' ) }
					onPointerMove={ move }
					onPointerUp={ up }
					onPointerCancel={ up }
					onKeyDown={ key }
				>
					<span
						className="neco-tl__edge is-start"
						onPointerDown={ down( 'start' ) }
						onPointerMove={ move }
						onPointerUp={ up }
					/>
					<span className="neco-tl__time">
						{ format( shown.start, value.scope, unit ) }–
						{ format( shown.end, value.scope, unit ) }
					</span>
					<span
						className="neco-tl__edge is-end"
						onPointerDown={ down( 'end' ) }
						onPointerMove={ move }
						onPointerUp={ up }
					/>
				</div>
			</div>
			<div className="neco-tl__fields">
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize={ false }
					size="compact"
					label={ __( '配置', 'wp-neco' ) }
					hideLabelFromVision
					value={ previous ? value.rel || 'none' : 'none' }
					disabled={ ! previous }
					options={ [
						{ value: 'none', label: __( '時間で指定', 'wp-neco' ) },
						{ value: 'with', label: __( '直前と同時', 'wp-neco' ) },
						{ value: 'after', label: __( '直前の後', 'wp-neco' ) },
					] }
					onChange={ ( rel: string ) =>
						onChange(
							rel === 'none' || ! previous
								? { ...value, rel: 'none', ref: undefined }
								: {
										...value,
										rel: rel as 'with' | 'after',
										ref: {
											block: previous.necoId,
											fx: previous.fxId,
										},
								  }
						)
					}
				/>
				<TextControl
					__nextHasNoMarginBottom
					label={ __( '開始', 'wp-neco' ) }
					hideLabelFromVision
					type="number"
					value={ String( value.start ) }
					onChange={ ( text: string ) => {
						const start = Math.max( 0, Number( text ) || 0 );
						onChange( {
							...value,
							start,
							end: Math.max(
								value.end,
								start + LIMITS[ value.scope ].min
							),
							rel: 'none',
							ref: undefined,
						} );
					} }
				/>
				<TextControl
					__nextHasNoMarginBottom
					label={ __( '終了', 'wp-neco' ) }
					hideLabelFromVision
					type="number"
					value={ String( value.end ) }
					onChange={ ( text: string ) =>
						onChange( {
							...value,
							end: Math.max(
								value.start + LIMITS[ value.scope ].min,
								Number( text ) || 0
							),
						} )
					}
				/>
				{ value.scope === 'scene' && (
					<>
						<SelectControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize={ false }
							size="compact"
							label={ __( '動き方', 'wp-neco' ) }
							hideLabelFromVision
							value={ value.mode === 'time' ? 'time' : 'scrub' }
							options={ [
								{
									value: 'scrub',
									label: __(
										'スクロール連動（戻すと逆再生）',
										'wp-neco'
									),
								},
								{
									value: 'time',
									label: __( '時間で再生', 'wp-neco' ),
								},
							] }
							onChange={ ( mode: string ) =>
								onChange( {
									...value,
									mode: mode === 'time' ? 'time' : 'scrub',
								} )
							}
						/>
						<TextControl
							__nextHasNoMarginBottom
							label={ __( '退出（%）', 'wp-neco' ) }
							hideLabelFromVision
							type="number"
							placeholder={ __( '退出なし', 'wp-neco' ) }
							value={
								typeof value.out === 'number'
									? String( value.out )
									: ''
							}
							onChange={ ( text: string ) =>
								onChange( {
									...value,
									out:
										text === ''
											? null
											: Math.min(
													100,
													Math.max(
														value.end,
														Number( text ) || 0
													)
											  ),
								} )
							}
						/>
					</>
				) }
				<Button
					size="small"
					icon="no-alt"
					label={ __( 'タイムラインから外す', 'wp-neco' ) }
					onClick={ onRemove }
				/>
			</div>
		</div>
	);
}

function Panel() {
	const selected = useSelect(
		( s: any ) =>
			s( 'core/block-editor' ).getSelectedBlockClientId() as
				| string
				| null,
		[]
	);
	// Re-read tracks whenever blocks change.
	const blocksVersion = useSelect(
		( s: any ) => s( 'core/block-editor' ).getBlocks(),
		[]
	);
	const [ pinned, setPinned ] = useState< ScopeInfo | null >( null );
	const info = pinned || scopeOf( selected );
	const tracks = useMemo(
		() => tracksIn( info ),
		[ info.root, info.scope, blocksVersion ]
	); // eslint-disable-line react-hooks/exhaustive-deps
	const { problems } = useMemo( () => resolve( tracks ), [ tracks ] );
	const [ unit, setUnit ] = useState< 'ms' | 's' >( 's' );
	const [ progress, setProgress ] = useState( 0 );
	const [ playing, setPlaying ] = useState( false );
	const max = rulerMax( tracks, info.scope );

	const addSelected = () => {
		if ( ! selected ) {
			return;
		}
		const attrs = editor().getBlockAttributes( selected ) || {};
		const neco = ( window as any ).neco;
		const necoId = neco?.isValidNecoId?.( attrs.necoId )
			? attrs.necoId
			: neco?.generateNecoId?.();
		const fx = attrs.necoFx as FxAttr | undefined;
		const item = getItem( fx, 'reveal' );
		const lastEnd = Math.max( 0, ...tracks.map( ( t ) => t.timeline.end ) );
		const length = info.scope === 'scene' ? 20 : 800;
		const start =
			info.scope === 'scene' ? Math.min( 90, lastEnd ) : lastEnd;
		const timeline: TimelineValue = {
			scope: info.scope,
			start,
			end: Math.min( LIMITS[ info.scope ].max, start + length ),
		};
		const base = item
			? ( ( { id: _i, ...rest } ) => rest )( item )
			: { effect: 'reveal.fade-up', params: {} };
		( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
			selected,
			{
				necoId,
				necoFx: setItem( fx, 'reveal', {
					...base,
					trigger: info.scope === 'page' ? 'load' : 'inview',
					timeline,
				} as any ),
			}
		);
	};

	const play = () => {
		if ( info.scope === 'scene' ) {
			return;
		}
		setPlaying( true );
		tracks.forEach( ( track ) =>
			previewReveal( track.clientId, track.timeline.end )
		);
		const total = Math.max( 0, ...tracks.map( ( t ) => t.timeline.end ) );
		const started = performance.now();
		const tick = () => {
			const elapsed = performance.now() - started;
			setProgress( Math.min( 1, elapsed / max ) );
			if ( elapsed < total ) {
				window.requestAnimationFrame( tick );
			} else {
				setPlaying( false );
			}
		};
		window.requestAnimationFrame( tick );
	};

	// Scene preview: entrances at the chosen scroll position (scrubbed like the public page).
	const scrubbers = useRef( new Map< string, Scrubber | null >() );
	useEffect( () => {
		const map = scrubbers.current;
		if ( info.scope !== 'scene' || progress <= 0 ) {
			map.forEach( ( s ) => s?.destroy() );
			map.clear();
			if ( info.scope === 'scene' ) {
				const frame = document.querySelector< HTMLIFrameElement >(
					'iframe[name="editor-canvas"]'
				);
				const doc = frame?.contentDocument || document;
				tracks.forEach( ( track ) =>
					doc
						.getElementById( `block-${ track.clientId }` )
						?.classList.remove( 'is-neco-armed', 'is-neco-in' )
				);
			}
			return;
		}
		const frame = document.querySelector< HTMLIFrameElement >(
			'iframe[name="editor-canvas"]'
		);
		const doc = frame?.contentDocument || document;
		tracks.forEach( ( track ) => {
			const el = doc.getElementById( `block-${ track.clientId }` );
			if ( ! el ) {
				return;
			}
			const tl = {
				start: track.timeline.start,
				end: track.timeline.end,
				mode: track.timeline.mode === 'time' ? 'time' : 'scrub',
				out:
					typeof track.timeline.out === 'number'
						? track.timeline.out
						: null,
			} as const;
			const local = sceneLocal( progress * 100, tl );
			if ( tl.mode === 'scrub' ) {
				if ( ! map.has( track.key ) ) {
					map.set( track.key, createScrub( el ) );
				}
				const scrub = map.get( track.key );
				if ( scrub ) {
					scrub.set( local );
					return;
				}
			}
			const on = local > 0;
			el.classList.toggle( 'is-neco-armed', ! on );
			el.classList.toggle( 'is-neco-in', on );
		} );
	}, [ progress, tracks, info.scope ] );
	useEffect(
		() => () => {
			scrubbers.current.forEach( ( s ) => s?.destroy() );
			scrubbers.current.clear();
		},
		[ tracks ]
	);

	const problemText = ( key: string ) => {
		const found = problems.find( ( p ) => p.key === key );
		if ( ! found ) {
			return undefined;
		}
		return found.kind === 'cycle'
			? __( '参照が循環しています。時間で指定してください。', 'wp-neco' )
			: __( '参照先の演出が見つかりません。', 'wp-neco' );
	};

	return (
		<section
			className="neco-tl"
			style={ { height: HEIGHT } }
			aria-label={ __( 'タイムライン', 'wp-neco' ) }
		>
			<header className="neco-tl__head">
				<strong>{ __( 'タイムライン', 'wp-neco' ) }</strong>
				<span className="neco-tl__scope">{ info.label }</span>
				<Button
					size="compact"
					variant={ pinned ? 'primary' : 'tertiary' }
					onClick={ () => setPinned( pinned ? null : info ) }
				>
					{ pinned
						? __( '固定を解除', 'wp-neco' )
						: __( 'この範囲に固定', 'wp-neco' ) }
				</Button>
				<Button
					size="compact"
					variant="secondary"
					disabled={ ! selected }
					onClick={ addSelected }
				>
					{ __( '選択中のブロックを追加', 'wp-neco' ) }
				</Button>
				{ info.scope !== 'scene' ? (
					<>
						<Button
							size="compact"
							variant="primary"
							disabled={ ! tracks.length || playing }
							onClick={ play }
						>
							{ __( '再生', 'wp-neco' ) }
						</Button>
						<SelectControl
							__nextHasNoMarginBottom
							size="compact"
							label={ __( '単位', 'wp-neco' ) }
							hideLabelFromVision
							value={ unit }
							options={ [
								{ value: 's', label: __( '秒', 'wp-neco' ) },
								{
									value: 'ms',
									label: __( 'ミリ秒', 'wp-neco' ),
								},
							] }
							onChange={ ( value: string ) =>
								setUnit( value as 'ms' | 's' )
							}
						/>
					</>
				) : (
					<div className="neco-tl__scrub">
						<RangeControl
							__nextHasNoMarginBottom
							label={ __( 'プレビュー位置（%）', 'wp-neco' ) }
							min={ 0 }
							max={ 100 }
							value={ Math.round( progress * 100 ) }
							onChange={ ( value?: number ) =>
								setProgress( ( value ?? 0 ) / 100 )
							}
						/>
					</div>
				) }
				<Button
					size="small"
					icon="no-alt"
					label={ __( 'タイムラインを閉じる', 'wp-neco' ) }
					onClick={ () => toggleTimeline( false ) }
				/>
			</header>
			{ problems.length > 0 && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'参照切れ・循環のある演出があります。保存前に直してください。',
						'wp-neco'
					) }
				</Notice>
			) }
			<div className="neco-tl__ruler" aria-hidden="true">
				{ Array.from( { length: 11 }, ( _, i ) => (
					<span key={ i } style={ { left: `${ i * 10 }%` } }>
						{ format( ( max * i ) / 10, info.scope, unit ) }
					</span>
				) ) }
				<i
					className="neco-tl__playhead"
					style={ { left: `${ progress * 100 }%` } }
				/>
			</div>
			{ info.scope === 'scene' && info.root && (
				<BackgroundMarkers
					sceneId={ info.root }
					progress={ progress }
				/>
			) }
			<div className="neco-tl__rows">
				{ ! tracks.length && (
					<p className="neco-tl__empty">
						{ info.scope === 'scene'
							? __(
									'シーンの中のブロックを選び「選択中のブロックを追加」を押すと、スクロールの何%で登場するかを指定できます。',
									'wp-neco'
							  )
							: __(
									'ブロックを選び「選択中のブロックを追加」を押すと、登場の順番と時間を指定できます。',
									'wp-neco'
							  ) }
					</p>
				) }
				{ tracks.map( ( track, index ) => (
					<Row
						key={ track.key }
						track={ track }
						previous={ index > 0 ? tracks[ index - 1 ] : null }
						max={ max }
						unit={ unit }
						problem={ problemText( track.key ) }
						onChange={ ( value ) =>
							commit( tracks, track.key, value )
						}
						onRemove={ () => commit( tracks, track.key, null ) }
					/>
				) ) }
			</div>
		</section>
	);
}

/** Bottom dock: portaled to <body>; the editor is shortened while it is open. */
export function TimelineDock() {
	const open = useOpen();
	const [ host, setHost ] = useState< HTMLElement | null >( null );
	useEffect( () => {
		if ( ! open ) {
			return;
		}
		const node = document.createElement( 'div' );
		node.className = 'neco-tl-host';
		document.body.appendChild( node );
		document.body.classList.add( 'neco-timeline-open' );
		document.body.style.setProperty( '--neco-timeline-h', `${ HEIGHT }px` );
		const place = () => {
			const skeleton = document.querySelector(
				'.interface-interface-skeleton'
			);
			const left = skeleton ? skeleton.getBoundingClientRect().left : 0;
			node.style.left = `${ left }px`;
		};
		place();
		window.addEventListener( 'resize', place );
		setHost( node );
		return () => {
			window.removeEventListener( 'resize', place );
			document.body.classList.remove( 'neco-timeline-open' );
			document.body.style.removeProperty( '--neco-timeline-h' );
			node.remove();
			setHost( null );
		};
	}, [ open ] );
	return host ? createPortal( <Panel />, host ) : null;
}
