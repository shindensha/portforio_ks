/**
 * Timeline of シーンスタジオ: the scroll position (0…100 %) as the play head, one bar per
 * layer (from its entrance to the end of its exit) and the background switch points.
 * Bars and markers can be dragged; the arrow keys move a focused marker by 1 % (Shift: 5 %).
 */
import { __, sprintf } from '@wordpress/i18n';
import { useRef } from '@wordpress/element';
import type { Layer, Motion, Scene } from './model';

const LABEL: Record< string, string > = {
	heading: '見出し',
	text: '文章',
	image: '画像',
	button: 'ボタン',
	video: '動画',
};

export function layerLabel( layer: Layer ): string {
	const text = String( layer.text || layer.alt || '' )
		.replace( /\s+/g, ' ' )
		.trim();
	return (
		layer.name ||
		`${ LABEL[ layer.type ] }${ text ? `：${ text.slice( 0, 14 ) }` : '' }`
	);
}

interface Props {
	scene: Scene;
	title?: string;
	p: number;
	selected: string | null;
	onSeek: ( p: number ) => void;
	onSelect: ( id: string ) => void;
	onDragStart: () => void;
	onLayer: ( id: string, patch: Partial< Layer > ) => void;
	onBackgroundStart: ( index: number, start: number ) => void;
}

const clamp = ( v: number ) => Math.round( Math.min( 100, Math.max( 0, v ) ) );

/**
 * Where a layer's bar starts and ends.
 *
 * @param layer Layer.
 */
export function span( layer: Layer ): [ number, number ] {
	const from = layer.in ? layer.in.at : 0;
	const to = layer.out ? Math.min( 100, layer.out.at + layer.out.dur ) : 100;
	return [ from, Math.max( from, to ) ];
}

