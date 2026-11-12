/**
 * Header / footer builder (design §7.8.5 "配置のドラッグ編集"). On the top-level group of a
 * header or footer part, the parts inside (logo, site title, menu, search, buttons, language
 * switcher, mega menu…) are shown as chips in slots: header rows (top / main / bottom) with
 * left / center / right, footer columns (1–4) and a bottom row. Drag a chip (or use its arrow
 * buttons) to move it, hide it on phones or PCs, add new parts, then "配置を反映" rebuilds the
 * group's blocks in one undo step. Existing blocks keep all their settings (menus, logos…).
 */
import { __, sprintf } from '@wordpress/i18n';
import { useMemo, useState } from '@wordpress/element';
import { dispatch, select } from '@wordpress/data';
import { cloneBlock, createBlock } from '@wordpress/blocks';
import {
	Button,
	Notice,
	RangeControl,
	SelectControl,
} from '@wordpress/components';

type Kind = 'header' | 'footer';

interface Item {
	key: string;
	clientId?: string;
	name: string;
	attributes?: Record< string, any >;
	row: string;
	slot: number;
	hideMobile: boolean;
	hideDesktop: boolean;
}

const HEADER_ROWS = [
	{ id: 'top', label: '上段（お知らせ・連絡先など）' },
	{ id: 'main', label: 'メイン' },
	{ id: 'bottom', label: '下段（サブメニューなど）' },
];
const SLOTS = [ '左', '中央', '右' ];
const SLOT_IDS = [ 'left', 'center', 'right' ];

const PALETTE: Array< {
	name: string;
	label: string;
	attributes?: Record< string, any >;
} > = [
	{ name: 'core/site-logo', label: 'ロゴ', attributes: { width: 40 } },
	{ name: 'core/site-title', label: 'サイト名', attributes: { level: 0 } },
	{ name: 'core/site-tagline', label: 'キャッチフレーズ' },
	{
		name: 'core/navigation',
		label: 'メニュー',
		attributes: { overlayMenu: 'mobile' },
	},
	{ name: 'neco/mega-menu', label: 'メガメニュー' },
	{
		name: 'core/search',
		label: '検索',
		attributes: {
			buttonPosition: 'button-only',
			buttonUseIcon: true,
			showLabel: false,
		},
	},
	{ name: 'core/buttons', label: 'ボタン（お問い合わせなど）' },
	{ name: 'core/social-links', label: 'SNS アイコン' },
	{ name: 'neco/language-switcher', label: '言語切替' },
	{ name: 'core/paragraph', label: '文章（電話番号・お知らせなど）' },
];

function labelOf( name: string ): string {
	return (
		PALETTE.find( ( p ) => p.name === name )?.label ||
		( select( 'core/blocks' ) as any ).getBlockType( name )?.title ||
		name
	);
}

function classes( attrs: Record< string, any > | undefined ): string[] {
	return String( attrs?.className || '' )
		.split( /\s+/ )
		.filter( Boolean );
}

/**
 * A group that only arranges its children (no own look) is opened up into its children.
 * @param block
 */
function isWrapper( block: any ): boolean {
	if ( block.name !== 'core/group' ) {
		return false;
	}
	const own = classes( block.attributes ).filter(
		( c ) =>
			! /^neco-(hrow|hslot|fcols|fcol|hrow--|hslot--)/.test( c ) &&
			c !== 'is-no-center'
	);
	const style = block.attributes?.style || {};
	return (
		! own.length &&
		! style.color &&
		! style.border &&
		! block.attributes?.backgroundColor &&
		! block.attributes?.gradient
	);
}

/**
 * Items currently in the header / footer, with their row and slot.
 *
 * @param rootId Root group.
 * @param kind   Header or footer.
 */
