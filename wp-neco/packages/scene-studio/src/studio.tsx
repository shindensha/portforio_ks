/**
 * シーンスタジオ — the editor of one scene: layers on the left, the stage in the middle with
 * the timeline under it, settings on the right. Saved through the REST API.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import { Button, Notice, Spinner, TextControl } from '@wordpress/components';
import {
	newId,
	newLayer,
	newSlide,
	newSlider,
	normalize,
	previewAspect,
	slideView,
	type Device,
	type Layer,
	type LayerType,
	type Scene,
} from './model';
import { Stage } from './stage';
import { Timeline, layerLabel } from './timeline';
import { LayerPanel, ScenePanel, SliderPanel } from './panels';

const ADD: Array< [ LayerType, string ] > = [
	[ 'heading', '見出し' ],
	[ 'text', '文章' ],
	[ 'image', '画像' ],
	[ 'button', 'ボタン' ],
	[ 'video', '動画' ],
];

const isTyping = ( target: EventTarget | null ) => {
	const el = target as HTMLElement | null;
	return Boolean(
		el &&
			( el.isContentEditable ||
				[ 'INPUT', 'TEXTAREA', 'SELECT' ].includes( el.tagName ) )
	);
};

export function Studio( { id, listUrl }: { id: number; listUrl?: string } ) {
	const [ scene, setScene ] = useState< Scene | null >( null );
	const [ title, setTitle ] = useState( '' );
	const [ error, setError ] = useState( '' );
	const [ saving, setSaving ] = useState< '' | 'saving' | 'saved' >( '' );
	const [ dirty, setDirty ] = useState( false );
	const [ selected, setSelected ] = useState< string | null >( null );
	const [ device, setDevice ] = useState< Device >( 'pc' );
	const [ p, setP ] = useState( 50 );
	const [ slide, setSlide ] = useState( 0 );
	const slideRef = useRef( 0 );
	slideRef.current = slide;
	const [ playing, setPlaying ] = useState( false );
	const undo = useRef< Scene[] >( [] );
	const redo = useRef< Scene[] >( [] );
	const sceneRef = useRef< Scene | null >( null );
	sceneRef.current = scene;

	/**
	 * Layers being edited: the scene's, or the current slide's in a slider.
	 * @param sc
	 */
	const layersOf = ( sc: Scene | null ): Layer[] =>
		! sc
			? []
			: ( sc.kind === 'slider'
					? sc.slides?.[ slideRef.current ]?.layers
					: sc.layers ) || [];
	const withLayers = ( sc: Scene, layers: Layer[] ): Partial< Scene > =>
		sc.kind === 'slider'
			? {
					slides: ( sc.slides || [] ).map( ( sl, i ) =>
						i === slideRef.current ? { ...sl, layers } : sl
					),
			  }
			: { layers };

	useEffect( () => {
		apiFetch( { path: `/wp-neco/v1/scenes/${ id }` } )
			.then( ( res: any ) => {
				setScene( normalize( res.data ) );
				setTitle( res.title || '' );
			} )
			.catch( ( e: any ) =>
				setError(
					e?.message || __( '読み込めませんでした。', 'wp-neco' )
				)
			);
	}, [ id ] );

	/** Remember the current scene for undo (call before a change). */
	const remember = useCallback( () => {
		if ( sceneRef.current ) {
			undo.current = [ ...undo.current.slice( -79 ), sceneRef.current ];
			redo.current = [];
		}
	}, [] );
	const apply = useCallback( ( next: Scene ) => {
		setScene( next );
		setDirty( true );
		setSaving( '' );
	}, [] );
	const change = useCallback(
		( patch: Partial< Scene >, record = true ) => {
			if ( ! sceneRef.current ) {
				return;
			}
			if ( record ) {
				remember();
			}
			apply( { ...sceneRef.current, ...patch } );
		},
		[ apply, remember ]
	);
	const changeLayer = useCallback(
		( layerId: string, patch: Partial< Layer >, record = true ) => {
			const current = sceneRef.current;
			if ( ! current ) {
				return;
			}
			change(
				withLayers(
					current,
					layersOf( current ).map( ( l ) =>
						l.id === layerId ? { ...l, ...patch } : l
					)
				),
				record
			);
		},
		[ change ]
	);
	const undoStep = () => {
		const prev = undo.current.pop();
		if ( prev && sceneRef.current ) {
			redo.current.push( sceneRef.current );
			apply( prev );
		}
	};
	const redoStep = () => {
		const next = redo.current.pop();
		if ( next && sceneRef.current ) {
			undo.current.push( sceneRef.current );
			apply( next );
		}
	};
	const save = async () => {
		if ( ! sceneRef.current ) {
			return;
		}
		setSaving( 'saving' );
		setError( '' );
		try {
			const res: any = await apiFetch( {
				path: `/wp-neco/v1/scenes/${ id }`,
				method: 'POST',
				data: { title, data: sceneRef.current },
			} );
			setDirty( false );
			setSaving( 'saved' );
			if ( res?.data ) {
				setScene( normalize( res.data ) );
			}
		} catch ( e: any ) {
			setSaving( '' );
			setError( e?.message || __( '保存できませんでした。', 'wp-neco' ) );
		}
	};
	const add = ( type: LayerType ) => {
		if ( ! scene ) {
			return;
		}
		const layer = newLayer( type, { at: Math.round( Math.min( p, 85 ) ) } );
		change( withLayers( scene, [ ...layersOf( scene ), layer ] ) );
		setSelected( layer.id );
	};
	const remove = ( layerId: string ) => {
		if ( ! scene ) {
			return;
		}
		change(
			withLayers(
				scene,
				layersOf( scene ).filter( ( l ) => l.id !== layerId )
			)
		);
		setSelected( null );
	};
	const duplicate = ( layerId: string ) => {
		if ( ! scene ) {
			return;
		}
		const index = layersOf( scene ).findIndex( ( l ) => l.id === layerId );
		if ( index < 0 ) {
			return;
		}
		const src = layersOf( scene )[ index ];
		const copy: Layer = {
			...JSON.parse( JSON.stringify( src ) ),
			id: newId(),
			pc: { ...src.pc, x: src.pc.x + 2, y: src.pc.y + 2 },
		};
		const layers = [ ...layersOf( scene ) ];
		layers.splice( index + 1, 0, copy );
		change( withLayers( scene, layers ) );
		setSelected( copy.id );
	};
	const reorder = ( layerId: string, dir: -1 | 1 ) => {
		if ( ! scene ) {
			return;
		}
		const layers = [ ...layersOf( scene ) ];
		const i = layers.findIndex( ( l ) => l.id === layerId );
		const j = i + dir;
		if ( i < 0 || j < 0 || j >= layers.length ) {
			return;
		}
		[ layers[ i ], layers[ j ] ] = [ layers[ j ], layers[ i ] ];
		change( withLayers( scene, layers ) );
	};
	const nudge = ( layerId: string, dx: number, dy: number ) => {
		const layer = layersOf( sceneRef.current ).find(
			( l ) => l.id === layerId
		);
		if ( ! layer ) {
			return;
		}
		if ( device === 'pc' ) {
			changeLayer( layerId, {
				pc: { ...layer.pc, x: layer.pc.x + dx, y: layer.pc.y + dy },
			} );
		} else {
			const sp = layer.sp || {};
			changeLayer( layerId, {
				sp: {
					...sp,
					x: ( sp.x ?? layer.pc.x ) + dx,
					y: ( sp.y ?? layer.pc.y ) + dy,
				},
			} );
		}
	};

	// Keyboard: save, undo / redo, delete, duplicate, nudge.
	useEffect( () => {
		const onKey = ( event: KeyboardEvent ) => {
			const mod = event.ctrlKey || event.metaKey;
			if ( mod && event.key.toLowerCase() === 's' ) {
				event.preventDefault();
				save();
				return;
			}
			if ( isTyping( event.target ) ) {
				return;
			}
			if ( mod && event.key.toLowerCase() === 'z' ) {
				event.preventDefault();
				if ( event.shiftKey ) {
					redoStep();
				} else {
					undoStep();
				}
				return;
			}
			if ( mod && event.key.toLowerCase() === 'y' ) {
				event.preventDefault();
				redoStep();
				return;
			}
			if ( ! selected ) {
				return;
			}
			if ( event.key === 'Delete' || event.key === 'Backspace' ) {
				event.preventDefault();
				remove( selected );
			} else if ( mod && event.key.toLowerCase() === 'd' ) {
				event.preventDefault();
				duplicate( selected );
			} else if ( event.key.startsWith( 'Arrow' ) ) {
				event.preventDefault();
				const step = event.shiftKey ? 5 : 0.5;
				const map: Record< string, [ number, number ] > = {
					ArrowLeft: [ -step, 0 ],
					ArrowRight: [ step, 0 ],
					ArrowUp: [ 0, -step ],
					ArrowDown: [ 0, step ],
				};
				const [ dx, dy ] = map[ event.key ] || [ 0, 0 ];
				nudge( selected, dx, dy );
			} else if ( event.key === 'Escape' ) {
				setSelected( null );
			}
		};
		window.addEventListener( 'keydown', onKey );
		return () => window.removeEventListener( 'keydown', onKey );
	} );

	// Leaving with unsaved changes asks first.
	useEffect( () => {
		const onLeave = ( event: BeforeUnloadEvent ) => {
			if ( dirty ) {
				event.preventDefault();
				event.returnValue = '';
			}
		};
		window.addEventListener( 'beforeunload', onLeave );
		return () => window.removeEventListener( 'beforeunload', onLeave );
	}, [ dirty ] );

	// 再生: the position runs from where it is to 100 % in a few seconds.
	useEffect( () => {
		if ( ! playing ) {
			return;
		}
		let raf = 0;
		let last = performance.now();
		const tick = ( now: number ) => {
			const dt = now - last;
			last = now;
			let stop = false;
			setP( ( value ) => {
				const next = value + dt / 60;
				if ( next >= 100 ) {
					stop = true;
					return 100;
				}
				return next;
			} );
			if ( stop ) {
				setPlaying( false );
				return;
			}
			raf = window.requestAnimationFrame( tick );
		};
		raf = window.requestAnimationFrame( tick );
		return () => window.cancelAnimationFrame( raf );
	}, [ playing ] );

	if ( error && ! scene ) {
		return (
			<Notice status="error" isDismissible={ false }>
				{ error }
			</Notice>
		);
	}
	if ( ! scene ) {
		return <Spinner />;
	}
	const isSlider = scene.kind === 'slider';
	const view = isSlider ? slideView( scene, slide ) : scene;
	const layer = view.layers.find( ( l ) => l.id === selected ) || null;
	const aspect = isSlider
		? previewAspect(
				( device === 'sp' && scene.slider?.heightMobile ) ||
					scene.slider?.height ||
					'70vh',
				device
		  )
		: undefined;
	const slides = scene.slides || [];
	const setSlides = ( next: typeof slides, index = slide ) => {
		change( { slides: next } );
		setSlide( Math.max( 0, Math.min( next.length - 1, index ) ) );
		setSelected( null );
	};

	return (
		<div className="neco-studio">
			<header className="neco-studio__header">
				{ listUrl && (
					<a className="neco-studio__back" href={ listUrl }>
						{ __( '← シーンの一覧', 'wp-neco' ) }
					</a>
				) }
				<TextControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					className="neco-studio__title"
					label={ __( 'シーンの名前', 'wp-neco' ) }
					hideLabelFromVision
					placeholder={ __( 'シーンの名前', 'wp-neco' ) }
					value={ title }
					onChange={ ( next: string ) => {
						setTitle( next );
						setDirty( true );
					} }
				/>
				<div
					className="neco-studio__devices"
					role="group"
					aria-label={ __( '表示する画面', 'wp-neco' ) }
				>
					<Button
						variant={ device === 'pc' ? 'primary' : 'secondary' }
						onClick={ () => setDevice( 'pc' ) }
						aria-pressed={ device === 'pc' }
					>
						PC
					</Button>
					<Button
						variant={ device === 'sp' ? 'primary' : 'secondary' }
						onClick={ () => setDevice( 'sp' ) }
						aria-pressed={ device === 'sp' }
					>
						{ __( 'スマホ', 'wp-neco' ) }
					</Button>
				</div>
				<Button
					variant="tertiary"
					onClick={ undoStep }
					disabled={ ! undo.current.length }
				>
					{ __( '元に戻す', 'wp-neco' ) }
				</Button>
				<Button
					variant="tertiary"
					onClick={ redoStep }
					disabled={ ! redo.current.length }
				>
					{ __( 'やり直す', 'wp-neco' ) }
				</Button>
				<span className="neco-studio__status" aria-live="polite">
					{ saving === 'saving' && __( '保存中…', 'wp-neco' ) }
					{ saving === 'saved' &&
						! dirty &&
						__( '保存しました', 'wp-neco' ) }
					{ dirty &&
						saving !== 'saving' &&
						__( '未保存の変更があります', 'wp-neco' ) }
				</span>
				<Button
					variant="primary"
					onClick={ save }
					isBusy={ saving === 'saving' }
					className="neco-studio__save"
				>
					{ __( '保存', 'wp-neco' ) }
				</Button>
			</header>
			{ error && (
				<Notice status="error" onRemove={ () => setError( '' ) }>
					{ error }
				</Notice>
			) }
			<div className="neco-studio__body">
				<aside className="neco-studio__layers">
					<h2>{ __( 'レイヤー', 'wp-neco' ) }</h2>
					<div className="neco-studio__add">
						{ ADD.map( ( [ type, label ] ) => (
							<Button
								key={ type }
								variant="secondary"
								size="compact"
								icon="plus"
								onClick={ () => add( type ) }
							>
								{ label }
							</Button>
						) ) }
					</div>
					<ol className="neco-studio__list">
						{ [ ...view.layers ].reverse().map( ( l ) => (
							<li
								key={ l.id }
								className={
									l.id === selected ? 'is-selected' : ''
								}
							>
								<button
									type="button"
									className="neco-studio__item"
									onClick={ () => setSelected( l.id ) }
								>
									{ layerLabel( l ) }
								</button>
								<Button
									size="small"
									icon="arrow-up-alt2"
									label={ __( '前面へ', 'wp-neco' ) }
									onClick={ () => reorder( l.id, 1 ) }
								/>
								<Button
									size="small"
									icon="arrow-down-alt2"
									label={ __( '背面へ', 'wp-neco' ) }
									onClick={ () => reorder( l.id, -1 ) }
								/>
							</li>
						) ) }
					</ol>
					<p className="neco-studio-help">
						{ __(
							'上にあるものほど手前に表示されます。舞台の何もない所をクリックすると、全体の設定（シーンは背景・長さ、スライダーは切り替え方・高さ・このスライドの背景）になります。',
							'wp-neco'
						) }
					</p>
				</aside>
				<main className="neco-studio__main">
					{ isSlider && (
						<SlideStrip
							count={ slides.length }
							current={ slide }
							onPick={ ( i ) => {
								setSlide( i );
								setSelected( null );
							} }
							onAdd={ () =>
								setSlides(
									[
										...slides.slice( 0, slide + 1 ),
										newSlide( slides.length + 1 ),
										...slides.slice( slide + 1 ),
									],
									slide + 1
								)
							}
							onDuplicate={ () => {
								const copy = JSON.parse(
									JSON.stringify( slides[ slide ] )
								);
								copy.id = newId();
								copy.layers = copy.layers.map(
									( l: Layer ) => ( {
										...l,
										id: newId(),
									} )
								);
								setSlides(
									[
										...slides.slice( 0, slide + 1 ),
										copy,
										...slides.slice( slide + 1 ),
									],
									slide + 1
								);
							} }
							onMove={ ( dir ) => {
								const j = slide + dir;
								if ( j < 0 || j >= slides.length ) {
									return;
								}
								const next = [ ...slides ];
								[ next[ j ], next[ slide ] ] = [
									next[ slide ],
									next[ j ],
								];
								setSlides( next, j );
							} }
							onRemove={ () =>
								setSlides(
									slides.filter( ( _, i ) => i !== slide ),
									slide - 1
								)
							}
						/>
					) }
					<div
						className={ `neco-studio__stage is-device-${ device }` }
					>
						<Stage
							scene={ view }
							aspect={ aspect }
							p={ p }
							device={ device }
							selected={ selected }
							ghosts
							onSelect={ setSelected }
							onDragStart={ remember }
							onMove={ ( layerId, box ) => {
								const target = layersOf(
									sceneRef.current
								).find( ( l ) => l.id === layerId );
								if ( ! target ) {
									return;
								}
								changeLayer(
									layerId,
									device === 'pc'
										? { pc: { ...target.pc, ...box } }
										: {
												sp: {
													...( target.sp || {} ),
													...box,
												},
										  },
									false
								);
							} }
						/>
					</div>
					<div className="neco-studio__transport">
						<Button
							variant="secondary"
							icon={
								playing ? 'controls-pause' : 'controls-play'
							}
							onClick={ () => {
								if ( ! playing && p >= 100 ) {
									setP( 0 );
								}
								setPlaying( ! playing );
							} }
						>
							{ playing
								? __( '停止', 'wp-neco' )
								: __( '再生', 'wp-neco' ) }
						</Button>
						<Button variant="tertiary" onClick={ () => setP( 0 ) }>
							{ __( '最初へ', 'wp-neco' ) }
						</Button>
						<span className="neco-studio-help">
							{ sprintf(
								/* translators: %d: position */
								__(
									'表示位置 %d%%：タイムラインをクリック・ドラッグして確認できます。',
									'wp-neco'
								),
								Math.round( p )
							) }
						</span>
					</div>
					<Timeline
						scene={ view }
						title={
							isSlider
								? __(
										'タイムライン（スライドの表示時間）',
										'wp-neco'
								  )
								: undefined
						}
						p={ p }
						selected={ selected }
						onSeek={ ( value ) => {
							setPlaying( false );
							setP( value );
						} }
						onSelect={ setSelected }
						onDragStart={ remember }
						onLayer={ ( layerId, patch ) =>
							changeLayer( layerId, patch, false )
						}
						onBackgroundStart={ ( index, start ) =>
							change(
								{
									backgrounds: scene.backgrounds.map(
										( bg, i ) =>
											i === index ? { ...bg, start } : bg
									),
								},
								false
							)
						}
					/>
				</main>
				<aside className="neco-studio__side">
					{ layer && (
						<LayerPanel
							key={ layer.id }
							layer={ layer }
							device={ device }
							p={ p }
							onChange={ ( patch ) =>
								changeLayer( layer.id, patch )
							}
							onRemove={ () => remove( layer.id ) }
							onDuplicate={ () => duplicate( layer.id ) }
						/>
					) }
					{ ! layer && isSlider && (
						<SliderPanel
							scene={ scene }
							slide={ slide }
							p={ p }
							onChange={ change }
						/>
					) }
					{ ! layer && ! isSlider && (
						<ScenePanel
							scene={ scene }
							p={ p }
							onChange={ change }
						/>
					) }
				</aside>
			</div>
		</div>
	);
}

