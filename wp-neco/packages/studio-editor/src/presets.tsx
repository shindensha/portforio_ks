/**
 * プリセット (design §7.1.6): apply a bundled or saved block preset to the selected block, or
 * save the block's current settings as "マイプリセット".
 *
 * Applying changes only layout attributes, style and effects — the text, images and links of
 * the block stay. Before applying, the panel lists what will change. One apply is one undo step.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useMemo, useState } from '@wordpress/element';
import { dispatch, select } from '@wordpress/data';
import { createBlock } from '@wordpress/blocks';
import apiFetch from '@wordpress/api-fetch';
import {
	build,
	collect,
	toStructure,
	type StructureNode,
} from './preset-structure';
import { MotionDemo, PresetCompare } from './preset-preview';
import {
	Button,
	CheckboxControl,
	Modal,
	Notice,
	PanelBody,
	TabPanel,
	TextControl,
} from '@wordpress/components';

export interface Preset {
	id: string;
	name: string;
	category: string[];
	description: string;
	targets: string[];
	parts: string[];
	kind?: string;
	attrs?: Record< string, any >;
	style?: Record< string, any >;
	effects?: {
		anim?: any[];
		interact?: any[];
		static?: Record< string, any >;
	};
	requires?: { modules?: string[] };
	/** parts: structure — inner blocks; content moves by role (image / heading / body / button). */
	structure?: StructureNode[];
	roles?: string[];
	/** kind: site — Global Styles partial (settings / styles). */
	site?: { settings?: Record< string, any >; styles?: Record< string, any > };
	source: 'bundled' | 'user';
	postId?: number;
	canEdit?: boolean;
}

let cache: Promise< { canManage: boolean; presets: Preset[] } > | null = null;
export function loadPresets( fresh = false ) {
	if ( ! cache || fresh ) {
		cache = apiFetch( { path: '/neco/v1/presets' } ) as any;
		cache!.catch( () => ( cache = null ) );
	}
	return cache!;
}

/* ------------------------------------------------------------------ Merging */

function isObject( value: unknown ): value is Record< string, any > {
	return !! value && typeof value === 'object' && ! Array.isArray( value );
}

export function deepMerge( base: any, patch: any ): any {
	if ( ! isObject( base ) || ! isObject( patch ) ) {
		return patch === undefined ? base : patch;
	}
	const out: Record< string, any > = { ...base };
	for ( const [ key, value ] of Object.entries( patch ) ) {
		out[ key ] = isObject( value )
			? deepMerge( base[ key ], value )
			: value;
	}
	return out;
}

/**
 * Effect group, mirroring the Motion editor (one effect per group).
 * @param effect
 */
export function groupOf( effect: string ): string {
	if ( effect === 'text.count-up' ) {
		return 'count';
	}
	if ( effect.startsWith( 'click.' ) ) {
		return 'click';
	}
	if ( effect.startsWith( 'hover.' ) ) {
		return 'hover';
	}
	if ( effect.startsWith( 'loop.' ) ) {
		return 'loop';
	}
	const scroll: Record< string, string > = {
		'scroll.parallax': 'parallax',
		'scroll.zoom': 'parallax',
		'scroll.bg-parallax': 'bgParallax',
		'scroll.sticky': 'sticky',
		'scroll.blur-reveal': 'blurReveal',
		'scroll.pin': 'pin',
	};
	return scroll[ effect ] || 'reveal';
}

const GROUP_IDS: Record< string, string > = {
	reveal: 'rv',
	loop: 'lp',
	parallax: 'px',
	bgParallax: 'bg',
	sticky: 'st',
	hover: 'hv',
	blurReveal: 'sr',
	pin: 'pn',
	click: 'ck',
	count: 'ct',
};

/**
 * necoFx with the preset's effects merged in (same group replaced).
 * @param fx
 * @param effects
 */
export function mergeFx( fx: any, effects: Preset[ 'effects' ] ): any {
	if ( ! effects ) {
		return fx;
	}
	const next: any = { v: 1, ...( fx || {} ) };
	for ( const list of [ 'anim', 'interact' ] as const ) {
		for ( const item of effects[ list ] || [] ) {
			const group = groupOf( item.effect );
			const key =
				group === 'hover' || group === 'click' ? 'interact' : 'anim';
			const current = ( next[ key ] || [] ).filter(
				( entry: any ) => groupOf( entry.effect ) !== group
			);
			current.push( { id: GROUP_IDS[ group ] || group, ...item } );
			next[ key ] = current;
		}
	}
	if ( effects.static ) {
		next.static = { ...( next.static || {} ), ...effects.static };
	}
	return next;
}

