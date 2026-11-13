/**
 * WP-NECO クイック挿入 (design §7.1.7): the core quick inserter shows a 4 × 3 grid while
 * its search box is empty — the top row holds the blocks chosen in settings, the next two
 * rows the most used blocks that can be inserted at that spot.
 *
 * Inserting is left to core: the grid types the block's name into the core search box and
 * presses the matching core result, so replacing an empty paragraph, inserting between
 * blocks or into a group behaves exactly as core does.
 *
 * Optionally (setting "プリセットも候補に含める") a fourth row offers NECO block presets:
 * the block is inserted with the preset already applied (structure presets with their
 * arrangement and empty content).
 */
import { createRoot } from '@wordpress/element';
import { dispatch, select } from '@wordpress/data';
import { createBlock } from '@wordpress/blocks';
import { changesFor, loadPresets, type Preset } from './presets';
import { build } from './preset-structure';
import { BlockIcon } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';
import { data } from './data';

const COLUMNS = 4;
const TOTAL = 12;
const MIN_ITEMS = 7;
const PANEL = '.block-editor-inserter__quick-inserter';
// Core's result buttons. The WP-NECO grid reuses core's class for its look, so exclude it.
const NATIVE_ITEM = '.block-editor-block-types-list__item:not(.neco-qi__item)';
const STORE = 'core/block-editor';

interface Item {
	id: string;
	name: string;
	title: string;
	icon: any;
	frecency: number;
	isDisabled?: boolean;
	preset?: Preset;
	block?: string;
}

let presetCache: Preset[] = [];

/**
 * Preset candidates insertable at a spot: bundled block presets for a specific block
 * (layout and structure first), at most one row.
 *
 * @param root Root client id of the insertion point.
 */
function presetItems( root: string | null ): Item[] {
	if ( ! data.quickInserter.presets ) {
		return [];
	}
	const editor = select( STORE ) as any;
	const out: Item[] = [];
	const ranked = [ ...presetCache ]
		.filter(
			( p ) => p.source === 'bundled' && p.kind !== 'site' && ! p.effects
		)
		.sort(
			( a, b ) =>
				Number( b.parts.includes( 'structure' ) ) -
				Number( a.parts.includes( 'structure' ) )
		);
	for ( const preset of ranked ) {
		const block = preset.targets.find(
			( t ) => t !== '*' && editor.canInsertBlockType?.( t, root )
		);
		if ( ! block ) {
			continue;
		}
		const type = ( select( 'core/blocks' ) as any ).getBlockType( block );
		out.push( {
			id: `preset:${ preset.id }`,
			name: block,
			title: preset.name,
			icon: type?.icon?.src || 'layout',
			frecency: 0,
			preset,
			block,
		} );
		if ( out.length >= COLUMNS ) {
			break;
		}
	}
	return out;
}

/**
 * Insert a block with a preset applied at the insertion point.
 * @param panel
 * @param item
 */
function insertPreset( panel: Element, item: Item ): void {
	if ( ! item.preset || ! item.block ) {
		return;
	}
	const editor = select( STORE ) as any;
	const point = editor.getBlockInsertionPoint?.() || {};
	const selected = editor.getSelectedBlockClientId();
	const root = point.rootClientId ?? rootClientId();
	let index = point.index;
	if ( index === undefined && selected ) {
		index = editor.getBlockIndex( selected ) + 1;
	}
	const preset = item.preset;
	const inner = preset.structure?.length
		? build(
				preset.structure,
				{
					image: [],
					heading: [],
					body: [],
					button: [],
					other: [],
					order: [],
				},
				( name, attrs, children ) =>
					createBlock( name, attrs, children )
		  )
		: [];
	const block = createBlock( item.block, changesFor( {}, preset ), inner );
	// Replace an empty paragraph the inserter was opened from, as core does.
	const current = selected ? editor.getBlock( selected ) : null;
	if (
		current?.name === 'core/paragraph' &&
		! current.attributes?.content &&
		editor.getBlockRootClientId( selected ) === ( root ?? '' )
	) {
		( dispatch( STORE ) as any ).replaceBlock( selected, block );
	} else {
		( dispatch( STORE ) as any ).insertBlock(
			block,
			index,
			root ?? undefined
		);
	}
	// Close the popover.
	searchInput( panel )?.dispatchEvent(
		new KeyboardEvent( 'keydown', { key: 'Escape', bubbles: true } )
	);
}

function pick( panel: Element, item: Item ): void {
	if ( item.preset ) {
		insertPreset( panel, item );
	} else {
		insertThroughCore( panel, item );
	}
}

