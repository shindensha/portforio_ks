/**
 * "＋ セクションを追加" (design S3 / E5): a button under the top-level section that holds the
 * selected block. It opens a gallery of the block patterns (theme, WP-NECO scene patterns and
 * others) with PC / phone thumbnails, a search and the pattern categories; choosing one
 * inserts it right after that section (one undo step).
 */
import { __, sprintf } from '@wordpress/i18n';
import { Button, Modal, SearchControl, Spinner } from '@wordpress/components';
import { BlockPreview } from '@wordpress/block-editor';
import { cloneBlock, createBlock, parse } from '@wordpress/blocks';
import { dispatch, select, useSelect } from '@wordpress/data';
import { createPortal, useEffect, useMemo, useState } from '@wordpress/element';
import { blockElement, canvas } from '../drag/handles';
import { appliedBlock, loadPresets, type Preset } from '../presets';

const PAGE = 12;

interface Pattern {
	name: string;
	title: string;
	content: string;
	categories?: string[];
	keywords?: string[];
	description?: string;
	inserter?: boolean;
	postTypes?: string[];
	/** WP-NECO structure presets carry ready blocks instead of markup. */
	blocks?: any[];
}

const PRESET_CATEGORY = 'neco-structure-presets';

/**
 * Structure presets (layout with inner blocks) as gallery entries (design E5): built on a
 * fresh block of the preset's first target, with placeholder content.
 * @param presets
 */
function structurePatterns( presets: Preset[] ): Pattern[] {
	return presets
		.filter(
			( preset ) =>
				preset.kind !== 'site' &&
				preset.parts.includes( 'structure' ) &&
				( preset.structure?.length ?? 0 ) > 0
		)
		.map( ( preset ) => {
			const target =
				preset.targets.find( ( name ) => name !== '*' ) || 'core/group';
			try {
				return {
					name: `neco-preset/${ preset.id }`,
					title: preset.name,
					description: preset.description,
					content: '',
					categories: [ PRESET_CATEGORY ],
					keywords: preset.category,
					blocks: [ appliedBlock( createBlock( target ), preset ) ],
				};
			} catch {
				return null;
			}
		} )
		.filter( Boolean ) as Pattern[];
}

function PatternTile( {
	pattern,
	phone,
	onPick,
}: {
	pattern: Pattern;
	phone: boolean;
	onPick: () => void;
} ) {
	const blocks = useMemo(
		() => pattern.blocks ?? parse( pattern.content ),
		[ pattern ]
	);
	return (
		<button
			type="button"
			className="neco-sections__tile"
			onClick={ onPick }
			aria-label={ pattern.title }
		>
			<span
				className={
					'neco-sections__thumb' + ( phone ? ' is-phone' : '' )
				}
				aria-hidden="true"
			>
				<BlockPreview
					blocks={ blocks }
					viewportWidth={ phone ? 390 : 1200 }
				/>
			</span>
			<span className="neco-sections__name">{ pattern.title }</span>
		</button>
	);
}

