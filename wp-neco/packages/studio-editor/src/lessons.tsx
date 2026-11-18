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
		env: PlainEnv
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
			'見出し→説明→ボタンの順に読まれます。見出しの段（H1→H2→H3）を飛ばさず、大見出し（H1）はページに1つにすると、読み上げ機能や検索にも伝わります。',
			'wp-neco'
		),
		bad: {
			label: __( '見出しの段が飛んでいる', 'wp-neco' ),
			className: 'is-order-bad',
		},
		good: {
			label: __( '段が順にそろっている', 'wp-neco' ),
			className: 'is-order-good',
		},
		suggest: ( tree ) => {
			const headings: Array< { id: string; level: number } > = [];
			const walk = ( ids: string[] ) => {
				for ( const id of ids ) {
					const node = tree.nodes[ id ];
					if ( ! node ) {
						continue;
					}
					if ( node.name === 'core/heading' ) {
						headings.push( {
							id,
							level: Number( node.attributes.level || 2 ),
						} );
					}
					walk( node.children );
				}
			};
			walk( tree.roots );
			const byBlock: Record< string, Record< string, unknown > > = {};
			const list: Suggestion[] = [];
			let previous = 0;
			let seenH1 = false;
			for ( const heading of headings ) {
				let level = heading.level;
				if ( level === 1 && seenH1 ) {
					level = 2;
				}
				if ( previous && level > previous + 1 ) {
					level = previous + 1;
				}
				if ( level === 1 ) {
					seenH1 = true;
				}
				if ( level !== heading.level ) {
					byBlock[ heading.id ] = { level };
					const text = String(
						tree.nodes[ heading.id ].attributes.content || ''
					)
						.replace( /<[^>]+>/g, '' )
						.slice( 0, 20 );
					list.push( {
						label: sprintf(
							/* translators: %s: heading text */
							__( '見出し「%s」の段', 'wp-neco' ),
							text
						),
						before: `H${ heading.level }`,
						after: `H${ level }`,
						clientIds: [ heading.id ],
					} );
				}
				previous = level;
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
		suggest: ( tree, env ) =>
			fromPlan( 'スマホで予約ボタンが見つけやすいか', tree, env ),
	},
	{
		id: 'device',
		title: __( '4. 端末', 'wp-neco' ),
		point: __(
			'スマホでは画面が縦に長く、並んでいたカードは縦に積まれます。スマホだけ間隔を少し詰め、最初の画面にボタンまで入る高さにすると、指で迷わず進めます。PCの見た目は変わりません。',
			'wp-neco'
		),
		bad: {
			label: __( 'スマホで間が空きすぎ・ボタンが画面外', 'wp-neco' ),
			className: 'is-device-bad',
		},
		good: {
			label: __( 'スマホだけ詰めて、ボタンが見える', 'wp-neco' ),
			className: 'is-device-good',
		},
		suggest: ( tree, env ) => {
			const row = findRow( tree, env );
			const parts: string[] = [];
			if ( hero( tree ) ) {
				parts.push( 'スマホではヒーローを画面の高さの3分の2に' );
			}
			if ( row ) {
				parts.push( 'スマホだけカード同士のすき間を少し詰めて' );
			}
			if ( ! parts.length ) {
				return { byBlock: {}, list: [] };
			}
			return fromPlan(
				parts.join( '、' ),
				{ ...tree, selected: row || tree.roots[ 0 ] || '' },
				env
			);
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

	const look = () => {
		const selected =
			(
				select( 'core/block-editor' ) as any
			 ).getSelectedBlockClientId() || '';
		const tree = readTree( selected );
		setResult( lesson.suggest( tree, env ) );
		onSeen();
	};
	const use = () => {
		if ( ! result ) {
			return;
		}
		const editor = select( 'core/block-editor' ) as any;
		const before: Record< string, Record< string, unknown > > = {};
		for ( const [ id, patch ] of Object.entries( result.byBlock ) ) {
			const attributes = editor.getBlockAttributes( id ) || {};
			before[ id ] = Object.fromEntries(
				Object.keys( patch ).map( ( key ) => [
					key,
					attributes[ key ],
				] )
			);
		}
		updateAll( withStableIds( result.byBlock ), true );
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
			{ ! result && ! backup && (
				<Button variant="secondary" onClick={ look }>
					{ __( 'このページで探す', 'wp-neco' ) }
				</Button>
			) }
			{ result && result.list.length === 0 && (
				<p className="neco-lesson__ok" role="status">
					{ __(
						'このページには直す所がありませんでした（よい状態です）。',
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
	const [ spacing, fontSizes ] = useSettings(
		'spacing.spacingSizes',
		'typography.fontSizes'
	) as any[];
	const [ env, setEnv ] = useState< PlainEnv | null >( null );
	useEffect( () => {
		setEnv( makeEnv( spacing, fontSizes ) );
	}, [ spacing, fontSizes ] );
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