function canvasDocuments(): Document[] {
	const docs = [ document ];
	document.querySelectorAll( 'iframe' ).forEach( ( frame ) => {
		try {
			if ( frame.contentDocument ) {
				docs.push( frame.contentDocument );
			}
		} catch {
			// Cross-origin frame.
		}
	} );
	return docs;
}

/** Where the quick inserter was opened: between blocks, an appender, or next to the selection. */
function rootClientId(): string | null {
	const editor = select( STORE ) as any;
	if ( editor.isBlockInsertionPointVisible?.() ) {
		return editor.getBlockInsertionPoint()?.rootClientId ?? null;
	}
	for ( const doc of canvasDocuments() ) {
		const toggle = doc.querySelector(
			'.block-list-appender [aria-expanded="true"], .block-editor-default-block-appender [aria-expanded="true"], .block-editor-button-block-appender[aria-expanded="true"]'
		);
		if ( toggle ) {
			return (
				toggle
					.closest( '[data-block]' )
					?.getAttribute( 'data-block' ) ?? null
			);
		}
	}
	const selected = editor.getSelectedBlockClientId();
	return selected ? editor.getBlockRootClientId( selected ) : null;
}

function items( root: string | null ): Item[] {
	const all = (
		( select( STORE ) as any ).getInserterItems( root ) as Item[]
	 ).filter( ( item ) => ! item.isDisabled );
	const byId = new Map( all.map( ( item ) => [ item.id, item ] ) );
	const fixed = data.quickInserter.fixed
		.map( ( id ) => byId.get( id ) )
		.filter( Boolean ) as Item[];
	const rest = all
		.filter( ( item ) => ! fixed.includes( item ) )
		.sort( ( a, b ) => ( b.frecency || 0 ) - ( a.frecency || 0 ) );
	return [ ...fixed, ...rest ].slice( 0, TOTAL );
}

function allItems( root: string | null ): Item[] {
	return [ ...items( root ), ...presetItems( root ) ];
}

function searchInput( panel: Element ): HTMLInputElement | null {
	return panel.querySelector< HTMLInputElement >(
		'input[type="search"], .block-editor-inserter__search input'
	);
}

function setNativeValue( input: HTMLInputElement, value: string ): void {
	const setter = Object.getOwnPropertyDescriptor(
		HTMLInputElement.prototype,
		'value'
	)?.set;
	setter?.call( input, value );
	input.dispatchEvent( new Event( 'input', { bubbles: true } ) );
}

function insertThroughCore( panel: Element, item: Item ): void {
	const input = searchInput( panel );
	if ( ! input ) {
		return;
	}
	panel.classList.add( 'neco-qi-busy' );
	setNativeValue( input, item.title );
	const started = Date.now();
	const tryClick = () => {
		const match = Array.from(
			panel.querySelectorAll< HTMLElement >( NATIVE_ITEM )
		).find(
			( el ) =>
				el
					.querySelector(
						'.block-editor-block-types-list__item-title'
					)
					?.textContent?.trim() === item.title
		);
		if ( match ) {
			match.click();
			return;
		}
		if ( Date.now() - started < 1500 ) {
			window.setTimeout( tryClick, 40 );
		} else {
			// Core did not offer the block (should not happen): restore the panel.
			setNativeValue( input, '' );
			panel.classList.remove( 'neco-qi-busy' );
		}
	};
	tryClick();
}

let gridCounter = 0;

