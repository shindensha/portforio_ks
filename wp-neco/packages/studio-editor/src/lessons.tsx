/**
 * 「デザインの教材」 (presentation release §4): four short lessons — まとまり, 読む順番,
 * 行動先, 端末 — each with
 *   - 比べる:            a small before / after example of the principle,
 *   - このページで使う:  the changes it suggests for the page being edited (the same change
 *                        proposals as 「一言で直す」, applied in one undo step),
 *   - 戻す:              puts the blocks back as they were before 「使う」.
 * Progress (見た / 使った) is kept per user (user meta neco_lessons).
 *
 * Pages made from a site template carry the reason of each section (「このデザインの
 * 理由」, post meta _neco_builder_sections); it is listed on top with a link to the
 * lesson it belongs to.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useMemo, useState } from '@wordpress/element';
import { dispatch, select, useSelect } from '@wordpress/data';
import { useSettings } from '@wordpress/block-editor';
import { Button, PanelBody } from '@wordpress/components';
import apiFetch from '@wordpress/api-fetch';
import {
	DEVICE_LABEL,
	patches,
	plan,
	type PlainChange,
	type PlainEnv,
	type PlainTree,
} from './design-bar/plain';
import {
	makeEnv,
	readTree,
	updateAll,
	useOutline,
	withStableIds,
} from './design-bar/quick-fix-tool';
import { chooseDevice } from '../../editor-core/src/editing-context';
import { cardRow, hero } from './design-bar/plain';

type LessonId = 'group' | 'order' | 'action' | 'device';

interface Suggestion {
	label: string;
	before: string;
	after: string;
	clientIds: string[];
}

interface Lesson {
	id: LessonId;
	title: string;
	point: string;
	bad: { label: string; className: string };
	good: { label: string; className: string };
	/** Changes for the page: per block attribute patches and their description. */
	suggest: (
		tree: PlainTree,
		env: PlainEnv,
		background?: string
	) => {
		byBlock: Record< string, Record< string, unknown > >;
		list: Suggestion[];
	};
}

/**
 * The first row of cards on the page (the selected one when it is a row).
 *
 * @param tree Tree.
 * @param env  Environment.
 */
function findRow( tree: PlainTree, env: PlainEnv ): string | undefined {
	const own = tree.selected ? cardRow( tree, env )?.clientId : undefined;
	if ( own ) {
		return own;
	}
	return Object.values( tree.nodes ).find(
		( node ) =>
			cardRow( { ...tree, selected: node.clientId }, env )?.clientId ===
			node.clientId
	)?.clientId;
}

function fromPlan( text: string, tree: PlainTree, env: PlainEnv ) {
	const result = plan( text, tree, env );
	const changes: PlainChange[] = [];
	const groups = new Set< string >();
	for ( const change of result.changes ) {
		if ( change.group ) {
			if ( groups.has( change.group ) ) {
				continue;
			}
			groups.add( change.group );
		}
		changes.push( change );
	}
	return {
		byBlock: patches( changes, tree, env ),
		list: changes.map( ( change ) => ( {
			label: `${ change.target } › ${ change.property }（${
				DEVICE_LABEL[ change.device ]
			}）`,
			before: change.beforeLabel,
			after: change.afterLabel,
			clientIds: change.clientIds,
		} ) ),
	};
}

function whiteContrast( hex: string ): string {
	const channels = [ 1, 3, 5 ].map( ( start ) => {
		const value = parseInt( hex.slice( start, start + 2 ), 16 ) / 255;
		return value <= 0.04045
			? value / 12.92
			: ( ( value + 0.055 ) / 1.055 ) ** 2.4;
	} );
	return (
		1.05 /
		( 0.05 +
			0.2126 * channels[ 0 ] +
			0.7152 * channels[ 1 ] +
			0.0722 * channels[ 2 ] )
	).toFixed( 1 );
}