export function readItems(
	rootId: string,
	kind: Kind
): { items: Item[]; columns: number } {
	const be = select( 'core/block-editor' ) as any;
	const items: Item[] = [];
	let columns = 3;
	const add = ( block: any, row: string, slot: number ) => {
		const cls = classes( block.attributes );
		items.push( {
			key: block.clientId,
			clientId: block.clientId,
			name: block.name,
			row,
			slot,
			hideMobile: cls.includes( 'neco-hide-mobile' ),
			hideDesktop: cls.includes( 'neco-hide-desktop' ),
		} );
	};
	const walk = ( blocks: any[], row: string | null, slot: number | null ) => {
		for ( const block of blocks ) {
			const cls = classes( block.attributes );
			const rowClass = cls.find( ( c ) => c.startsWith( 'neco-hrow--' ) );
			if ( rowClass ) {
				walk( block.innerBlocks, rowClass.slice( 11 ), null );
				continue;
			}
			if ( cls.includes( 'neco-fcols' ) ) {
				columns = block.innerBlocks.length || columns;
				block.innerBlocks.forEach( ( col: any, i: number ) =>
					walk( col.innerBlocks, 'cols', i )
				);
				continue;
			}
			const slotClass = cls.find( ( c ) =>
				c.startsWith( 'neco-hslot--' )
			);
			if ( slotClass ) {
				walk(
					block.innerBlocks,
					row,
					SLOT_IDS.indexOf( slotClass.slice( 12 ) )
				);
				continue;
			}
			if ( isWrapper( block ) && block.innerBlocks.length ) {
				walk( block.innerBlocks, row, slot );
				continue;
			}
			// First time: a sensible default placement.
			let r = row;
			let s = slot;
			if ( r === null ) {
				if ( kind === 'header' ) {
					r = 'main';
					s = [
						'core/site-logo',
						'core/site-title',
						'core/site-tagline',
					].includes( block.name )
						? 0
						: 2;
				} else {
					r =
						block.name === 'core/paragraph' && items.length > 1
							? 'bottom'
							: 'cols';
					s =
						r === 'cols'
							? Math.min(
									2,
									items.filter( ( i ) => i.row === 'cols' )
										.length
							  )
							: 1;
				}
			}
			add( block, r, s ?? 0 );
		}
	};
	walk( be.getBlocks( rootId ), null, null );
	return { items, columns };
}

/**
 * New inner blocks from the arrangement.
 *
 * @param kind    Header or footer.
 * @param items   Items.
 * @param columns Footer columns.
 */
export function buildBlocks(
	kind: Kind,
	items: Item[],
	columns: number
): any[] {
	const be = select( 'core/block-editor' ) as any;
	const blockOf = ( item: Item ) => {
		const source = item.clientId ? be.getBlock( item.clientId ) : null;
		const base = source
			? cloneBlock( source )
			: createBlock( item.name, item.attributes || {} );
		const cls = classes( base.attributes ).filter(
			( c ) => c !== 'neco-hide-mobile' && c !== 'neco-hide-desktop'
		);
		if ( item.hideMobile ) {
			cls.push( 'neco-hide-mobile' );
		}
		if ( item.hideDesktop ) {
			cls.push( 'neco-hide-desktop' );
		}
		base.attributes = {
			...base.attributes,
			className: cls.join( ' ' ) || undefined,
		};
		return base;
	};
	const row = ( id: string ) => {
		const inRow = items.filter( ( i ) => i.row === id );
		if ( ! inRow.length ) {
			return null;
		}
		const center = inRow.some( ( i ) => i.slot === 1 );
		return createBlock(
			'core/group',
			{
				align: 'wide',
				className: `neco-hrow neco-hrow--${ id }${
					center ? '' : ' is-no-center'
				}`,
				layout: { type: 'default' },
			},
			SLOT_IDS.map( ( slotId, slot ) =>
				createBlock(
					'core/group',
					{
						className: `neco-hslot neco-hslot--${ slotId }`,
						layout: {
							type: 'flex',
							flexWrap: 'nowrap',
							justifyContent:
								[ 'left', 'center' ][ slot ] || 'right',
						},
					},
					inRow.filter( ( i ) => i.slot === slot ).map( blockOf )
				)
			)
		);
	};
	if ( kind === 'header' ) {
		return HEADER_ROWS.map( ( r ) => row( r.id ) ).filter( Boolean );
	}
	const cols = createBlock(
		'core/group',
		{
			align: 'wide',
			className: 'neco-fcols',
			layout: { type: 'default' },
			metadata: { name: sprintf( 'フッター（%d列）', columns ) },
		},
		Array.from( { length: columns }, ( _, i ) =>
			createBlock(
				'core/group',
				{
					className: 'neco-fcol',
					layout: { type: 'flex', orientation: 'vertical' },
				},
				items
					.filter( ( it ) => it.row === 'cols' && it.slot === i )
					.map( blockOf )
			)
		)
	);
	return [ cols, row( 'bottom' ) ].filter( Boolean );
}