export function SceneList( { editUrl }: { editUrl: string } ) {
	const [ items, setItems ] = useState< any[] | null >( null );
	const [ error, setError ] = useState( '' );
	const load = () =>
		apiFetch( { path: '/wp-neco/v1/scenes' } )
			.then( ( res: any ) => setItems( res ) )
			.catch( ( e: any ) => setError( e?.message || 'error' ) );
	useEffect( () => {
		load();
	}, [] );
	const create = async ( slider = false ) => {
		const res: any = await apiFetch( {
			path: '/wp-neco/v1/scenes',
			method: 'POST',
			data: slider
				? {
						title: __( '新しいスライダー', 'wp-neco' ),
						data: newSlider(),
				  }
				: { title: __( '新しいシーン', 'wp-neco' ) },
		} );
		window.location.href = editUrl + res.id;
	};
	return (
		<div className="neco-studio-list">
			<h1>{ __( 'シーンスタジオ', 'wp-neco' ) }</h1>
			<p>
				{ __(
					'スクロールに合わせて文字や画像が登場し、背景が切り替わる場面（シーン）と、時間で切り替わるスライダーを作ります。作ったものは、ブロック「WP-NECO シーン（シーンスタジオ）」または「WP-NECO スライダー（シーンスタジオ）」でページに置きます。',
					'wp-neco'
				) }
			</p>
			<div className="neco-studio-row">
				<Button variant="primary" onClick={ () => create() }>
					{ __( '新しいシーン（スクロール演出）を作る', 'wp-neco' ) }
				</Button>
				<Button variant="primary" onClick={ () => create( true ) }>
					{ __( '新しいスライダーを作る', 'wp-neco' ) }
				</Button>
			</div>
			{ error && <Notice status="error">{ error }</Notice> }
			{ ! items && ! error && <Spinner /> }
			{ items && (
				<table className="widefat striped neco-studio-list__table">
					<thead>
						<tr>
							<th>{ __( '名前', 'wp-neco' ) }</th>
							<th>{ __( '種類', 'wp-neco' ) }</th>
							<th>{ __( '更新日時', 'wp-neco' ) }</th>
							<th />
						</tr>
					</thead>
					<tbody>
						{ items.length === 0 && (
							<tr>
								<td colSpan={ 4 }>
									{ __(
										'まだシーンがありません。',
										'wp-neco'
									) }
								</td>
							</tr>
						) }
						{ items.map( ( item ) => (
							<tr key={ item.id }>
								<td>
									<a href={ editUrl + item.id }>
										{ item.title }
									</a>
								</td>
								<td>
									{ new Date(
										item.modified
									).toLocaleString() }
								</td>
								<td>
									<Button
										variant="link"
										isDestructive
										onClick={ async () => {
											// eslint-disable-next-line no-alert -- a plain confirmation before trashing.
											const ok = window.confirm(
												__(
													'このシーンをゴミ箱に移しますか？',
													'wp-neco'
												)
											);
											if ( ! ok ) {
												return;
											}
											await apiFetch( {
												path: `/wp-neco/v1/scenes/${ item.id }`,
												method: 'DELETE',
											} );
											load();
										} }
									>
										{ __( '削除', 'wp-neco' ) }
									</Button>
								</td>
							</tr>
						) ) }
					</tbody>
				</table>
			) }
		</div>
	);
}