function Grid( {
	panel,
	list,
	prefix,
}: {
	panel: Element;
	list: Item[];
	prefix: string;
} ) {
	const fixedCount = Math.min( data.quickInserter.fixed.length, COLUMNS );
	const blocks = list.filter( ( item ) => ! item.preset );
	const presets = list.filter( ( item ) => item.preset );
	const rows = [
		blocks.slice( 0, fixedCount ),
		blocks.slice( fixedCount ),
		presets,
	];
	const labels = [
		__( '固定したブロック', 'wp-neco' ),
		__( 'よく使うブロック', 'wp-neco' ),
		__( 'プリセット', 'wp-neco' ),
	];
	let index = 0;
	return (
		<div
			className="neco-qi"
			id={ `${ prefix }-list` }
			role="listbox"
			aria-label={ __( 'ブロックを追加', 'wp-neco' ) }
		>
			{ rows.map( ( row, rowIndex ) =>
				row.length ? (
					<div
						key={ rowIndex }
						role="group"
						className={ `neco-qi__grid${
							rowIndex === 0 && fixedCount
								? ' neco-qi__grid--fixed'
								: ''
						}${ rowIndex === 2 ? ' neco-qi__grid--presets' : '' }` }
						aria-label={ labels[ rowIndex ] }
					>
						{ row.map( ( item ) => {
							const position = index++;
							// Focus stays in the core search box (the popover closes when focus
							// moves into another React tree): mouse clicks do not take focus and
							// the keyboard reaches these options through aria-activedescendant.
							return (
								<div
									key={ item.id }
									id={ `${ prefix }-${ position }` }
									role="option"
									aria-selected="false"
									tabIndex={ -1 }
									data-index={ position }
									className="neco-qi__item block-editor-block-types-list__item components-button"
									onMouseDown={ ( event ) =>
										event.preventDefault()
									}
									onClick={ () => pick( panel, item ) }
									onKeyDown={ () => undefined }
								>
									<span className="block-editor-block-types-list__item-icon">
										<BlockIcon
											icon={ item.icon }
											showColors
										/>
									</span>
									<span className="block-editor-block-types-list__item-title neco-qi__title">
										{ item.title }
									</span>
								</div>
							);
						} ) }
					</div>
				) : null
			) }
		</div>
	);
}

/**
 * Arrow keys and Enter in the search box move through and pick from the grid.
 * @param panel
 * @param input
 * @param list
 * @param prefix
 */
function keyboard(
	panel: Element,
	input: HTMLInputElement,
	list: Item[],
	prefix: string
): void {
	let active = -1;
	const setActive = ( next: number ) => {
		panel.querySelectorAll( '.neco-qi__item' ).forEach( ( el ) => {
			const isActive =
				Number( ( el as HTMLElement ).dataset.index ) === next;
			el.classList.toggle( 'is-active', isActive );
			el.setAttribute( 'aria-selected', isActive ? 'true' : 'false' );
		} );
		active = next;
		if ( next >= 0 ) {
			input.setAttribute(
				'aria-activedescendant',
				`${ prefix }-${ next }`
			);
		} else {
			input.removeAttribute( 'aria-activedescendant' );
		}
	};
	input.setAttribute( 'aria-controls', `${ prefix }-list` );
	input.addEventListener(
		'keydown',
		( event ) => {
			if ( ! panel.classList.contains( 'neco-qi-on' ) ) {
				return;
			}
			const moves: Record< string, number > = {
				ArrowRight: 1,
				ArrowLeft: -1,
				ArrowDown: COLUMNS,
				ArrowUp: -COLUMNS,
			};
			if ( event.key in moves ) {
				event.preventDefault();
				event.stopPropagation();
				let start = active;
				if ( active < 0 ) {
					start = event.key === 'ArrowUp' ? list.length : -1;
				}
				setActive(
					Math.min(
						list.length - 1,
						Math.max( 0, start + moves[ event.key ] )
					)
				);
			} else if ( event.key === 'Enter' && active >= 0 ) {
				event.preventDefault();
				event.stopPropagation();
				pick( panel, list[ active ] );
			}
		},
		true
	);
	input.addEventListener( 'input', () => setActive( -1 ) );
}

function enhance( panel: Element ): void {
	if ( panel.classList.contains( 'neco-qi-panel' ) ) {
		return;
	}
	const list = allItems( rootClientId() );
	if ( list.length < MIN_ITEMS ) {
		return; // Few choices here: keep the core layout.
	}
	panel.classList.add( 'neco-qi-panel' );
	const host = document.createElement( 'div' );
	host.className = 'neco-qi-host';
	const search = panel.querySelector( '.block-editor-inserter__search' );
	( search?.parentElement ?? panel ).insertBefore(
		host,
		search?.nextSibling ?? null
	);
	const prefix = `neco-qi-${ ++gridCounter }`;
	createRoot( host ).render(
		<Grid panel={ panel } list={ list } prefix={ prefix } />
	);

	const input = searchInput( panel );
	const sync = () => panel.classList.toggle( 'neco-qi-on', ! input?.value );
	input?.addEventListener( 'input', sync );
	if ( input ) {
		keyboard( panel, input, list, prefix );
	}
	sync();
}

export function startQuickInserter(): void {
	if ( ! data.quickInserter.enabled ) {
		return;
	}
	if ( data.quickInserter.presets ) {
		loadPresets()
			.then( ( res ) => ( presetCache = res.presets || [] ) )
			.catch( () => ( presetCache = [] ) );
	}
	const observer = new MutationObserver( () => {
		document.querySelectorAll( PANEL ).forEach( enhance );
	} );
	observer.observe( document.body, { childList: true, subtree: true } );
}