function Chip( {
	item,
	onMove,
	onToggle,
	onRemove,
}: {
	item: Item;
	onMove: ( dRow: number, dSlot: number ) => void;
	onToggle: ( key: 'hideMobile' | 'hideDesktop' ) => void;
	onRemove: () => void;
} ) {
	return (
		<li
			className={ `neco-builder__chip${
				item.hideMobile ? ' is-hide-mobile' : ''
			}${ item.hideDesktop ? ' is-hide-desktop' : '' }` }
			draggable
			onDragStart={ ( e ) =>
				e.dataTransfer.setData( 'text/neco-item', item.key )
			}
		>
			<span className="neco-builder__name">{ labelOf( item.name ) }</span>
			<span className="neco-builder__tools">
				<Button
					size="small"
					icon="arrow-left-alt2"
					label={ __( '左へ', 'wp-neco' ) }
					onClick={ () => onMove( 0, -1 ) }
				/>
				<Button
					size="small"
					icon="arrow-right-alt2"
					label={ __( '右へ', 'wp-neco' ) }
					onClick={ () => onMove( 0, 1 ) }
				/>
				<Button
					size="small"
					icon="arrow-up-alt2"
					label={ __( '上の段へ', 'wp-neco' ) }
					onClick={ () => onMove( -1, 0 ) }
				/>
				<Button
					size="small"
					icon="arrow-down-alt2"
					label={ __( '下の段へ', 'wp-neco' ) }
					onClick={ () => onMove( 1, 0 ) }
				/>
				<Button
					size="small"
					icon="smartphone"
					isPressed={ item.hideMobile }
					label={
						item.hideMobile
							? __( 'スマホで表示する', 'wp-neco' )
							: __( 'スマホでは隠す', 'wp-neco' )
					}
					onClick={ () => onToggle( 'hideMobile' ) }
				/>
				<Button
					size="small"
					icon="desktop"
					isPressed={ item.hideDesktop }
					label={
						item.hideDesktop
							? __( 'PC で表示する', 'wp-neco' )
							: __( 'PC では隠す', 'wp-neco' )
					}
					onClick={ () => onToggle( 'hideDesktop' ) }
				/>
				<Button
					size="small"
					icon="no-alt"
					label={ __( '取り除く', 'wp-neco' ) }
					onClick={ onRemove }
				/>
			</span>
		</li>
	);
}