function SlideStrip( {
	count,
	current,
	onPick,
	onAdd,
	onDuplicate,
	onMove,
	onRemove,
}: {
	count: number;
	current: number;
	onPick: ( i: number ) => void;
	onAdd: () => void;
	onDuplicate: () => void;
	onMove: ( dir: -1 | 1 ) => void;
	onRemove: () => void;
} ) {
	return (
		<div
			className="neco-studio__slides"
			role="group"
			aria-label={ __( 'スライド', 'wp-neco' ) }
		>
			{ Array.from( { length: count }, ( _, i ) => (
				<Button
					key={ i }
					variant={ i === current ? 'primary' : 'secondary' }
					aria-pressed={ i === current }
					onClick={ () => onPick( i ) }
				>
					{ sprintf(
						/* translators: %d: slide number */
						__( 'スライド %d', 'wp-neco' ),
						i + 1
					) }
				</Button>
			) ) }
			<Button variant="secondary" icon="plus" onClick={ onAdd }>
				{ __( 'スライドを追加', 'wp-neco' ) }
			</Button>
			<Button variant="tertiary" onClick={ onDuplicate }>
				{ __( 'このスライドを複製', 'wp-neco' ) }
			</Button>
			<Button
				variant="tertiary"
				disabled={ current === 0 }
				onClick={ () => onMove( -1 ) }
			>
				{ __( '← 前へ移動', 'wp-neco' ) }
			</Button>
			<Button
				variant="tertiary"
				disabled={ current >= count - 1 }
				onClick={ () => onMove( 1 ) }
			>
				{ __( '後ろへ移動 →', 'wp-neco' ) }
			</Button>
			<Button
				variant="tertiary"
				isDestructive
				disabled={ count <= 1 }
				onClick={ onRemove }
			>
				{ __( 'このスライドを削除', 'wp-neco' ) }
			</Button>
		</div>
	);
}
