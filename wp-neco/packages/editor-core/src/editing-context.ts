/**
 * Editing target (design S1 / E4): which screen ("PC", "タブレット", "スマホ") and which state
 * ("通常", "ホバー") the WP-NECO controls are editing. The design bar, the sidebar panels and the
 * drag handles all read this one store, so they always edit the same thing.
 *
 * - The device follows the editor's own preview switch (core/editor getDeviceType).
 * - Choosing a device from WP-NECO switches the editor preview too, except while the dual
 *   preview shows the phone next to the canvas: then the canvas stays at PC width and the
 *   phone values are seen in the dual preview.
 *
 * Several editor bundles import this file; the store is registered once per page.
 */
import {
	createReduxStore,
	dispatch,
	register,
	select,
	subscribe,
	useSelect,
} from '@wordpress/data';

export type EditDevice = 'base' | 'tablet' | 'mobile';
export type EditState = 'normal' | 'hover';

export const EDITING_CONTEXT = 'neco/editing-context';

interface State {
	device: EditDevice;
	state: EditState;
}

const DEVICE_OF: Record< string, EditDevice > = {
	Desktop: 'base',
	Tablet: 'tablet',
	Mobile: 'mobile',
};
const CORE_OF: Record< EditDevice, string > = {
	base: 'Desktop',
	tablet: 'Tablet',
	mobile: 'Mobile',
};

export const DEVICE_LABELS: Record< EditDevice, string > = {
	base: 'PC',
	tablet: 'タブレット',
	mobile: 'スマホ',
};

function coreDevice(): EditDevice {
	const type = ( select( 'core/editor' ) as any )?.getDeviceType?.();
	return DEVICE_OF[ type ] ?? 'base';
}

function makeStore() {
	return createReduxStore( EDITING_CONTEXT, {
		reducer(
			state: State = { device: 'base', state: 'normal' },
			action: any
		): State {
			switch ( action.type ) {
				case 'SET_DEVICE':
					return state.device === action.device
						? state
						: { ...state, device: action.device };
				case 'SET_STATE':
					return state.state === action.state
						? state
						: { ...state, state: action.state };
			}
			return state;
		},
		actions: {
			setDevice: ( device: EditDevice ) => ( {
				type: 'SET_DEVICE',
				device,
			} ),
			setEditState: ( state: EditState ) => ( {
				type: 'SET_STATE',
				state,
			} ),
		},
		selectors: {
			getDevice: ( state: State ) => state.device,
			getEditState: ( state: State ) => state.state,
		},
	} );
}

/** Register the store (once per page) and keep the device in step with the editor preview. */
export function ensureEditingContext(): void {
	const w = window as any;
	if ( w.__necoEditingContext ) {
		return;
	}
	w.__necoEditingContext = true;
	register( makeStore() );
	let last = '';
	const synchronize = () => {
		const type =
			( select( 'core/editor' ) as any )?.getDeviceType?.() ?? 'Desktop';
		if ( type === last ) {
			return;
		}
		last = type;
		( dispatch( EDITING_CONTEXT ) as any ).setDevice(
			DEVICE_OF[ type ] ?? 'base'
		);
	};
	synchronize();
	subscribe( synchronize );
}

function dualPreviewShowsPhone(): boolean {
	try {
		return window.localStorage.getItem( 'neco-dual-preview' ) === 'dual';
	} catch {
		return false;
	}
}

/**
 * Choose the device WP-NECO edits.
 *
 * @param device Device.
 */
export function chooseDevice( device: EditDevice ): void {
	ensureEditingContext();
	( dispatch( EDITING_CONTEXT ) as any ).setDevice( device );
	if ( dualPreviewShowsPhone() && device === 'mobile' ) {
		return;
	}
	if ( coreDevice() !== device ) {
		( dispatch( 'core/editor' ) as any )?.setDeviceType?.(
			CORE_OF[ device ]
		);
	}
}

/**
 * Choose the state WP-NECO edits ("通常" / "ホバー").
 *
 * @param state State.
 */
export function chooseEditState( state: EditState ): void {
	ensureEditingContext();
	( dispatch( EDITING_CONTEXT ) as any ).setEditState( state );
}

export function useEditDevice(): EditDevice {
	ensureEditingContext();
	return useSelect(
		( s: any ) => s( EDITING_CONTEXT ).getDevice() as EditDevice,
		[]
	);
}

export function useEditState(): EditState {
	ensureEditingContext();
	return useSelect(
		( s: any ) => s( EDITING_CONTEXT ).getEditState() as EditState,
		[]
	);
}