const LESSONS: Lesson[] = [
	{
		id: 'group',
		title: __( '1. まとまり', 'wp-neco' ),
		point: __(
			'近くにあるものは仲間に見えます。カードの中の余白を、カード同士の間隔より広くすると、1枚ずつのまとまりがはっきりします。',
			'wp-neco'
		),
		bad: {
			label: __( '中が窮屈で、隣と区別しにくい', 'wp-neco' ),
			className: 'is-group-bad',
		},
		good: {
			label: __( '中はゆったり、間はほどよく', 'wp-neco' ),
			className: 'is-group-good',
		},
		suggest: ( tree, env ) => {
			const row = findRow( tree, env );
			if ( ! row ) {
				return { byBlock: {}, list: [] };
			}
			return fromPlan(
				'カードの中をゆったりさせて',
				{ ...tree, selected: row },
				env
			);
		},
	},
	{
		id: 'order',
		title: __( '2. 読む順番', 'wp-neco' ),
		point: __(
			'見出しの段を保ったまま文字の大小で読む順番を示し、本文の行間を広げます。適用後はPCとスマホで読み比べてください。',
			'wp-neco'
		),
		bad: {
			label: __( '見出しと本文が同じ大きさで行間も狭い', 'wp-neco' ),
			className: 'is-order-bad',
		},
		good: {
			label: __( '見出しを大きく、本文の行間を広く', 'wp-neco' ),
			className: 'is-order-good',
		},
		suggest: ( tree ) => {
			const nodes = Object.values( tree.nodes );
			const byBlock: Record< string, Record< string, unknown > > = {};
			const list: Suggestion[] = [];
			for ( const name of [ 'core/heading', 'core/paragraph' ] ) {
				const node =
					nodes.find(
						( n ) => n.clientId === tree.selected && n.name === name
					) || nodes.find( ( n ) => n.name === name );
				if ( ! node ) {
					continue;
				}
				const heading = name === 'core/heading';
				const fontSize = heading ? '2rem' : '1rem';
				const lineHeight = heading ? '1.25' : '1.7';
				const style = node.attributes.style || {};
				const typography = style.typography || {};
				byBlock[ node.clientId ] = {
					fontSize: undefined,
					style: {
						...style,
						typography: { ...typography, fontSize, lineHeight },
					},
				};
				list.push( {
					label: heading
						? '見出し（サイズ・行間）'
						: '本文（サイズ・行間）',
					before: [
						typography.fontSize ||
							node.attributes.fontSize ||
							'継承',
						typography.lineHeight || '継承',
					].join( ' / ' ),
					after: fontSize + ' / ' + lineHeight,
					clientIds: [ node.clientId ],
				} );
			}
			return { byBlock, list };
		},
	},
	{
		id: 'action',
		title: __( '3. 行動先', 'wp-neco' ),
		point: __(
			'読み終えた人に「次に何をすればいいか」を1つに絞って見せます。いちばん押してほしいボタン（予約など）は塗りつぶしにし、最初の画面と最後の両方に置きます。',
			'wp-neco'
		),
		bad: {
			label: __( '枠線だけで背景に溶ける', 'wp-neco' ),
			className: 'is-action-bad',
		},
		good: {
			label: __( '塗りつぶしで目に入る', 'wp-neco' ),
			className: 'is-action-good',
		},
		suggest: ( tree, env, background = '#1e3a5f' ) => {
			const buttons = Object.values( tree.nodes ).filter(
				( n ) =>
					n.name === 'core/button' &&
					/予約|問い合わせ|book|reserv|contact/i.test(
						String( n.attributes.text || '' )
					)
			);
			const byBlock: Record< string, Record< string, unknown > > = {};
			const list: Suggestion[] = [];
			for ( const node of buttons ) {
				const attrs = node.attributes;
				const style = attrs.style || {};
				byBlock[ node.clientId ] = {
					backgroundColor: undefined,
					textColor: undefined,
					gradient: undefined,
					style: {
						...style,
						color: {
							...style.color,
							gradient: undefined,
							background,
							text: '#ffffff',
						},
					},
				};
				list.push( {
					label: String( attrs.text ).replace( /<[^>]+>/g, '' ),
					before:
						style.color?.background ||
						attrs.backgroundColor ||
						'継承',
					after: background + ' / #ffffff',
					clientIds: [ node.clientId ],
				} );
			}
			return { byBlock, list };
		},
	},
	{
		id: 'device',
		title: __( '4. 端末', 'wp-neco' ),
		point: __(
			'ヒーローの最低高を画面の70%に、本文の最大幅を720pxにします。長い文章を入れて高さが伸びることと、スマホで本文の幅が親に収まることを比べてください。',
			'wp-neco'
		),
		bad: {
			label: __( '本文が画面の端まで広がる', 'wp-neco' ),
			className: 'is-device-bad',
		},
		good: {
			label: __( '本文幅に上限があり、長文で高さが伸びる', 'wp-neco' ),
			className: 'is-device-good',
		},
		suggest: ( tree, env ) => {
			const target = hero( tree );
			const body = Object.values( tree.nodes ).find(
				( n ) => n.name === 'core/paragraph'
			);
			const height = target
				? fromPlan(
						'ヒーローの高さを70svhに',
						{ ...tree, selected: target.clientId },
						env
				  )
				: { byBlock: {}, list: [] };
			const width = body
				? fromPlan(
						'本文は親幅いっぱい、最大720px',
						{ ...tree, selected: body.clientId },
						env
				  )
				: { byBlock: {}, list: [] };
			return {
				byBlock: {
					...( target ? height.byBlock : {} ),
					...width.byBlock,
				},
				list: [ ...( target ? height.list : [] ), ...width.list ],
			};
		},
	},
];

