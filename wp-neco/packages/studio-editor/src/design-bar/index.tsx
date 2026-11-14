/**
 * Design bar (design S1 / E1, decision 2026-11-12: a separate strip under the block).
 *
 * The everyday design operations of the selected block — 色・余白・文字・形・動き・プリセット —
 * open from a strip right under the block, so they are done where the block is instead of in
 * the sidebar. The sidebar stays the place for fine tuning ("詳細" opens it).
 *
 * - The editing target (design S1 / E4) sits at the right end: "PC｜スマホ" and "通常｜ホバー".
 *   Both live in the shared store neco/editing-context, so the bar, the sidebar panels and
 *   the drag handles always edit the same thing. In "ホバー" the selected block is shown in
 *   its hover look in the canvas.
 * - Other modules add tools through the filter `neco.designBar.tools` (Motion adds "動き").
 * - The strip is drawn above the canvas (outside the iframe), follows the block every frame,
 *   stays inside the canvas area, and hides while typing or dragging.
 * - It can be closed; the editor's "︙" menu and the command palette bring it back.
 */
import { __, sprintf } from '@wordpress/i18n';
import { applyFilters, addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { createPortal, useEffect, useState } from '@wordpress/element';
import { dispatch, select, useSelect } from '@wordpress/data';
import { Button, Dropdown } from '@wordpress/components';
import { PluginMoreMenuItem } from '@wordpress/editor';
import { useCommand } from '@wordpress/commands';
import { styles } from '@wordpress/icons';
import {
	chooseDevice,
	chooseEditState,
	DEVICE_LABELS,
	useEditDevice,
	useEditState,
	type EditState,
} from '../../../editor-core/src/editing-context';
import {
	clearForcedHover,
	forceHover,
} from '../../../editor-core/src/hover-mirror';
import { blockElement, canvas } from '../drag/handles';
import { PresetPanel } from '../presets';
import { openBlockSettings, revealInSidebar } from './reveal';
import { imageTool } from './image-tool';
import { lookTool } from './look-tool';
import { quickTool } from './quick-fix-tool';
import { notifyChange } from './notify';
import { SectionInserter } from './section-inserter';
import {
	BUILT_IN_TOOLS,
	ClearOverride,
	hasDeviceOverride,
	type DesignTool,
	type ToolContext,
} from './tools';
import { steadyRect } from './steady-rect';

const STORAGE_KEY = 'neco-design-bar';
const GAP = 14;
const listeners = new Set< ( on: boolean ) => void >();

function readEnabled(): boolean {
	try {
		return window.localStorage.getItem( STORAGE_KEY ) !== 'off';
	} catch {
		return true;
	}
}

let enabled = readEnabled();

export function setDesignBarEnabled( on: boolean ): void {
	enabled = on;
	try {
		window.localStorage.setItem( STORAGE_KEY, on ? 'on' : 'off' );
	} catch {
		// Session only.
	}
	listeners.forEach( ( listener ) => listener( on ) );
}

function useEnabled(): boolean {
	const [ on, setOn ] = useState( enabled );
	useEffect( () => {
		listeners.add( setOn );
		return () => {
			listeners.delete( setOn );
		};
	}, [] );
	return on;
}

const presetTool: DesignTool = {
	name: 'presets',
	label: __( 'プリセット', 'wp-neco' ),
	icon: 'layout',
	order: 60,
	wide: true,
	panel: [ '.neco-preset-panel' ],
	render: ( ctx ) => (
		<PresetPanel
			clientId={ ctx.clientId }
			name={ ctx.blockName }
			embedded
		/>
	),
};

function tools( ctx: ToolContext ): DesignTool[] {
	const list = applyFilters( 'neco.designBar.tools', [
		quickTool,
		imageTool,
		...BUILT_IN_TOOLS,
		presetTool,
		lookTool,
	] ) as DesignTool[];
	return list
		.filter( ( tool ) => ! tool.available || tool.available( ctx ) )
		.sort( ( a, b ) => a.order - b.order );
}

interface Position {
	left: number;
	top: number;
	maxWidth: number;
}

/**
 * Where the strip goes: under the block, kept inside the visible canvas area.
 * @param clientId
 */
function usePosition( clientId: string ): Position | null {
	const [ position, setPosition ] = useState< Position | null >( null );
	useEffect( () => {
		let frame = 0;
		let last = '';
		const loop = () => {
			const element = blockElement( clientId );
			const frameEl = canvas().frame;
			const frameRect = frameEl?.getBoundingClientRect() ?? {
				left: 0,
				top: 0,
				right: window.innerWidth,
				bottom: window.innerHeight,
			};
			const offsetX = frameEl ? frameRect.left : 0;
			const offsetY = frameEl ? frameRect.top : 0;
			const rect = element ? steadyRect( element ) : undefined;
			let next: Position | null = null;
			if ( rect ) {
				const minTop = Math.max( 0, frameRect.top ) + 8;
				const maxTop =
					Math.min( window.innerHeight, frameRect.bottom ) -
					( document
						.querySelector( '.neco-bar' )
						?.getBoundingClientRect().height ?? 44 ) -
					8;
				let top = Math.min(
					Math.max( rect.bottom + offsetY + GAP, minTop ),
					maxTop
				);
				const minLeft = Math.max( 0, frameRect.left ) + 8;
				const right =
					Math.min( window.innerWidth, frameRect.right ) - 8;
				const left = Math.min(
					Math.max( rect.left + offsetX, minLeft ),
					Math.max( minLeft, right - 320 )
				);
				// Keep clear of the editor's own block toolbar, which moves under the block
				// when there is no room above it (blocks at the top of the canvas, tall blocks).
				const own = document
					.querySelector( '.neco-bar' )
					?.getBoundingClientRect();
				const barHeight = own?.height || 44;
				const barWidth = own?.width || 560;
				for ( const toolbar of Array.from(
					document.querySelectorAll(
						'.block-editor-block-contextual-toolbar, .block-editor-block-toolbar'
					)
				) ) {
					const box = toolbar.getBoundingClientRect();
					if ( ! box.height || ! box.width ) {
						continue;
					}
					const overlaps =
						box.left < left + barWidth &&
						box.right > left &&
						box.top < top + barHeight &&
						box.bottom > top;
					if ( ! overlaps ) {
						continue;
					}
					// Below the toolbar when it fits in the canvas, otherwise above it.
					top =
						box.bottom + 8 <= maxTop
							? box.bottom + 8
							: Math.max( minTop, box.top - barHeight - 8 );
				}
				// Hide when the block is entirely outside the visible canvas.
				const visible =
					rect.bottom + offsetY > frameRect.top &&
					rect.top + offsetY < frameRect.bottom;
				next = visible
					? { left, top, maxWidth: Math.max( 280, right - left ) }
					: null;
			}
			const key = next
				? `${ next.left },${ next.top },${ next.maxWidth }`
				: '';
			if ( key !== last ) {
				last = key;
				setPosition( next );
			}
			frame = window.requestAnimationFrame( loop );
		};
		frame = window.requestAnimationFrame( loop );
		return () => window.cancelAnimationFrame( frame );
	}, [ clientId ] );
	return position;
}

function Segmented< T extends string >( {
	label,
	options,
	value,
	onChange,
}: {
	label: string;
	options: Array< [ T, string ] >;
	value: T;
	onChange: ( value: T ) => void;
} ) {
	return (
		<div className="neco-bar__segmented" role="group" aria-label={ label }>
			{ options.map( ( [ option, text ] ) => (
				<button
					key={ option }
					type="button"
					className={ option === value ? 'is-selected' : '' }
					aria-pressed={ option === value }
					onClick={ () => onChange( option ) }
				>
					{ text }
				</button>
			) ) }
		</div>
	);
}

/* Requests to open a tool from a keyboard shortcut or a command (design S4 / E9). */
const toolListeners = new Set< ( name: string ) => void >();

export function openDesignTool( name: string ): void {
	if ( ! enabled ) {
		setDesignBarEnabled( true );
	}
	window.setTimeout(
		() => toolListeners.forEach( ( listener ) => listener( name ) ),
		0
	);
}

function Bar( { clientId }: { clientId: string } ) {
	const [ openTool, setOpenTool ] = useState< string | null >( null );
	useEffect( () => {
		const listener = ( name: string ) => setOpenTool( name );
		toolListeners.add( listener );
		return () => {
			toolListeners.delete( listener );
		};
	}, [] );
	const { blockName, attributes } = useSelect(
		( s: any ) => {
			const editor = s( 'core/block-editor' );
			return {
				blockName: editor.getBlockName( clientId ) as string,
				attributes: ( editor.getBlockAttributes( clientId ) ||
					{} ) as Record< string, any >,
			};
		},
		[ clientId ]
	);
	const device = useEditDevice();
	const editState = useEditState();
	const position = usePosition( clientId );

	// Show the hover look of the selected block while "ホバー" is chosen.
	useEffect( () => {
		if ( editState !== 'hover' ) {
			return;
		}
		forceHover( blockElement( clientId ), true );
		return () => {
			const element = blockElement( clientId );
			forceHover( element, false );
			if ( element ) {
				clearForcedHover( element.ownerDocument );
			}
		};
	}, [ clientId, editState, attributes ] );

	if ( ! position || ! blockName ) {
		return null;
	}
	const ctx: ToolContext = {
		clientId,
		blockName,
		attributes,
		setAttributes: ( changes ) =>
			( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
				clientId,
				changes
			),
		device,
		editState,
	};
	const list = tools( ctx );
	const override = hasDeviceOverride( attributes, device );

	return (
		<div
			className={
				'neco-bar' + ( editState === 'hover' ? ' is-hover' : '' )
			}
			role="toolbar"
			aria-label={ __( 'デザインバー（WP-NECO）', 'wp-neco' ) }
			style={ {
				left: position.left,
				top: position.top,
				maxWidth: position.maxWidth,
			} }
		>
			<div className="neco-bar__tools">
				{ list.map( ( tool ) => {
					const disabled =
						editState === 'hover' &&
						! tool.hover &&
						tool.name !== 'motion';
					return (
						<Dropdown
							key={ tool.name }
							open={ openTool === tool.name }
							onToggle={ ( isOpen: boolean ) =>
								setOpenTool( isOpen ? tool.name : null )
							}
							className="neco-bar__tool"
							contentClassName={
								'neco-bar-popover' +
								( tool.wide ? ' is-wide' : '' )
							}
							popoverProps={ {
								placement: 'bottom-start',
								offset: 8,
							} }
							renderToggle={ ( { isOpen, onToggle } ) => (
								<Button
									size="compact"
									icon={ tool.icon }
									label={ tool.label }
									aria-expanded={ isOpen }
									isPressed={ isOpen }
									disabled={ disabled }
									accessibleWhenDisabled
									title={
										disabled
											? __(
													'ホバー時に変えられるのは「色」と「動き」です。',
													'wp-neco'
											  )
											: undefined
									}
									onClick={ onToggle }
								>
									{ tool.label }
								</Button>
							) }
							renderContent={ () => (
								<div className="neco-bar-popover__body">
									<p className="neco-bar-popover__title">
										{ tool.label }
										{ ( device !== 'base' ||
											editState === 'hover' ) && (
											<span className="neco-bar-popover__target">
												{ editState === 'hover'
													? __(
															'ホバー時',
															'wp-neco'
													  )
													: DEVICE_LABELS[ device ] }
											</span>
										) }
									</p>
									{ tool.render( {
										...ctx,
										setAttributes: ( changes ) => {
											const before =
												(
													select(
														'core/block-editor'
													) as any
												 ).getBlockAttributes(
													clientId
												) || {};
											ctx.setAttributes( changes );
											notifyChange(
												clientId,
												tool.label,
												before
											);
										},
									} ) }
									{ tool.panel &&
										! (
											editState === 'hover' &&
											tool.name === 'color'
										) && (
											<Button
												variant="link"
												className="neco-bar-popover__more"
												onClick={ () =>
													revealInSidebar(
														tool.panel!
													)
												}
											>
												{ __(
													'サイドバーで詳しく設定 →',
													'wp-neco'
												) }
											</Button>
										) }
								</div>
							) }
						/>
					);
				} ) }
				<Button
					size="compact"
					icon="admin-generic"
					onClick={ openBlockSettings }
					label={ __( '詳しい設定（サイドバー）', 'wp-neco' ) }
					showTooltip
				>
					{ __( '詳細', 'wp-neco' ) }
				</Button>
			</div>
			<div className="neco-bar__target">
				<Segmented
					label={ __( '編集する画面', 'wp-neco' ) }
					value={ device === 'mobile' ? 'mobile' : 'base' }
					options={ [
						[ 'base', __( 'PC', 'wp-neco' ) ],
						[ 'mobile', __( 'スマホ', 'wp-neco' ) ],
					] }
					onChange={ ( value ) => chooseDevice( value ) }
				/>
				<Segmented< EditState >
					label={ __( '編集する状態', 'wp-neco' ) }
					value={ editState }
					options={ [
						[ 'normal', __( '通常', 'wp-neco' ) ],
						[ 'hover', __( 'ホバー', 'wp-neco' ) ],
					] }
					onChange={ ( value ) => chooseEditState( value ) }
				/>
				{ device === 'tablet' && (
					<span className="neco-bar__badge">
						{ __( 'タブレットを編集中', 'wp-neco' ) }
					</span>
				) }
				{ override && (
					<span className="neco-bar__badge">
						{ sprintf(
							/* translators: %s: device */
							__( '%sで上書き中', 'wp-neco' ),
							DEVICE_LABELS[ device ]
						) }
						<ClearOverride ctx={ ctx } />
					</span>
				) }
				<Button
					size="small"
					icon="no-alt"
					className="neco-bar__close"
					label={ __(
						'デザインバーを閉じる（︙メニューから再表示）',
						'wp-neco'
					) }
					showTooltip
					onClick={ () => setDesignBarEnabled( false ) }
				/>
			</div>
		</div>
	);
}

/** Mounted once per editor: follows the selected block. */
export function DesignBarHost() {
	const on = useEnabled();
	const { clientId, multi, typing, visual, canDesign } = useSelect(
		( s: any ) => {
			const editor = s( 'core/block-editor' );
			const mode =
				s( 'core/editor' )?.getEditorMode?.() ??
				s( 'core/edit-post' )?.getEditorMode?.() ??
				'visual';
			return {
				clientId: editor.getSelectedBlockClientId() as string | null,
				multi: editor.getMultiSelectedBlockClientIds().length > 1,
				typing: editor.isTyping(),
				visual: mode === 'visual',
				canDesign: ! [ 'disabled', 'contentOnly' ].includes(
					editor.getBlockEditingMode?.(
						editor.getSelectedBlockClientId()
					)
				),
			};
		},
		[]
	);

	useCommand( {
		name: 'neco/design-bar',
		label: on
			? __( 'WP-NECO：デザインバーを隠す', 'wp-neco' )
			: __( 'WP-NECO：デザインバーを表示', 'wp-neco' ),
		icon: styles,
		callback: ( { close }: { close: () => void } ) => {
			close();
			setDesignBarEnabled( ! on );
		},
	} );

	const menu = (
		<PluginMoreMenuItem
			icon={ on ? 'hidden' : 'visibility' }
			onClick={ () => setDesignBarEnabled( ! on ) }
		>
			{ on
				? __( 'デザインバーを隠す（WP-NECO）', 'wp-neco' )
				: __( 'デザインバーを表示（WP-NECO）', 'wp-neco' ) }
		</PluginMoreMenuItem>
	);

	if ( ! on || ! clientId || multi || typing || ! visual || ! canDesign ) {
		return menu;
	}
	return (
		<>
			{ menu }
			{ createPortal(
				<Bar key={ clientId } clientId={ clientId } />,
				document.body
			) }
			<SectionInserter clientId={ clientId } />
		</>
	);
}

/**
 * Keep the selected block's own wrapper in its hover look while "ホバー" is chosen (the editor
 * re-renders the wrapper's class list, so the class is added through the block list).
 */
const withHoverState = createHigherOrderComponent( ( BlockListBlock: any ) => {
	function Hovered( props: any ) {
		const state = useEditState();
		if ( state !== 'hover' ) {
			return <BlockListBlock { ...props } />;
		}
		return (
			<BlockListBlock
				{ ...props }
				className={ [ props.className, 'is-neco-hover' ]
					.filter( Boolean )
					.join( ' ' ) }
			/>
		);
	}
	return ( props: any ) =>
		props.isSelected ? (
			<Hovered { ...props } />
		) : (
			<BlockListBlock { ...props } />
		);
}, 'withNecoHoverState' );

export function startDesignBar(): void {
	addFilter(
		'editor.BlockListBlock',
		'neco/design-bar-hover',
		withHoverState
	);
}
