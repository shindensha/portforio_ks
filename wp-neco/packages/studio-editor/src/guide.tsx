/**
 * 日本語ガイド・猫ナビ (design §7.1.9). The cat (can be hidden) runs the first-run tour (5
 * steps) and offers "やってみよう" tasks for the selected block. Steps are defined in
 * data/guides/*.json with a target and a completion condition, and the progress is kept per
 * user (user meta neco_guide). The same guide data feeds the Assist operation guide.
 */
import { __, sprintf } from '@wordpress/i18n';
import { createPortal, useEffect, useMemo, useState } from '@wordpress/element';
import { dispatch, select, useSelect } from '@wordpress/data';
import { PluginMoreMenuItem } from '@wordpress/editor';
import { Button } from '@wordpress/components';
import apiFetch from '@wordpress/api-fetch';
import { data } from './data';

interface Done {
	type?: string;
	attr?: string;
	op?: string;
	value?: unknown;
	min?: number;
}
interface Step {
	id?: string;
	title?: string;
	text: string;
	target?: string;
	done: Done;
}
interface Task {
	block: string;
	title: string;
	steps: Step[];
}
interface State {
	tour?: string;
	cat?: boolean;
	tasks?: string[];
}

const guides = ( data as any ).guides || {
	tour: { steps: [] },
	tasks: [],
	help: {},
	state: {},
};
let state: State = { cat: true, ...( guides.state || {} ) };
const listeners = new Set< () => void >();

function save( patch: Partial< State > ): void {
	state = { ...state, ...patch };
	listeners.forEach( ( fn ) => fn() );
	apiFetch( {
		path: '/wp/v2/users/me',
		method: 'POST',
		data: { meta: { neco_guide: state } },
	} ).catch( () => {} );
}

function useGuideState(): State {
	const [ , setTick ] = useState( 0 );
	useEffect( () => {
		const fn = () => setTick( ( t ) => t + 1 );
		listeners.add( fn );
		return () => {
			listeners.delete( fn );
		};
	}, [] );
	return state;
}

let tourRequested = false;
const tourListeners = new Set< ( on: boolean ) => void >();
export function startTour(): void {
	tourRequested = true;
	save( { cat: true } );
	tourListeners.forEach( ( fn ) => fn( true ) );
}

function get( obj: any, path: string ): any {
	return path
		.split( '.' )
		.reduce(
			( v, k ) => ( v === null || v === undefined ? v : v[ k ] ),
			obj
		);
}

/**
 * Whether a completion condition is met now.
 *
 * @param done     Condition.
 * @param clientId Block the task is for.
 */
export function isDone( done: Done, clientId?: string | null ): boolean {
	const be = select( 'core/block-editor' ) as any;
	switch ( done.type ) {
		case 'inserter':
			return Boolean(
				( select( 'core/editor' ) as any ).isInserterOpened?.()
			);
		case 'select':
			return Boolean( be.getSelectedBlockClientId() );
		case 'device':
			return (
				( select( 'core/editor' ) as any ).getDeviceType?.() ===
				done.value
			);
		case 'inner':
			return clientId
				? be.getBlockCount( clientId ) >= ( done.min || 1 )
				: false;
		case 'next':
			return false;
	}
	if ( done.attr && clientId ) {
		const value = get( be.getBlockAttributes( clientId ), done.attr );
		switch ( done.op ) {
			case 'eq':
				return value === done.value;
			case 'min':
				return (
					Array.isArray( value ) &&
					value.length >= Number( done.value )
				);
			default:
				return (
					value !== undefined &&
					value !== null &&
					value !== '' &&
					! ( Array.isArray( value ) && ! value.length )
				);
		}
	}
	return false;
}