/**
 * Attribute changes for a preset (content is never touched).
 * @param attributes
 * @param preset
 */
export function changesFor(
	attributes: Record< string, any >,
	preset: Preset
): Record< string, any > {
	const changes: Record< string, any > = {};
	if ( preset.parts.includes( 'layout' ) && preset.attrs ) {
		for ( const [ key, value ] of Object.entries( preset.attrs ) ) {
			changes[ key ] =
				isObject( value ) &&
				isObject( attributes[ key ] ) &&
				key !== 'ratios'
					? deepMerge( attributes[ key ], value )
					: value;
		}
	}
	if ( preset.parts.includes( 'style' ) ) {
		if ( preset.style ) {
			changes.style = deepMerge( attributes.style || {}, preset.style );
		}
		if ( preset.attrs && ! preset.parts.includes( 'layout' ) ) {
			Object.assign( changes, preset.attrs );
		}
	}
	if (
		( preset.parts.includes( 'effects' ) ||
			preset.parts.includes( 'timeline' ) ) &&
		preset.effects
	) {
		changes.necoFx = mergeFx( attributes.necoFx, preset.effects );
		const neco = ( window as any ).neco;
		if (
			! neco?.isValidNecoId?.( attributes.necoId ) &&
			neco?.generateNecoId
		) {
			changes.necoId = neco.generateNecoId();
		}
	}
	return changes;
}

/**
 * The block after applying a preset: attribute changes and, for structure presets, new inner
 * blocks with the current content moved in by role.
 *
 * @param block  Block (clientId, name, attributes, innerBlocks).
 * @param preset Preset.
 */
export function appliedBlock( block: any, preset: Preset ): any {
	const attributes = {
		...block.attributes,
		...changesFor( block.attributes, preset ),
	};
	if (
		! preset.parts.includes( 'structure' ) ||
		! preset.structure?.length
	) {
		return { ...block, attributes };
	}
	const inner = build(
		preset.structure,
		collect( block.innerBlocks || [] ),
		( name, attrs, children ) => createBlock( name, attrs, children )
	);
	return createBlock( block.name, attributes, inner );
}

const LABELS: Array< [ string, string ] > = [
	[ 'style.border.radius', '角丸' ],
	[ 'style.border', '枠線' ],
	[ 'style.shadow', '影' ],
	[ 'style.color.background', '背景色' ],
	[ 'style.color.gradient', 'グラデーション' ],
	[ 'style.color.text', '文字色' ],
	[ 'style.spacing.padding', '内側の余白' ],
	[ 'style.spacing.blockGap', '中の間隔' ],
	[ 'style.typography', '文字の大きさ・行間' ],
];

function effectLabel( id: string ): string {
	const effects: any[] = ( window as any ).necoMotion?.effects || [];
	return effects.find( ( effect ) => effect.id === id )?.label || id;
}

/**
 * Human-readable list of what applying changes.
 * @param preset
 */
export function describeChanges( preset: Preset ): string[] {
	const out: string[] = [];
	const has = ( path: string ) =>
		path
			.split( '.' )
			.slice( 1 )
			.reduce(
				( value: any, key ) => ( value ? value[ key ] : undefined ),
				preset.style
			) !== undefined;
	if ( preset.parts.includes( 'style' ) && preset.style ) {
		const seen = new Set< string >();
		for ( const [ path, label ] of LABELS ) {
			if (
				has( path ) &&
				! [ ...seen ].some( ( done ) => path.startsWith( done ) )
			) {
				out.push( label );
				seen.add( path );
			}
		}
	}
	if ( preset.attrs && Object.keys( preset.attrs ).length ) {
		out.push( __( '並べ方・配置', 'wp-neco' ) );
	}
	for ( const item of [
		...( preset.effects?.anim || [] ),
		...( preset.effects?.interact || [] ),
	] ) {
		out.push(
			effectLabel( item.effect ) +
				( item.timeline ? __( '（タイムライン）', 'wp-neco' ) : '' )
		);
	}
	if ( preset.effects?.static ) {
		out.push( __( '見た目の加工', 'wp-neco' ) );
	}
	if ( preset.parts.includes( 'structure' ) && preset.structure?.length ) {
		out.push(
			__(
				'中のブロックの構成（文章・画像・ボタンは移し替え）',
				'wp-neco'
			)
		);
	}
	return out;
}