type Progress = Partial< Record< LessonId, 'seen' | 'used' > >;

function useProgress(): [
	Progress,
	( id: LessonId, value: 'seen' | 'used' ) => void,
] {
	const [ progress, setProgress ] = useState< Progress >( {} );
	useEffect( () => {
		apiFetch< any >( { path: '/wp/v2/users/me?context=edit' } )
			.then( ( user ) => {
				const saved = user?.meta?.neco_lessons;
				if ( saved && typeof saved === 'object' ) {
					setProgress( saved );
				}
			} )
			.catch( () => {} );
	}, [] );
	const mark = ( id: LessonId, value: 'seen' | 'used' ) => {
		if ( progress[ id ] === 'used' || progress[ id ] === value ) {
			return;
		}
		const next = { ...progress, [ id ]: value };
		setProgress( next );
		apiFetch( {
			path: '/wp/v2/users/me',
			method: 'POST',
			data: { meta: { neco_lessons: next } },
		} ).catch( () => {} );
	};
	return [ progress, mark ];
}

function LessonCard( {
	lesson,
	env,
	state,
	onSeen,
	onUsed,
}: {
	lesson: Lesson;
	env: PlainEnv;
	state?: 'seen' | 'used';
	onSeen: () => void;
	onUsed: () => void;
} ) {
	const [ result, setResult ] = useState< ReturnType<
		Lesson[ 'suggest' ]
	> | null >( null );
	const [ backup, setBackup ] = useState< Record<
		string,
		Record< string, unknown >
	> | null >( null );
	useOutline(
		result ? result.list.flatMap( ( item ) => item.clientIds ) : []
	);

	const [ background, setBackground ] = useState( '#1e3a5f' );
	const look = () => {
		const selected =
			(
				select( 'core/block-editor' ) as any
			 ).getSelectedBlockClientId() || '';
		const tree = readTree( selected );
		setResult( lesson.suggest( tree, env, background ) );
		onSeen();
	};
	const use = () => {
		if ( ! result ) {
			return;
		}
		const editor = select( 'core/block-editor' ) as any;
		const before: Record< string, Record< string, unknown > > = {};
		const changes = withStableIds( result.byBlock );
		for ( const [ id, patch ] of Object.entries( changes ) ) {
			const attributes = editor.getBlockAttributes( id ) || {};
			before[ id ] = Object.fromEntries(
				Object.keys( patch ).map( ( key ) => [
					key,
					attributes[ key ],
				] )
			);
		}
		updateAll( changes, true );
		setBackup( before );
		setResult( null );
		onUsed();
	};
	const revert = () => {
		if ( backup ) {
			updateAll( backup, true );
			setBackup( null );
		}
	};

	return (
		<PanelBody
			title={ `${ lesson.title }${
				( state === 'used' && ' ✓' ) ||
				( state === 'seen' && ' ・' ) ||
				''
			}` }
			initialOpen={ false }
			onToggle={ ( open: boolean ) => open && onSeen() }
		>
			<p className="neco-lesson__point">{ lesson.point }</p>
			<div
				className="neco-lesson__compare"
				role="group"
				aria-label={ __( '比べる', 'wp-neco' ) }
			>
				<figure
					className={ `neco-lesson__mock ${ lesson.bad.className }` }
				>
					<div aria-hidden="true">
						<i />
						<i />
						<i />
					</div>
					<figcaption>✕ { lesson.bad.label }</figcaption>
				</figure>
				<figure
					className={ `neco-lesson__mock ${ lesson.good.className }` }
				>
					<div aria-hidden="true">
						<i />
						<i />
						<i />
					</div>
					<figcaption>○ { lesson.good.label }</figcaption>
				</figure>
			</div>
			{ lesson.id === 'action' && ! backup && (
				<fieldset>
					<legend>
						{ __(
							'予約ボタンの配色と文字のコントラスト比',
							'wp-neco'
						) }
					</legend>
					{ [
						[ '#1e3a5f', '紺色' ],
						[ '#7c2d12', '赤茶色' ],
					].map( ( [ color, label ] ) => (
						<label
							key={ color }
							htmlFor={ `neco-palette-${ color.slice( 1 ) }` }
						>
							<input
								type="radio"
								id={ `neco-palette-${ color.slice( 1 ) }` }
								name="neco-lesson-palette"
								checked={ background === color }
								onChange={ () => {
									setBackground( color );
									setResult( null );
								} }
							/>
							<span
								style={ {
									backgroundColor: color,
									color: '#ffffff',
									padding: '0.25em',
								} }
							>
								{ label }・予約
							</span>{ ' ' }
							{ whiteContrast( color ) }:1
						</label>
					) ) }
				</fieldset>
			) }
			{ ( lesson.id === 'order' || lesson.id === 'device' ) && (
				<div>
					<Button
						variant="link"
						onClick={ () => chooseDevice( 'base' ) }
					>
						{ __( 'PCで比較', 'wp-neco' ) }
					</Button>
					<Button
						variant="link"
						onClick={ () => chooseDevice( 'mobile' ) }
					>
						{ __( 'スマホで比較', 'wp-neco' ) }
					</Button>
				</div>
			) }
			{ ! result && ! backup && (
				<Button variant="secondary" onClick={ look }>
					{ __( 'このページで探す', 'wp-neco' ) }
				</Button>
			) }
			{ result && result.list.length === 0 && (
				<p className="neco-lesson__ok" role="status">
					{ __(
						'この課題で調整できるブロックが見つかりませんでした。',
						'wp-neco'
					) }
				</p>
			) }
			{ result && result.list.length > 0 && (
				<>
					<ul className="neco-lesson__changes">
						{ result.list.map( ( item, i ) => (
							<li key={ i }>
								<b>{ item.label }</b>
								<span>
									{ item.before } →{ ' ' }
									<strong>{ item.after }</strong>
								</span>
							</li>
						) ) }
					</ul>
					<Button variant="primary" onClick={ use }>
						{ __( 'このページで使う', 'wp-neco' ) }
					</Button>{ ' ' }
					<Button
						variant="tertiary"
						onClick={ () => setResult( null ) }
					>
						{ __( 'やめる', 'wp-neco' ) }
					</Button>
				</>
			) }
			{ backup && (
				<p className="neco-lesson__ok" role="status">
					{ __( '使いました。', 'wp-neco' ) }{ ' ' }
					<Button variant="link" onClick={ revert }>
						{ __( '戻す', 'wp-neco' ) }
					</Button>
				</p>
			) }
		</PanelBody>
	);
}