export function Timeline( props: Props ) {
	const { scene, p, selected, onSeek, onSelect, onDragStart, onLayer } =
		props;
	const track = useRef< HTMLDivElement >( null );
	const drag = useRef< {
		kind: 'seek' | 'bar' | 'start' | 'end' | 'bg';
		id?: string;
		index?: number;
		x: number;
		in: Motion | null;
		out: Motion | null;
		start?: number;
	} | null >( null );

	const percentAt = ( clientX: number ) => {
		const rect = track.current?.getBoundingClientRect();
		return rect ? ( ( clientX - rect.left ) / rect.width ) * 100 : 0;
	};
	const begin = (
		event: React.PointerEvent,
		kind: 'seek' | 'bar' | 'start' | 'end' | 'bg',
		layer?: Layer,
		index?: number
	) => {
		if ( event.button !== 0 ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		( event.currentTarget as HTMLElement ).setPointerCapture?.(
			event.pointerId
		);
		if ( kind !== 'seek' ) {
			onDragStart();
		}
		if ( layer ) {
			onSelect( layer.id );
		}
		drag.current = {
			kind,
			id: layer?.id,
			index,
			x: event.clientX,
			in: layer?.in ? { ...layer.in } : null,
			out: layer?.out ? { ...layer.out } : null,
			start:
				index !== undefined
					? scene.backgrounds[ index ]?.start
					: undefined,
		};
		if ( kind === 'seek' ) {
			onSeek( clamp( percentAt( event.clientX ) ) );
		}
	};
	const move = ( event: React.PointerEvent ) => {
		const d = drag.current;
		if ( ! d ) {
			return;
		}
		if ( d.kind === 'seek' ) {
			onSeek( clamp( percentAt( event.clientX ) ) );
			return;
		}
		const rect = track.current?.getBoundingClientRect();
		const delta = rect
			? Math.round( ( ( event.clientX - d.x ) / rect.width ) * 100 )
			: 0;
		if ( d.kind === 'bg' && d.index !== undefined ) {
			props.onBackgroundStart(
				d.index,
				clamp( ( d.start ?? 0 ) + delta )
			);
			return;
		}
		if ( ! d.id ) {
			return;
		}
		if ( d.kind === 'bar' ) {
			onLayer( d.id, {
				in: d.in ? { ...d.in, at: clamp( d.in.at + delta ) } : null,
				out: d.out ? { ...d.out, at: clamp( d.out.at + delta ) } : null,
			} );
		} else if ( d.kind === 'start' ) {
			const base = d.in || { effect: 'fade-up', at: 0, dur: 15 };
			onLayer( d.id, { in: { ...base, at: clamp( base.at + delta ) } } );
		} else if ( d.kind === 'end' ) {
			const base = d.out || { effect: 'fade', at: 100, dur: 10 };
			const end = clamp( base.at + base.dur + delta );
			onLayer( d.id, {
				out:
					end >= 100 && ! d.out
						? null
						: { ...base, at: Math.max( 0, end - base.dur ) },
			} );
		}
	};
	const end = () => {
		drag.current = null;
	};

	return (
		<div className="neco-studio-timeline">
			<div className="neco-studio-timeline__head">
				<span>
					{ __( 'タイムライン（スクロールの位置）', 'wp-neco' ) }
				</span>
				<span className="neco-studio-timeline__now">
					{ sprintf(
						/* translators: %d: scroll position percent */
						__( '%d%%', 'wp-neco' ),
						Math.round( p )
					) }
				</span>
			</div>
			<div className="neco-studio-timeline__body">
				<div className="neco-studio-timeline__names">
					<div className="neco-studio-timeline__name is-ruler">
						{ __( '位置', 'wp-neco' ) }
					</div>
					<div className="neco-studio-timeline__name is-bg">
						{ __( '背景', 'wp-neco' ) }
					</div>
					{ scene.layers.map( ( layer ) => (
						<button
							type="button"
							key={ layer.id }
							className={ `neco-studio-timeline__name${
								selected === layer.id ? ' is-selected' : ''
							}` }
							onClick={ () => onSelect( layer.id ) }
						>
							{ layerLabel( layer ) }
						</button>
					) ) }
				</div>
				<div
					className="neco-studio-timeline__tracks"
					ref={ track }
					onPointerMove={ move }
					onPointerUp={ end }
					onPointerCancel={ end }
				>
					<div
						className="neco-studio-timeline__ruler"
						role="slider"
						tabIndex={ 0 }
						aria-label={ __( '再生位置', 'wp-neco' ) }
						aria-valuemin={ 0 }
						aria-valuemax={ 100 }
						aria-valuenow={ Math.round( p ) }
						onPointerDown={ ( event ) => begin( event, 'seek' ) }
						onKeyDown={ ( event ) => {
							const step = event.shiftKey ? 5 : 1;
							if ( event.key === 'ArrowRight' ) {
								event.preventDefault();
								onSeek( clamp( p + step ) );
							} else if ( event.key === 'ArrowLeft' ) {
								event.preventDefault();
								onSeek( clamp( p - step ) );
							}
						} }
					>
						{ [ 0, 25, 50, 75, 100 ].map( ( tick ) => (
							<span
								key={ tick }
								className="neco-studio-timeline__tick"
								style={ { left: `${ tick }%` } }
							>
								{ tick }
							</span>
						) ) }
					</div>
					<div className="neco-studio-timeline__row is-bg">
						{ scene.backgrounds.map( ( bg, index ) => (
							<button
								type="button"
								key={ index }
								className="neco-studio-timeline__marker"
								style={ { left: `${ bg.start }%` } }
								aria-label={ sprintf(
									/* translators: 1: background number, 2: percent */
									__(
										'背景 %1$d の切り替え位置 %2$d%%',
										'wp-neco'
									),
									index + 1,
									bg.start
								) }
								onPointerDown={ ( event ) =>
									begin( event, 'bg', undefined, index )
								}
								onKeyDown={ ( event ) => {
									const step = event.shiftKey ? 5 : 1;
									if (
										event.key === 'ArrowRight' ||
										event.key === 'ArrowLeft'
									) {
										event.preventDefault();
										onDragStart();
										props.onBackgroundStart(
											index,
											clamp(
												bg.start +
													( event.key === 'ArrowRight'
														? step
														: -step )
											)
										);
									}
								} }
							/>
						) ) }
					</div>
					{ scene.layers.map( ( layer ) => {
						const [ from, to ] = span( layer );
						const inEnd = layer.in
							? Math.min( to, layer.in.at + layer.in.dur )
							: from;
						const outStart = layer.out ? layer.out.at : to;
						return (
							<div
								key={ layer.id }
								className={ `neco-studio-timeline__row${
									selected === layer.id ? ' is-selected' : ''
								}` }
							>
								{ /* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- pointer shortcut; the numbers are in the side panel. */ }
								<div
									className="neco-studio-timeline__bar"
									data-layer={ layer.id }
									style={ {
										left: `${ from }%`,
										width: `${ Math.max( 1, to - from ) }%`,
									} }
									onPointerDown={ ( event ) =>
										begin( event, 'bar', layer )
									}
								>
									<span
										className="neco-studio-timeline__in"
										style={ {
											width: `${
												( ( inEnd - from ) /
													Math.max( 1, to - from ) ) *
												100
											}%`,
										} }
									/>
									{ layer.out && (
										<span
											className="neco-studio-timeline__out"
											style={ {
												width: `${
													( ( to - outStart ) /
														Math.max(
															1,
															to - from
														) ) *
													100
												}%`,
											} }
										/>
									) }
									<span
										className="neco-studio-timeline__edge is-start"
										onPointerDown={ ( event ) =>
											begin( event, 'start', layer )
										}
									/>
									<span
										className="neco-studio-timeline__edge is-end"
										onPointerDown={ ( event ) =>
											begin( event, 'end', layer )
										}
									/>
								</div>
							</div>
						);
					} ) }
					<div
						className="neco-studio-timeline__playhead"
						style={ { left: `${ p }%` } }
					/>
				</div>
			</div>
		</div>
	);
}