/* ------------------------------------------------------------------ Preview swatch */

function cssOf( value: unknown ): string | undefined {
	if ( typeof value !== 'string' ) {
		return undefined;
	}
	const preset = /^var:preset\|([a-z-]+)\|([a-z0-9-]+)$/.exec( value );
	return preset
		? `var(--wp--preset--${ preset[ 1 ] }--${ preset[ 2 ].replace(
				/([0-9])([a-z])/g,
				'$1-$2'
		  ) })`
		: value;
}

function Swatch( { preset }: { preset: Preset } ) {
	const s = preset.style || {};
	const style: Record< string, string | undefined > = {
		borderRadius: cssOf( s.border?.radius ),
		boxShadow: cssOf( s.shadow ),
		background: cssOf( s.color?.gradient ) || cssOf( s.color?.background ),
		color: cssOf( s.color?.text ),
		borderWidth: s.border?.width,
		borderStyle: s.border?.style,
		borderColor: cssOf( s.border?.color ),
	};
	const motion =
		preset.effects?.anim?.[ 0 ]?.effect ||
		preset.effects?.interact?.[ 0 ]?.effect ||
		'';
	const kind = motion.split( '.' )[ 0 ];
	if ( motion ) {
		return (
			<span
				className={ `neco-preset__swatch is-${ kind }` }
				style={ style }
				aria-hidden="true"
			>
				<MotionDemo effect={ motion } />
			</span>
		);
	}
	return (
		<span
			className={ `neco-preset__swatch is-${ kind || 'still' }` }
			style={ style }
			aria-hidden="true"
		>
			{ preset.structure?.length
				? preset.structure
						.slice( 0, 4 )
						.map( ( node, i ) => (
							<i
								key={ i }
								className={ `is-role-${ node.role || 'box' }` }
							/>
						) )
				: null }
			{ ! preset.structure?.length && preset.attrs?.ratios?.base
				? preset.attrs.ratios.base.map( ( r: number, i: number ) => (
						<i key={ i } style={ { flex: r } } />
				  ) )
				: null }
			{ ! preset.structure?.length && ! preset.attrs?.ratios?.base
				? 'Aa'
				: null }
		</span>
	);
}

/* ------------------------------------------------------------------ Save */

const SKIP_ATTRS = [
	'style',
	'necoFx',
	'necoId',
	'necoCss',
	'necoSize',
	'metadata',
	'className',
	'lock',
	'anchor',
];