function Cat( { mood = 'happy' }: { mood?: 'happy' | 'cheer' } ) {
	return (
		<svg className="neco-cat" viewBox="0 0 64 64" aria-hidden="true">
			<path
				d="M10 26 L14 6 L26 18 Z M54 26 L50 6 L38 18 Z"
				fill="#3a3a3a"
			/>
			<ellipse cx="32" cy="36" rx="24" ry="21" fill="#3a3a3a" />
			<path
				d="M15 9 L18 20 L24 17 Z M49 9 L46 20 L40 17 Z"
				fill="#f2a6b0"
			/>
			<ellipse
				cx="23"
				cy="34"
				rx="4"
				ry={ mood === 'cheer' ? 1.6 : 4.6 }
				fill="#f6d55c"
			/>
			<ellipse
				cx="41"
				cy="34"
				rx="4"
				ry={ mood === 'cheer' ? 1.6 : 4.6 }
				fill="#f6d55c"
			/>
			{ mood !== 'cheer' && (
				<>
					<ellipse cx="23" cy="34.5" rx="1.6" ry="3.6" fill="#222" />
					<ellipse cx="41" cy="34.5" rx="1.6" ry="3.6" fill="#222" />
				</>
			) }
			<path d="M30 41 h4 l-2 2.4 Z" fill="#f2a6b0" />
			<path
				d="M32 43.5 q-3 3 -6 1 M32 43.5 q3 3 6 1"
				stroke="#ddd"
				strokeWidth="1.2"
				fill="none"
				strokeLinecap="round"
			/>
			<path
				d="M8 38 h10 M8 42 h10 M46 38 h10 M46 42 h10"
				stroke="#bbb"
				strokeWidth="1"
			/>
		</svg>
	);
}

/**
 * Highlight ring around the step's target in the editor UI.
 * @param root0
 * @param root0.selector
 */
function Highlight( { selector }: { selector?: string } ) {
	const [ rect, setRect ] = useState< DOMRect | null >( null );
	useEffect( () => {
		if ( ! selector ) {
			setRect( null );
			return;
		}
		const update = () => {
			const el = document.querySelector( selector );
			setRect( el ? el.getBoundingClientRect() : null );
		};
		update();
		const timer = window.setInterval( update, 500 );
		return () => window.clearInterval( timer );
	}, [ selector ] );
	if ( ! rect ) {
		return null;
	}
	return createPortal(
		<div
			className="neco-guide__ring"
			style={ {
				top: rect.top - 4,
				left: rect.left - 4,
				width: rect.width + 8,
				height: rect.height + 8,
			} }
		/>,
		document.body
	);
}

function Tour( { onClose }: { onClose: () => void } ) {
	const steps: Step[] = guides.tour?.steps || [];
	const [ index, setIndex ] = useState( 0 );
	const step = steps[ index ];
	const tick = useSelect(
		( s: any ) => [
			s( 'core/block-editor' ).getSelectedBlockClientId(),
			s( 'core/editor' ).isInserterOpened?.(),
		],
		[]
	);
	const met = step ? isDone( step.done ) : false;
	useEffect( () => {
		if ( met && index < steps.length - 1 ) {
			const t = window.setTimeout(
				() => setIndex( ( i ) => i + 1 ),
				900
			);
			return () => window.clearTimeout( t );
		}
	}, [ met, index, tick ] ); // eslint-disable-line react-hooks/exhaustive-deps
	if ( ! step ) {
		return null;
	}
	const last = index === steps.length - 1;
	const finish = () => {
		save( { tour: guides.tour?.id || 'done' } );
		onClose();
	};
	return (
		<>
			<Highlight selector={ step.target } />
			<div
				className="neco-guide__bubble"
				role="dialog"
				aria-label={ __( 'WP-NECO ガイド', 'wp-neco' ) }
			>
				<p className="neco-guide__progress">
					{ sprintf( '%1$d / %2$d', index + 1, steps.length ) }
				</p>
				<strong>{ step.title }</strong>
				<p>{ step.text }</p>
				{ met && ! last && (
					<p className="neco-guide__ok">
						{ __( 'できました！', 'wp-neco' ) }
					</p>
				) }
				<div className="neco-guide__actions">
					{ index > 0 && (
						<Button
							variant="tertiary"
							size="small"
							onClick={ () => setIndex( index - 1 ) }
						>
							{ __( '戻る', 'wp-neco' ) }
						</Button>
					) }
					{ last ? (
						<Button
							variant="primary"
							size="small"
							onClick={ finish }
						>
							{ __( '始める', 'wp-neco' ) }
						</Button>
					) : (
						<Button
							variant="primary"
							size="small"
							onClick={ () => setIndex( index + 1 ) }
						>
							{ met
								? __( '次へ', 'wp-neco' )
								: __( 'とばす', 'wp-neco' ) }
						</Button>
					) }
					<Button
						variant="secondary"
						size="small"
						onClick={ () => {
							finish();
							(
								dispatch( 'core/interface' ) as any
							 ).enableComplementaryArea(
								'core',
								'neco-studio/neco-lessons'
							);
						} }
					>
						{ __( 'デザインの教材を開く', 'wp-neco' ) }
					</Button>
					<Button variant="link" size="small" onClick={ finish }>
						{ __( '閉じる', 'wp-neco' ) }
					</Button>
				</div>
			</div>
		</>
	);
}