export function BuilderPanel( {
	clientId,
	kind,
}: {
	clientId: string;
	kind: Kind;
} ) {
	const initial = useMemo(
		() => readItems( clientId, kind ),
		[ clientId, kind ]
	);
	const [ items, setItems ] = useState< Item[] >( initial.items );
	const [ columns, setColumns ] = useState( initial.columns );
	const [ dirty, setDirty ] = useState( false );
	const [ adding, setAdding ] = useState( '' );

	const rows =
		kind === 'header'
			? HEADER_ROWS.map( ( r ) => ( {
					id: r.id,
					label: r.label,
					slots: SLOTS,
			  } ) )
			: [
					{
						id: 'cols',
						label: 'フッターの列',
						slots: Array.from(
							{ length: columns },
							( _, i ) => `${ i + 1 }列目`
						),
					},
					{
						id: 'bottom',
						label: '最下段（コピーライトなど）',
						slots: SLOTS,
					},
			  ];

	const update = ( next: Item[] ) => {
		setItems( next );
		setDirty( true );
	};
	const moveTo = ( key: string, row: string, slot: number ) =>
		update(
			items.map( ( i ) => ( i.key === key ? { ...i, row, slot } : i ) )
		);
	const nudge = ( item: Item, dRow: number, dSlot: number ) => {
		const r = rows.findIndex( ( x ) => x.id === item.row );
		const nr = Math.max( 0, Math.min( rows.length - 1, r + dRow ) );
		const slots = rows[ nr ].slots.length;
		moveTo(
			item.key,
			rows[ nr ].id,
			Math.max( 0, Math.min( slots - 1, item.slot + dSlot ) )
		);
	};
	const apply = () => {
		( dispatch( 'core/block-editor' ) as any ).replaceInnerBlocks(
			clientId,
			buildBlocks( kind, items, columns ),
			false
		);
		setDirty( false );
	};

	return (
		<div className="neco-builder">
			<p className="components-base-control__help">
				{ __(
					'部品をドラッグするか矢印ボタンで動かし、「配置を反映」を押します。メニューやロゴの設定はそのまま残ります。スマホ・PC のボタンで端末ごとに隠せます。',
					'wp-neco'
				) }
			</p>
			{ kind === 'footer' && (
				<RangeControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '列の数', 'wp-neco' ) }
					min={ 1 }
					max={ 4 }
					value={ columns }
					onChange={ ( n?: number ) => {
						const c = n ?? 3;
						setColumns( c );
						update(
							items.map( ( i ) =>
								i.row === 'cols' && i.slot >= c
									? { ...i, slot: c - 1 }
									: i
							)
						);
					} }
				/>
			) }
			{ rows.map( ( row ) => (
				<div className="neco-builder__row" key={ row.id }>
					<p className="neco-builder__row-label">{ row.label }</p>
					<div
						className="neco-builder__slots"
						style={ {
							gridTemplateColumns: `repeat(${ row.slots.length }, 1fr)`,
						} }
					>
						{ row.slots.map( ( slotLabel, slot ) => (
							<ul
								key={ slot }
								className="neco-builder__slot"
								aria-label={ `${ row.label } ${ slotLabel }` }
								onDragOver={ ( e ) => e.preventDefault() }
								onDrop={ ( e ) => {
									e.preventDefault();
									const key =
										e.dataTransfer.getData(
											'text/neco-item'
										);
									if ( key ) {
										moveTo( key, row.id, slot );
									}
								} }
							>
								<li
									className="neco-builder__slot-label"
									aria-hidden="true"
								>
									{ slotLabel }
								</li>
								{ items
									.filter(
										( i ) =>
											i.row === row.id && i.slot === slot
									)
									.map( ( item ) => (
										<Chip
											key={ item.key }
											item={ item }
											onMove={ ( dr, ds ) =>
												nudge( item, dr, ds )
											}
											onToggle={ ( k ) =>
												update(
													items.map( ( i ) =>
														i.key === item.key
															? {
																	...i,
																	[ k ]: ! i[
																		k
																	],
															  }
															: i
													)
												)
											}
											onRemove={ () =>
												update(
													items.filter(
														( i ) =>
															i.key !== item.key
													)
												)
											}
										/>
									) ) }
							</ul>
						) ) }
					</div>
				</div>
			) ) }
			<div className="neco-builder__add">
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( '部品を追加', 'wp-neco' ) }
					value={ adding }
					options={ [
						{ value: '', label: __( '（選択）', 'wp-neco' ) },
						...PALETTE.filter( ( p ) =>
							( select( 'core/blocks' ) as any ).getBlockType(
								p.name
							)
						).map( ( p ) => ( {
							value: p.name,
							label: p.label,
						} ) ),
					] }
					onChange={ setAdding }
				/>
				<Button
					variant="secondary"
					disabled={ ! adding }
					onClick={ () => {
						const def = PALETTE.find( ( p ) => p.name === adding );
						update( [
							...items,
							{
								key: `new-${ Date.now() }`,
								name: adding,
								attributes: def?.attributes,
								row: kind === 'header' ? 'main' : 'cols',
								slot: kind === 'header' ? 2 : 0,
								hideMobile: false,
								hideDesktop: false,
							},
						] );
						setAdding( '' );
					} }
				>
					{ __( '追加', 'wp-neco' ) }
				</Button>
			</div>
			{ dirty && (
				<Notice status="info" isDismissible={ false }>
					{ __( 'まだ反映していない変更があります。', 'wp-neco' ) }
				</Notice>
			) }
			<Button variant="primary" onClick={ apply } disabled={ ! dirty }>
				{ __( '配置を反映', 'wp-neco' ) }
			</Button>
		</div>
	);
}