export function SaveModal( {
	clientId,
	name,
	onClose,
	onSaved,
}: {
	clientId: string;
	name: string;
	onClose: () => void;
	onSaved: () => void;
} ) {
	const attributes =
		( select( 'core/block-editor' ) as any ).getBlockAttributes(
			clientId
		) || {};
	const type = ( select( 'core/blocks' ) as any ).getBlockType( name );
	const layoutAttrs: Record< string, any > = {};
	for ( const [ key, def ] of Object.entries< any >(
		type?.attributes || {}
	) ) {
		const content =
			def.role === 'content' ||
			def.__experimentalRole === 'content' ||
			[ 'html', 'rich-text', 'text', 'attribute', 'query' ].includes(
				def.source
			);
		if (
			! SKIP_ATTRS.includes( key ) &&
			! content &&
			attributes[ key ] !== undefined &&
			key !== 'url' &&
			! /url|id$|alt|caption|content|text|title|href/i.test( key )
		) {
			layoutAttrs[ key ] = attributes[ key ];
		}
	}
	const innerBlocks =
		( select( 'core/block-editor' ) as any ).getBlocks( clientId ) || [];
	const reveal = ( attributes.necoFx?.anim || [] ).find(
		( item: any ) => groupOf( item.effect ) === 'reveal'
	);
	const [ title, setTitle ] = useState( '' );
	const [ category, setCategory ] = useState( '' );
	const [ parts, setParts ] = useState< string[] >( [ 'style', 'effects' ] );
	const [ error, setError ] = useState( '' );
	const toggle = ( part: string, on: boolean ) =>
		setParts(
			on ? [ ...parts, part ] : parts.filter( ( p ) => p !== part )
		);
	const save = async () => {
		const effects: any = attributes.necoFx
			? { ...attributes.necoFx }
			: undefined;
		if ( effects && ! parts.includes( 'timeline' ) ) {
			effects.anim = ( effects.anim || [] ).map(
				( { timeline: _t, ...rest }: any ) => rest
			);
		}
		try {
			await apiFetch( {
				path: '/neco/v1/presets',
				method: 'POST',
				data: {
					preset: {
						name: title,
						category: category
							? [ category ]
							: [ __( 'マイプリセット', 'wp-neco' ) ],
						targets: [ name ],
						parts,
						kind:
							parts.length === 1 && parts[ 0 ] === 'timeline'
								? 'timeline'
								: 'block',
						attrs: parts.includes( 'layout' )
							? layoutAttrs
							: undefined,
						style: parts.includes( 'style' )
							? attributes.style
							: undefined,
						effects:
							parts.includes( 'effects' ) ||
							parts.includes( 'timeline' )
								? effects
								: undefined,
						structure: parts.includes( 'structure' )
							? toStructure( innerBlocks )
							: undefined,
					},
				},
			} );
			onSaved();
			onClose();
		} catch ( e: any ) {
			setError( e?.message || __( '保存できませんでした。', 'wp-neco' ) );
		}
	};
	return (
		<Modal
			title={ __( 'マイプリセットとして保存', 'wp-neco' ) }
			onRequestClose={ onClose }
		>
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '名前', 'wp-neco' ) }
				value={ title }
				onChange={ setTitle }
			/>
			<TextControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( '分類（任意）', 'wp-neco' ) }
				value={ category }
				onChange={ setCategory }
			/>
			<p>
				{ __(
					'含める項目（文章・画像・リンクは含めません）',
					'wp-neco'
				) }
			</p>
			<CheckboxControl
				__nextHasNoMarginBottom
				label={ __( '並べ方・配置', 'wp-neco' ) }
				checked={ parts.includes( 'layout' ) }
				disabled={ ! Object.keys( layoutAttrs ).length }
				onChange={ ( on: boolean ) => toggle( 'layout', on ) }
			/>
			<CheckboxControl
				__nextHasNoMarginBottom
				label={ __( '見た目（色・余白・角丸・影など）', 'wp-neco' ) }
				checked={ parts.includes( 'style' ) }
				disabled={ ! attributes.style }
				onChange={ ( on: boolean ) => toggle( 'style', on ) }
			/>
			<CheckboxControl
				__nextHasNoMarginBottom
				label={ __( '動き・エフェクト', 'wp-neco' ) }
				checked={ parts.includes( 'effects' ) }
				disabled={ ! attributes.necoFx }
				onChange={ ( on: boolean ) => toggle( 'effects', on ) }
			/>
			<CheckboxControl
				__nextHasNoMarginBottom
				label={ __(
					'中のブロックの構成（適用時に文章・画像・ボタンを移し替えます）',
					'wp-neco'
				) }
				checked={ parts.includes( 'structure' ) }
				disabled={ ! innerBlocks.length }
				onChange={ ( on: boolean ) => toggle( 'structure', on ) }
			/>
			<CheckboxControl
				__nextHasNoMarginBottom
				label={ __( 'タイムライン（登場の時間・順番）', 'wp-neco' ) }
				checked={ parts.includes( 'timeline' ) }
				disabled={ ! reveal?.timeline }
				onChange={ ( on: boolean ) => toggle( 'timeline', on ) }
			/>
			{ error && (
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) }
			<div className="neco-preset__modal-actions">
				<Button variant="tertiary" onClick={ onClose }>
					{ __( 'キャンセル', 'wp-neco' ) }
				</Button>
				<Button
					variant="primary"
					disabled={ ! title.trim() || ! parts.length }
					onClick={ save }
				>
					{ __( '保存', 'wp-neco' ) }
				</Button>
			</div>
		</Modal>
	);
}

/* ------------------------------------------------------------------ Panel */