function Tasks() {
	const s = useGuideState();
	const selected = useSelect( ( sel: any ) => {
		const be = sel( 'core/block-editor' );
		const id = be.getSelectedBlockClientId();
		return id
			? {
					id,
					name: be.getBlockName( id ),
					attrs: be.getBlockAttributes( id ),
					count: be.getBlockCount( id ),
					device: sel( 'core/editor' ).getDeviceType?.(),
			  }
			: null;
	}, [] );
	const task: Task | undefined = useMemo(
		() =>
			( guides.tasks || [] ).find(
				( t: Task ) => t.block === selected?.name
			),
		[ selected?.name ]
	);
	const [ open, setOpen ] = useState( false );
	const [ manual, setManual ] = useState< Record< number, boolean > >( {} );
	useEffect( () => {
		setManual( {} );
		setOpen( false );
	}, [ task ] );
	if ( ! task || ! selected ) {
		return null;
	}
	const key = task.block.replace( /[^a-z0-9]/g, '-' );
	const finished = ( s.tasks || [] ).includes( key );
	const states = task.steps.map(
		( step, i ) => manual[ i ] || isDone( step.done, selected.id )
	);
	const all = states.every( Boolean );
	if ( all && ! finished ) {
		save( { tasks: [ ...( s.tasks || [] ), key ] } );
	}
	return (
		<div className="neco-guide__task">
			<Button
				variant="link"
				onClick={ () => setOpen( ! open ) }
				aria-expanded={ open }
			>
				{ finished ? __( '✓', 'wp-neco' ) : '' }
				{ task.title }
			</Button>
			{ open && (
				<ol>
					{ task.steps.map( ( step, i ) => (
						<li
							key={ i }
							className={ states[ i ] ? 'is-done' : '' }
						>
							{ step.text }
							{ step.done.type === 'next' && ! states[ i ] && (
								<Button
									variant="link"
									size="small"
									onClick={ () =>
										setManual( { ...manual, [ i ]: true } )
									}
								>
									{ __( 'できた', 'wp-neco' ) }
								</Button>
							) }
						</li>
					) ) }
				</ol>
			) }
			{ all && open && (
				<p className="neco-guide__ok">
					{ __( 'よくできました！', 'wp-neco' ) }
				</p>
			) }
		</div>
	);
}

export function GuideLayer() {
	const s = useGuideState();
	const [ touring, setTouring ] = useState(
		() => ! state.tour && ( guides.tour?.steps || [] ).length > 0
	);
	useEffect( () => {
		const fn = ( on: boolean ) => setTouring( on );
		tourListeners.add( fn );
		if ( tourRequested ) {
			setTouring( true );
		}
		return () => {
			tourListeners.delete( fn );
		};
	}, [] );
	const menu = (
		<>
			<PluginMoreMenuItem icon="pets" onClick={ startTour }>
				{ __( 'ガイドを見る（WP-NECO）', 'wp-neco' ) }
			</PluginMoreMenuItem>
			<PluginMoreMenuItem
				icon="hidden"
				onClick={ () => save( { cat: ! state.cat } ) }
			>
				{ s.cat === false
					? __( '猫ナビを表示', 'wp-neco' )
					: __( '猫ナビを隠す', 'wp-neco' ) }
			</PluginMoreMenuItem>
		</>
	);
	if ( s.cat === false ) {
		return menu;
	}
	return (
		<>
			{ menu }
			{ createPortal(
				<div className="neco-guide">
					{ touring ? (
						<Tour onClose={ () => setTouring( false ) } />
					) : (
						<Tasks />
					) }
					<button
						type="button"
						className="neco-guide__cat"
						aria-label={ __( 'ガイドを見る', 'wp-neco' ) }
						onClick={ startTour }
					>
						<Cat mood={ touring ? 'happy' : 'cheer' } />
					</button>
				</div>,
				document.body
			) }
		</>
	);
}

/**
 * Help text of a setting (shared with the settings search and Assist).
 * @param id
 */
export function helpFor( id: string ): string {
	return ( guides.help || {} )[ id ] || '';
}