function Gallery( {
	onPick,
	onClose,
}: {
	onPick: ( pattern: Pattern ) => void;
	onClose: () => void;
} ) {
	const postType = useSelect(
		( s: any ) => s( 'core/editor' )?.getCurrentPostType?.() ?? '',
		[]
	);
	const { patterns, categories } = useSelect( ( s: any ) => {
		const core = s( 'core' );
		return {
			patterns: ( core.getBlockPatterns?.() ?? null ) as Pattern[] | null,
			categories: ( core.getBlockPatternCategories?.() ?? [] ) as Array< {
				name: string;
				label: string;
			} >,
		};
	}, [] );
	const [ presets, setPresets ] = useState< Pattern[] >( [] );
	useEffect( () => {
		loadPresets()
			.then( ( loaded: any ) =>
				setPresets( structurePatterns( loaded?.presets || [] ) )
			)
			.catch( () => setPresets( [] ) );
	}, [] );
	const [ query, setQuery ] = useState( '' );
	const [ category, setCategory ] = useState( '' );
	const [ phone, setPhone ] = useState( false );
	const [ limit, setLimit ] = useState( PAGE );

	const usable = useMemo(
		() => [
			...presets,
			...( patterns || [] ).filter(
				( pattern ) =>
					pattern.inserter !== false &&
					( ! pattern.postTypes?.length ||
						pattern.postTypes.includes( postType ) )
			),
		],
		[ patterns, presets, postType ]
	);
	const chips = [
		...( presets.length
			? [
					{
						name: PRESET_CATEGORY,
						label: __( 'WP-NECO の構成プリセット', 'wp-neco' ),
					},
			  ]
			: [] ),
		...categories,
	];
	const used = new Set( usable.flatMap( ( p ) => p.categories || [] ) );
	const shown = usable.filter( ( pattern ) => {
		const q = query.trim().toLowerCase();
		if ( q ) {
			return `${ pattern.title } ${ pattern.description || '' } ${ (
				pattern.keywords || []
			).join( ' ' ) }`
				.toLowerCase()
				.includes( q );
		}
		return ! category || ( pattern.categories || [] ).includes( category );
	} );

	useEffect( () => setLimit( PAGE ), [ query, category ] );

	return (
		<Modal
			title={ __( 'セクションを追加', 'wp-neco' ) }
			onRequestClose={ onClose }
			className="neco-sections"
			size="large"
		>
			<div className="neco-sections__tools">
				<SearchControl
					__nextHasNoMarginBottom
					label={ __( 'セクションを探す', 'wp-neco' ) }
					placeholder={ __(
						'例：料金、お問い合わせ、ヒーロー',
						'wp-neco'
					) }
					value={ query }
					onChange={ setQuery }
				/>
				<div className="neco-bar__segmented" role="group">
					<button
						type="button"
						className={ ! phone ? 'is-selected' : '' }
						aria-pressed={ ! phone }
						onClick={ () => setPhone( false ) }
					>
						{ __( 'PC', 'wp-neco' ) }
					</button>
					<button
						type="button"
						className={ phone ? 'is-selected' : '' }
						aria-pressed={ phone }
						onClick={ () => setPhone( true ) }
					>
						{ __( 'スマホ', 'wp-neco' ) }
					</button>
				</div>
			</div>
			{ ! query && (
				<div className="neco-gallery__filters">
					<button
						type="button"
						className={
							'neco-gallery__chip' +
							( category === '' ? ' is-selected' : '' )
						}
						onClick={ () => setCategory( '' ) }
					>
						{ __( 'すべて', 'wp-neco' ) }
					</button>
					{ chips
						.filter( ( item ) => used.has( item.name ) )
						.map( ( item ) => (
							<button
								key={ item.name }
								type="button"
								className={
									'neco-gallery__chip' +
									( category === item.name
										? ' is-selected'
										: '' )
								}
								onClick={ () => setCategory( item.name ) }
							>
								{ item.label }
							</button>
						) ) }
				</div>
			) }
			{ patterns === null && <Spinner /> }
			<div className="neco-sections__grid">
				{ shown.slice( 0, limit ).map( ( pattern ) => (
					<PatternTile
						key={ pattern.name }
						pattern={ pattern }
						phone={ phone }
						onPick={ () => onPick( pattern ) }
					/>
				) ) }
			</div>
			{ patterns !== null && ! shown.length && (
				<p className="neco-bar-note">
					{ __( '該当するセクションがありません。', 'wp-neco' ) }
				</p>
			) }
			{ shown.length > limit && (
				<Button
					variant="secondary"
					onClick={ () => setLimit( limit + PAGE ) }
				>
					{ sprintf(
						/* translators: %d: remaining number */
						__( 'さらに表示（残り %d 件）', 'wp-neco' ),
						shown.length - limit
					) }
				</Button>
			) }
		</Modal>
	);
}

/**
 * The button under the selected block's top-level section, and the gallery.
 *
 * @param props
 * @param props.clientId Selected block.
 */
export function SectionInserter( { clientId }: { clientId: string } ) {
	const rootId = useSelect(
		( s: any ) =>
			s( 'core/block-editor' ).getBlockHierarchyRootClientId(
				clientId
			) as string,
		[ clientId ]
	);
	const [ open, setOpen ] = useState( false );
	const [ position, setPosition ] = useState< {
		left: number;
		top: number;
	} | null >( null );

	useEffect( () => {
		let frame = 0;
		let last = '';
		const loop = () => {
			const element = blockElement( rootId );
			const frameEl = canvas().frame;
			const frameRect = frameEl?.getBoundingClientRect();
			const rect = element?.getBoundingClientRect();
			let next: { left: number; top: number } | null = null;
			if ( rect ) {
				const offsetY = frameRect?.top ?? 0;
				const offsetX = frameRect?.left ?? 0;
				const bottom = rect.bottom + offsetY;
				const visibleTop = Math.max( 0, frameRect?.top ?? 0 );
				const visibleBottom = Math.min(
					window.innerHeight,
					frameRect?.bottom ?? window.innerHeight
				);
				if ( bottom > visibleTop && bottom < visibleBottom ) {
					// Right end of the section's bottom edge, clear of the design bar (left).
					next = {
						left: offsetX + rect.right - 12,
						top: bottom,
					};
				}
			}
			const key = next ? `${ next.left },${ next.top }` : '';
			if ( key !== last ) {
				last = key;
				setPosition( next );
			}
			frame = window.requestAnimationFrame( loop );
		};
		frame = window.requestAnimationFrame( loop );
		return () => window.cancelAnimationFrame( frame );
	}, [ rootId ] );

	const insert = ( pattern: Pattern ) => {
		const editor = select( 'core/block-editor' ) as any;
		const parent = editor.getBlockRootClientId( rootId ) || '';
		const index = editor.getBlockIndex( rootId );
		( dispatch( 'core/block-editor' ) as any ).insertBlocks(
			pattern.blocks
				? pattern.blocks.map( ( block ) => cloneBlock( block ) )
				: parse( pattern.content ),
			index + 1,
			parent
		);
		setOpen( false );
	};

	if ( ! rootId ) {
		return null;
	}
	return (
		<>
			{ position &&
				createPortal(
					<button
						type="button"
						className="neco-section-add"
						style={ { left: position.left, top: position.top } }
						onClick={ () => setOpen( true ) }
					>
						{ __( '＋ セクションを追加', 'wp-neco' ) }
					</button>,
					document.body
				) }
			{ open && (
				<Gallery onPick={ insert } onClose={ () => setOpen( false ) } />
			) }
		</>
	);
}