function EmbeddedFrame( {
	className,
	children,
}: {
	title?: string;
	initialOpen?: boolean;
	className?: string;
	children?: any;
} ) {
	return <div className={ `${ className } is-embedded` }>{ children }</div>;
}

/* ---------- Trying a preset on the block (design S3 / E5) ---------- */

let restoreTry: ( () => void ) | null = null;
let tryTimer = 0;

/**
 * Show a preset on the block while the pointer is on it, without an undo step. Presets
 * that rebuild the block's inner structure are only described, not tried.
 *
 * @param clientId Block.
 * @param preset   Preset.
 */
export function tryPreset( clientId: string, preset: Preset ): void {
	window.clearTimeout( tryTimer );
	tryTimer = window.setTimeout( () => {
		stopTrying();
		if (
			preset.parts.includes( 'structure' ) &&
			preset.structure?.length
		) {
			return;
		}
		const editor = select( 'core/block-editor' ) as any;
		const before = editor.getBlockAttributes( clientId ) || {};
		const changes = changesFor( before, preset );
		const original: Record< string, unknown > = {};
		for ( const key of Object.keys( changes ) ) {
			original[ key ] = before[ key ];
		}
		const store = dispatch( 'core/block-editor' ) as any;
		store.__unstableMarkNextChangeAsNotPersistent?.();
		store.updateBlockAttributes( clientId, changes );
		restoreTry = () => {
			store.__unstableMarkNextChangeAsNotPersistent?.();
			store.updateBlockAttributes( clientId, original );
		};
	}, 150 );
}

/** Put the block back after tryPreset(). */
export function stopTrying(): void {
	window.clearTimeout( tryTimer );
	restoreTry?.();
	restoreTry = null;
}

