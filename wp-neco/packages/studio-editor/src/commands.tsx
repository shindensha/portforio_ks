/**
 * Keyboard shortcuts, commands and the display mode switch (design S4 / E7, E9).
 *
 * Shortcuts (letters chosen not to clash with WordPress's own; the modifier is set in
 * "WP-NECO → 編集の設定"): E 動き, F プリセット, J 一言で直す, W PC ↔ スマホ, Q 通常 ↔ ホバー.
 * They are registered in the editor's keyboard shortcut list, so they also appear in its
 * help screen.
 *
 * Commands (Ctrl/⌘ + K): open the tools above, switch device / state / display mode, add a
 * section, and "効果を付ける：…" / "プリセット" for the selected block.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useMemo } from '@wordpress/element';
import { dispatch, select, useSelect } from '@wordpress/data';
import { PluginMoreMenuItem } from '@wordpress/editor';
import { useCommand, useCommandLoader } from '@wordpress/commands';
import { useShortcut } from '@wordpress/keyboard-shortcuts';
import { brush, play } from '@wordpress/icons';
import {
	chooseDevice,
	chooseEditState,
} from '../../editor-core/src/editing-context';
import { openDesignTool } from './design-bar';
import { getUiMode, setUiMode, useUiMode } from '../../editor-core/src/ui-mode';
import { data } from './data';

const SHORTCUTS: Array< [ string, string, string ] > = [
	[ 'neco/open-motion', 'e', 'デザインバーの「動き」を開く' ],
	[ 'neco/open-presets', 'f', 'デザインバーの「プリセット」を開く' ],
	[ 'neco/quick-fix', 'j', '一言で直す' ],
	[ 'neco/toggle-device', 'w', '編集する画面を PC ↔ スマホで切り替える' ],
	[ 'neco/toggle-hover', 'q', '編集する状態を 通常 ↔ ホバーで切り替える' ],
];

function modifier(): string {
	const value = data.site?.[ 'studio.shortcuts.modifier' ]?.value;
	return value === 'primaryAlt' || value === 'off'
		? String( value )
		: 'access';
}

function toggleDevice(): void {
	const device = ( select( 'neco/editing-context' ) as any )?.getDevice?.();
	chooseDevice( device === 'mobile' ? 'base' : 'mobile' );
}

function toggleHover(): void {
	const state = ( select( 'neco/editing-context' ) as any )?.getEditState?.();
	chooseEditState( state === 'hover' ? 'normal' : 'hover' );
}

function selectedDesignBlock(): string {
	const editor = select( 'core/block-editor' ) as any;
	const id = editor.getSelectedBlockClientId();
	return id &&
		! [ 'disabled', 'contentOnly' ].includes(
			editor.getBlockEditingMode?.( id )
		)
		? id
		: '';
}

function needsBlock( action: () => void ): () => void {
	return () => {
		if ( selectedDesignBlock() ) {
			action();
		}
	};
}

const ACTIONS: Record< string, () => void > = {
	'neco/open-motion': needsBlock( () => openDesignTool( 'motion' ) ),
	'neco/open-presets': needsBlock( () => openDesignTool( 'presets' ) ),
	'neco/quick-fix': needsBlock( () => openDesignTool( 'quick' ) ),
	'neco/toggle-device': toggleDevice,
	'neco/toggle-hover': toggleHover,
};

function Shortcut( { name }: { name: string } ) {
	useShortcut( name, ( event: KeyboardEvent ) => {
		const editable =
			'input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"])';
		const target = event.target as Element | null;
		// WordPress forwards canvas key events with the iframe as their target.
		// Check the focused element inside that frame as well as the event target.
		const active = target?.ownerDocument
			.activeElement as HTMLIFrameElement | null;
		let typingInFrame = false;
		try {
			typingInFrame = Boolean(
				active?.contentDocument?.activeElement?.closest?.( editable )
			);
		} catch {
			// An unrelated cross-origin frame cannot be the block editor canvas.
		}
		if (
			event.defaultPrevented ||
			event.isComposing ||
			target?.closest?.( editable ) ||
			typingInFrame
		) {
			return;
		}
		event.preventDefault();
		ACTIONS[ name ]?.();
	} );
	return null;
}

/**
 * Effects of the selected block's kind as commands ("効果を付ける：ふわっと上へ").
 * @param root0
 * @param root0.search
 */