interface Why {
	section: string;
	label: string;
	why: string;
	lesson: LessonId;
}

function DesignReasons() {
	const raw = useSelect(
		( s: any ) =>
			s( 'core/editor' )?.getEditedPostAttribute?.( 'meta' )
				?._neco_builder_sections || '',
		[]
	);
	const list = useMemo< Why[] >( () => {
		try {
			const parsed = JSON.parse( raw || '[]' );
			return Array.isArray( parsed ) ? parsed : [];
		} catch {
			return [];
		}
	}, [ raw ] );
	if ( ! list.length ) {
		return null;
	}
	const choose = ( section: string ) => {
		const doc =
			document.querySelector< HTMLIFrameElement >(
				'iframe[name="editor-canvas"]'
			)?.contentDocument || document;
		const element = doc.getElementById( section );
		const block = element?.closest( '[data-block]' ) as HTMLElement | null;
		const id = block?.getAttribute( 'data-block' );
		if ( id ) {
			( dispatch( 'core/block-editor' ) as any ).selectBlock( id );
			block?.scrollIntoView( { block: 'center' } );
		}
	};
	const title = ( id: LessonId ) =>
		LESSONS.find( ( lesson ) => lesson.id === id )?.title || '';
	return (
		<PanelBody title={ __( 'このデザインの理由', 'wp-neco' ) } initialOpen>
			<ul className="neco-lesson__why">
				{ list.map( ( item ) => (
					<li key={ item.section }>
						<b>{ item.label }</b>
						<span>{ item.why }</span>
						<span className="neco-lesson__links">
							<Button
								variant="link"
								onClick={ () => choose( item.section ) }
							>
								{ __( 'このまとまりを選ぶ', 'wp-neco' ) }
							</Button>
							{ item.lesson && (
								<small>
									{ sprintf(
										/* translators: %s: lesson */
										__( '関係する教材：%s', 'wp-neco' ),
										title( item.lesson )
									) }
								</small>
							) }
						</span>
					</li>
				) ) }
			</ul>
		</PanelBody>
	);
}