export function PresetPanel( {
	clientId,
	name,
	embedded = false,
}: {
	clientId: string;
	name: string;
	/** Inside the design bar: no panel frame, opened. */
	embedded?: boolean;
} ) {
	const [ data, setData ] = useState< {
		canManage: boolean;
		presets: Preset[];
	} | null >( null );
	const [ pending, setPending ] = useState< Preset | null >( null );
	const [ saving, setSaving ] = useState( false );
	const reload = ( fresh = false ) =>
		loadPresets( fresh )
			.then( setData )
			.catch( () => setData( { canManage: false, presets: [] } ) );
	useEffect( () => {
		reload();
	}, [] );
	useEffect( () => stopTrying, [] );
	const motionOn = Boolean( ( window as any ).necoMotion );
	const list = useMemo(
		() =>
			( data?.presets || [] )
				.filter( ( preset ) => preset.kind !== 'site' )
				.filter(
					( preset ) =>
						preset.kind !== 'timeline' ||
						preset.parts.includes( 'timeline' )
				)
				.filter(
					( preset ) =>
						preset.targets.includes( '*' ) ||
						preset.targets.includes( name )
				),
		[ data, name ]
	);
	const tabs = [
		{
			name: 'layout',
			title: __( 'レイアウト', 'wp-neco' ),
			match: ( p: Preset ) =>
				p.source === 'bundled' && p.category[ 0 ] === 'レイアウト',
		},
		{
			name: 'look',
			title: __( '見た目', 'wp-neco' ),
			match: ( p: Preset ) =>
				p.source === 'bundled' && p.category[ 0 ] === '見た目',
		},
		{
			name: 'motion',
			title: __( '動き', 'wp-neco' ),
			match: ( p: Preset ) =>
				p.source === 'bundled' && p.category[ 0 ] === '動き',
		},
		{
			name: 'mine',
			title: __( 'マイ', 'wp-neco' ),
			match: ( p: Preset ) => p.source === 'user',
		},
	].filter( ( tab ) => list.some( tab.match ) || tab.name === 'mine' );

	const apply = ( preset: Preset ) => {
		const editor = select( 'core/block-editor' ) as any;
		const block = editor.getBlock( clientId );
		if ( ! block ) {
			return;
		}
		if (
			preset.parts.includes( 'structure' ) &&
			preset.structure?.length
		) {
			// One replace = one undo step; the content moves into the new arrangement.
			( dispatch( 'core/block-editor' ) as any ).replaceBlock(
				clientId,
				appliedBlock( block, preset )
			);
		} else {
			( dispatch( 'core/block-editor' ) as any ).updateBlockAttributes(
				clientId,
				changesFor( block.attributes || {}, preset )
			);
		}
		setPending( null );
	};
	const remove = async ( preset: Preset ) => {
		if (
			! preset.postId ||
			// eslint-disable-next-line no-alert -- Confirm intentional deletion of a saved preset; never used for normal editing.
			! window.confirm(
				sprintf(
					/* translators: %s: preset name */ __(
						'「%s」を削除しますか？',
						'wp-neco'
					),
					preset.name
				)
			)
		) {
			return;
		}
		await apiFetch( {
			path: `/neco/v1/presets/${ preset.postId }`,
			method: 'DELETE',
		} );
		reload( true );
	};

	const Frame = embedded ? EmbeddedFrame : PanelBody;
	return (
		<Frame
			title={ __( 'プリセット（WP-NECO）', 'wp-neco' ) }
			initialOpen={ false }
			className="neco-preset-panel"
		>
			{ ! data && <p>{ __( '読み込み中…', 'wp-neco' ) }</p> }
			{ data && pending && (
				<div className="neco-preset__confirm">
					<p>
						<strong>{ pending.name }</strong>
					</p>
					<p>
						{ __( '変更される項目：', 'wp-neco' ) }
						{ describeChanges( pending ).join( '、' ) || '—' }
					</p>
					<p className="description">
						{ __(
							'文章・画像・リンクはそのままです。適用後は通常の設定として変更でき、取り消しで戻せます。',
							'wp-neco'
						) }
					</p>
					<PresetCompare
						clientId={ clientId }
						preset={ pending }
						change={ appliedBlock }
					/>
					<Button
						variant="primary"
						onClick={ () => apply( pending ) }
					>
						{ __( '適用', 'wp-neco' ) }
					</Button>{ ' ' }
					<Button
						variant="tertiary"
						onClick={ () => setPending( null ) }
					>
						{ __( 'やめる', 'wp-neco' ) }
					</Button>
				</div>
			) }
			{ data && ! pending && (
				<TabPanel
					className="neco-preset__tabs"
					tabs={ tabs.map( ( { name: n, title } ) => ( {
						name: n,
						title,
					} ) ) }
				>
					{ ( tab: { name: string } ) => {
						const match =
							tabs.find( ( t ) => t.name === tab.name )?.match ||
							( () => false );
						const items = list.filter( match );
						return (
							<div className="neco-preset__grid">
								{ ! items.length && (
									<p className="description">
										{ __(
											'このブロックに使えるプリセットはまだありません。',
											'wp-neco'
										) }
									</p>
								) }
								{ items.map( ( preset ) => {
									const needsMotion =
										Boolean( preset.effects ) && ! motionOn;
									return (
										<div
											className="neco-preset__item"
											key={ preset.id }
										>
											<button
												type="button"
												className="neco-preset__button"
												disabled={ needsMotion }
												onMouseEnter={ () =>
													tryPreset(
														clientId,
														preset
													)
												}
												onFocus={ () =>
													tryPreset(
														clientId,
														preset
													)
												}
												onMouseLeave={ stopTrying }
												onBlur={ stopTrying }
												title={
													needsMotion
														? __(
																'「動き」モジュールが無効です。',
																'wp-neco'
														  )
														: preset.description
												}
												onClick={ () => {
													stopTrying();
													setPending( preset );
												} }
											>
												<Swatch preset={ preset } />
												<span className="neco-preset__name">
													{ preset.name }
												</span>
											</button>
											{ preset.canEdit && (
												<Button
													size="small"
													isDestructive
													variant="link"
													onClick={ () =>
														remove( preset )
													}
												>
													{ __( '削除', 'wp-neco' ) }
												</Button>
											) }
										</div>
									);
								} ) }
							</div>
						);
					} }
				</TabPanel>
			) }
			{ data?.canManage && ! pending && (
				<Button
					variant="secondary"
					className="neco-preset__save"
					onClick={ () => setSaving( true ) }
				>
					{ __( '現在の設定をマイプリセットに保存', 'wp-neco' ) }
				</Button>
			) }
			{ saving && (
				<SaveModal
					clientId={ clientId }
					name={ name }
					onClose={ () => setSaving( false ) }
					onSaved={ () => reload( true ) }
				/>
			) }
		</Frame>
	);
}