function useEffectCommands( { search }: { search: string } ) {
	const blockName = useSelect( ( s: any ) => {
		const editor = s( 'core/block-editor' );
		const id = editor.getSelectedBlockClientId();
		return id &&
			! [ 'disabled', 'contentOnly' ].includes(
				editor.getBlockEditingMode?.( id )
			)
			? ( editor.getBlockName( id ) as string )
			: '';
	}, [] );
	const commands = useMemo( () => {
		const effects: Array< {
			id: string;
			label: string;
			targets: string[];
		} > = ( window as any ).necoMotion?.effects || [];
		if ( ! blockName || ! search ) {
			return [];
		}
		const q = search.toLowerCase();
		return effects
			.filter(
				( effect ) =>
					/^(reveal|loop|hover)\./.test( effect.id ) &&
					( effect.targets.includes( '*' ) ||
						effect.targets.includes( blockName ) ) &&
					`${ effect.label } ${ effect.id } 効果 動き`
						.toLowerCase()
						.includes( q.replace( /^(効果|動き)[:：]?/, '' ) || q )
			)
			.slice( 0, 12 )
			.map( ( effect ) => ( {
				name: `neco/effect/${ effect.id }`,
				label: sprintf(
					/* translators: %s: effect name */
					__( '効果を付ける：%s', 'wp-neco' ),
					effect.label
				),
				searchLabel: `${ effect.label } 効果 動き ${ search }`,
				icon: play,
				callback: ( { close }: { close: () => void } ) => {
					close();
					const editor = select( 'core/block-editor' ) as any;
					const clientId = selectedDesignBlock();
					if ( ! clientId ) {
						return;
					}
					const group = effect.id.split( '.' )[ 0 ];
					const key = group === 'hover' ? 'interact' : 'anim';
					const fx =
						editor.getBlockAttributes( clientId )?.necoFx || {};
					const list = ( fx[ key ] || [] ).filter(
						( item: any ) =>
							! String( item.effect ).startsWith( `${ group }.` )
					);
					list.push( {
						id: { reveal: 'rv', loop: 'lp', hover: 'hv' }[ group ],
						effect: effect.id,
						trigger: {
							reveal: 'inview',
							loop: 'visible',
							hover: 'hover',
						}[ group ],
						params: {},
					} );
					(
						dispatch( 'core/block-editor' ) as any
					 ).updateBlockAttributes( clientId, {
						necoFx: { ...fx, v: 1, [ key ]: list },
					} );
				},
			} ) );
	}, [ blockName, search ] );
	return { commands, isLoading: false };
}

export function EditorCommands() {
	const mode = useUiMode();
	const mod = modifier();

	useEffect( () => {
		if ( mod === 'off' ) {
			return;
		}
		const store = dispatch( 'core/keyboard-shortcuts' ) as any;
		for ( const [ name, character, description ] of SHORTCUTS ) {
			store.registerShortcut( {
				name,
				category: 'block',
				description: `WP-NECO：${ description }`,
				keyCombination: { modifier: mod, character },
			} );
		}
		return () => {
			for ( const [ name ] of SHORTCUTS ) {
				store.unregisterShortcut( name );
			}
		};
	}, [ mod ] );

	const commands: Array< [ string, string, () => void ] > = [
		[
			'neco/cmd-quick',
			__( 'WP-NECO：一言で直す', 'wp-neco' ),
			ACTIONS[ 'neco/quick-fix' ],
		],
		[
			'neco/cmd-motion',
			__( 'WP-NECO：動きを選ぶ（ギャラリー）', 'wp-neco' ),
			ACTIONS[ 'neco/open-motion' ],
		],
		[
			'neco/cmd-presets',
			__( 'WP-NECO：プリセットを適用する', 'wp-neco' ),
			ACTIONS[ 'neco/open-presets' ],
		],
		[
			'neco/cmd-mobile',
			__( 'WP-NECO：スマホの編集に切り替え', 'wp-neco' ),
			() => chooseDevice( 'mobile' ),
		],
		[
			'neco/cmd-pc',
			__( 'WP-NECO：PC の編集に切り替え', 'wp-neco' ),
			() => chooseDevice( 'base' ),
		],
		[
			'neco/cmd-hover',
			__( 'WP-NECO：ホバーの編集に切り替え', 'wp-neco' ),
			() => chooseEditState( 'hover' ),
		],
		[
			'neco/cmd-normal',
			__( 'WP-NECO：通常の編集に切り替え', 'wp-neco' ),
			() => chooseEditState( 'normal' ),
		],
		[
			'neco/cmd-mode',
			mode === 'easy'
				? __( 'WP-NECO：表示を「詳細」にする', 'wp-neco' )
				: __( 'WP-NECO：表示を「かんたん」にする', 'wp-neco' ),
			() => setUiMode( getUiMode() === 'easy' ? 'detail' : 'easy' ),
		],
	];
	for ( const [ name, label, callback ] of commands ) {
		// eslint-disable-next-line react-hooks/rules-of-hooks -- fixed list, same order every render.
		useCommand( {
			name,
			label,
			icon: brush,
			callback: ( { close }: { close: () => void } ) => {
				close();
				callback();
			},
		} );
	}
	useCommandLoader( { name: 'neco/effects', hook: useEffectCommands } );

	return (
		<>
			{ mod !== 'off' &&
				SHORTCUTS.map( ( [ name ] ) => (
					<Shortcut key={ name } name={ name } />
				) ) }
			<PluginMoreMenuItem
				icon={ mode === 'easy' ? 'admin-tools' : 'smiley' }
				onClick={ () =>
					setUiMode( mode === 'easy' ? 'detail' : 'easy' )
				}
			>
				{ mode === 'easy'
					? __(
							'表示：かんたん → 詳細に切り替え（WP-NECO）',
							'wp-neco'
					  )
					: __(
							'表示：詳細 → かんたんに切り替え（WP-NECO）',
							'wp-neco'
					  ) }
			</PluginMoreMenuItem>
		</>
	);
}