/** Sidebar content: reasons of a template page, then the lessons. */
export function LessonsPanel() {
	const [ spacing, fontSizes, palette ] = useSettings(
		'spacing.spacingSizes',
		'typography.fontSizes',
		'color.palette'
	) as any[];
	const [ env, setEnv ] = useState< PlainEnv | null >( null );
	useEffect( () => {
		setEnv( makeEnv( spacing, fontSizes, palette ) );
	}, [ spacing, fontSizes, palette ] );
	const [ progress, mark ] = useProgress();
	const done = LESSONS.filter(
		( lesson ) => progress[ lesson.id ] === 'used'
	).length;
	return (
		<div className="neco-lessons">
			<DesignReasons />
			<p className="neco-lessons__progress">
				{ sprintf(
					/* translators: 1: done, 2: total */
					__( '使った教材：%1$d / %2$d', 'wp-neco' ),
					done,
					LESSONS.length
				) }
			</p>
			{ env &&
				LESSONS.map( ( lesson ) => (
					<LessonCard
						key={ lesson.id }
						lesson={ lesson }
						env={ env }
						state={ progress[ lesson.id ] }
						onSeen={ () => mark( lesson.id, 'seen' ) }
						onUsed={ () => mark( lesson.id, 'used' ) }
					/>
				) ) }
		</div>
	);
}
