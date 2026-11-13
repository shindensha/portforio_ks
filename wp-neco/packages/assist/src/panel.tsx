/**
 * AIアシスト panel (design §7.7): 相談 / 操作ガイド / CSS・レスポンシブ診断, read-only.
 * The user confirms what is sent (and, the first time per provider, agrees to send it).
 * History stays in this editor session only (up to 20 turns).
 */
import { __ } from '@wordpress/i18n';
import {
	Button,
	CheckboxControl,
	ExternalLink,
	Modal,
	Notice,
	PanelBody,
	SelectControl,
	Spinner,
	TabPanel,
	TextareaControl,
} from '@wordpress/components';
import { useEffect, useMemo, useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import {
	config,
	consent,
	ollamaModels,
	send,
	type ProviderInfo,
	type Turn,
} from './api';
import {
	buildContext,
	contextText,
	diagnose,
	selectedElement,
	type ContextSection,
	type Finding,
} from './context';
import { ProposalCard } from './proposal';

const MODES = [
	{ name: 'consult', title: '相談' },
	{ name: 'guide', title: '操作ガイド' },
	{ name: 'diagnose', title: 'CSS診断' },
	{ name: 'edit', title: '編集支援' },
];

const PLACEHOLDER: Record< string, string > = {
	consult: '例：このセクションをもっと読みやすくするには？',
	guide: '例：見出しの下に余白を入れるには、どこを操作すればいい？',
	diagnose: '例：スマホで横にはみ出す原因は？',
	edit: '例：このカードの余白を狭くして、角を丸くして、見えたときにふわっと出して',
};

// Session-only history (kept while the editor is open, never saved).
const history: Record< string, Turn[] > = {};

function ConsentText( { provider }: { provider: ProviderInfo } ) {
	return (
		<div className="neco-assist__consent">
			{ provider.browser ? (
				<p>
					{ __(
						'送信内容は、このPCで動いている AI サーバーに、このブラウザから直接送られます（サイトのサーバーは経由しません）。',
						'wp-neco'
					) }
				</p>
			) : (
				<p>
					{ __(
						'送信内容は、サイトのサーバーを経由して次の事業者に送られます：',
						'wp-neco'
					) }
					<strong>{ provider.label }</strong>
					{ __(
						'。利用料と送信データの扱いは、サイト運営者とその事業者との契約に従います。',
						'wp-neco'
					) }
				</p>
			) }
			{ provider.id === 'gemini' && config.geminiFree && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'Gemini の無料枠では、送信した内容が Google のサービス改善に使われる場合があります。公開前の内容や個人情報を含めないでください。',
						'wp-neco'
					) }
				</Notice>
			) }
			<p>
				{ __(
					'API キー・パスワード・Cookie・利用者の情報・他の投稿の全文は送信しません。',
					'wp-neco'
				) }
			</p>
		</div>
	);
}

function Findings( { items }: { items: Finding[] } ) {
	if ( ! items.length ) {
		return (
			<p className="neco-assist__muted">
				{ __(
					'この幅では、はみ出しや小さすぎる文字は見つかりませんでした。',
					'wp-neco'
				) }
			</p>
		);
	}
	return (
		<ul className="neco-assist__findings">
			{ items.map( ( f, i ) => (
				<li key={ i } className={ `is-${ f.level }` }>
					{ f.text }
				</li>
			) ) }
		</ul>
	);
}

function Chat( { mode }: { mode: string } ) {
	const usable = config.providers.filter(
		( p ) => p.configured || p.browser
	);
	const [ providerId, setProviderId ] = useState< string >(
		usable.find( ( p ) => p.id === config.provider )?.id ||
			usable.find( ( p ) => p.configured )?.id ||
			''
	);
	const provider = usable.find( ( p ) => p.id === providerId );
	const [ consented, setConsented ] = useState< Record< string, boolean > >(
		() =>
			Object.fromEntries(
				config.providers.map( ( p ) => [ p.id, p.consented ] )
			)
	);
	const [ localModels, setLocalModels ] = useState< string[] >( [] );
	const [ localModel, setLocalModel ] = useState(
		config.providers.find( ( p ) => p.id === 'ollama' )?.model || ''
	);
	const [ localError, setLocalError ] = useState( '' );
	const [ turns, setTurns ] = useState< Turn[] >( history[ mode ] || [] );
	const [ input, setInput ] = useState(
		() => ( window as any ).__necoAssistAsk || ''
	);
	// "一言で直す" hands phrases it did not understand to Assist (design S4 / E6).
	useEffect( () => {
		( window as any ).__necoAssistAsk = '';
		const onAsk = ( event: Event ) =>
			setInput( String( ( event as CustomEvent ).detail?.text || '' ) );
		window.addEventListener( 'neco-assist-ask', onAsk );
		return () => window.removeEventListener( 'neco-assist-ask', onAsk );
	}, [] );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ preview, setPreview ] = useState< {
		sections: ContextSection[];
	} | null >( null );
	const [ chosen, setChosen ] = useState< Record< string, boolean > >( {} );
	const [ agree, setAgree ] = useState( false );

	const selected = useSelect(
		( s ) =>
			( s( 'core/block-editor' ) as any ).getSelectedBlockClientId() as
				| string
				| null,
		[]
	);
	const [ findings, setFindings ] = useState< Finding[] >( [] );
	useEffect( () => {
		if ( mode !== 'diagnose' || ! selected ) {
			setFindings( [] );
			return;
		}
		const t = window.setTimeout(
			() => setFindings( diagnose( selectedElement( selected ) ) ),
			300
		);
		return () => window.clearTimeout( t );
	}, [ mode, selected ] );

	useEffect( () => {
		history[ mode ] = turns;
	}, [ mode, turns ] );

	useEffect( () => {
		if ( providerId !== 'ollama' ) {
			return;
		}
		ollamaModels( config.ollamaUrl )
			.then( ( list ) => {
				setLocalModels( list );
				setLocalError( '' );
				if ( ! localModel && list.length ) {
					setLocalModel( list[ 0 ] );
				}
			} )
			.catch( () =>
				setLocalError(
					__(
						'ローカルの AI サーバーに接続できませんでした。起動しているか、このサイトのオリジンが許可されているかを確認してください。',
						'wp-neco'
					)
				)
			);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ providerId ] );

	const context = useMemo(
		() => ( preview ? contextText( preview.sections, chosen ) : '' ),
		[ preview, chosen ]
	);
	const nextTurns: Turn[] = useMemo(
		() =>
			[ ...turns, { role: 'user' as const, text: input.trim() } ].slice(
				-config.maxTurns * 2
			),
		[ turns, input ]
	);
	const chars =
		context.length + nextTurns.reduce( ( n, t ) => n + t.text.length, 0 );

	if ( ! usable.length ) {
		return (
			<Notice status="info" isDismissible={ false }>
				{ __( 'AI の接続先が設定されていません。', 'wp-neco' ) }{ ' ' }
				{ config.canManage ? (
					<ExternalLink href={ config.settingsUrl }>
						{ __( '接続先を設定する', 'wp-neco' ) }
					</ExternalLink>
				) : (
					__( '管理者に設定を依頼してください。', 'wp-neco' )
				) }
			</Notice>
		);
	}

	const openPreview = async () => {
		const built = await buildContext( mode, input );
		setChosen(
			Object.fromEntries( built.sections.map( ( s ) => [ s.id, s.on ] ) )
		);
		setPreview( { sections: built.sections } );
		setAgree( false );
		setError( '' );
	};

	const submit = async () => {
		if ( ! provider ) {
			return;
		}
		setBusy( true );
		setError( '' );
		try {
			if ( ! consented[ provider.id ] ) {
				await consent( provider.id );
				setConsented( { ...consented, [ provider.id ]: true } );
			}
			const sent = nextTurns;
			setPreview( null );
			setTurns( sent );
			setInput( '' );
			const answer = await send(
				provider,
				localModel,
				mode,
				context,
				sent
			);
			setTurns(
				[ ...sent, { role: 'assistant' as const, text: answer } ].slice(
					-config.maxTurns * 2
				)
			);
		} catch ( e: any ) {
			setError( e?.message || String( e ) );
		} finally {
			setBusy( false );
		}
	};

	const needsConsent = provider && ! consented[ provider.id ];
	const modelName = provider?.browser ? localModel : provider?.model || '';
	const canSend =
		!! provider &&
		!! input.trim() &&
		chars <= config.maxChars &&
		( ! needsConsent || agree ) &&
		( provider.id !== 'ollama' || !! localModel );

	return (
		<div className="neco-assist">
			<SelectControl
				label={ __( '接続先', 'wp-neco' ) }
				value={ providerId }
				options={ usable.map( ( p ) => ( {
					value: p.id as string,
					label: p.label,
				} ) ) }
				onChange={ ( v: string ) => setProviderId( v ) }
				__nextHasNoMarginBottom
			/>
			{ providerId === 'ollama' &&
				( localError ? (
					<Notice status="warning" isDismissible={ false }>
						{ localError }
					</Notice>
				) : (
					<SelectControl
						label={ __( 'モデル（このPC）', 'wp-neco' ) }
						value={ localModel }
						options={ [
							{ value: '', label: __( '（選択）', 'wp-neco' ) },
							...localModels.map( ( m ) => ( {
								value: m,
								label: m,
							} ) ),
						] }
						onChange={ ( v: string ) => setLocalModel( v ) }
						__nextHasNoMarginBottom
					/>
				) ) }

			{ mode === 'diagnose' && (
				<div className="neco-assist__local">
					<strong>
						{ __( 'この幅での自動チェック', 'wp-neco' ) }
					</strong>
					{ selected ? (
						<Findings items={ findings } />
					) : (
						<p className="neco-assist__muted">
							{ __(
								'診断するブロックを選んでください。',
								'wp-neco'
							) }
						</p>
					) }
				</div>
			) }

			<div className="neco-assist__log" aria-live="polite">
				{ turns.map( ( t, i ) => (
					<div
						key={ i }
						className={ `neco-assist__turn is-${ t.role }` }
					>
						{ t.text }
						{ mode === 'edit' && t.role === 'assistant' && (
							<ProposalCard text={ t.text } />
						) }
					</div>
				) ) }
				{ busy && <Spinner /> }
			</div>
			{ error && (
				<Notice status="error" onRemove={ () => setError( '' ) }>
					{ error }
				</Notice>
			) }
			<TextareaControl
				label={ __( '質問', 'wp-neco' ) }
				value={ input }
				placeholder={ PLACEHOLDER[ mode ] }
				onChange={ setInput }
				rows={ 3 }
				__nextHasNoMarginBottom
			/>
			<div className="neco-assist__actions">
				<Button
					variant="primary"
					disabled={ busy || ! input.trim() || ! provider }
					onClick={ openPreview }
				>
					{ __( '送信内容を確認', 'wp-neco' ) }
				</Button>
				{ !! turns.length && (
					<Button
						variant="tertiary"
						disabled={ busy }
						onClick={ () => setTurns( [] ) }
					>
						{ __( '履歴を消す', 'wp-neco' ) }
					</Button>
				) }
			</div>
			<p className="neco-assist__muted">
				{ __(
					'AI はページを変更しません。回答を参考に、ご自身で操作してください。履歴はこの画面を閉じると消えます。',
					'wp-neco'
				) }
			</p>

			{ preview && provider && (
				<Modal
					title={ __( '送信内容の確認', 'wp-neco' ) }
					onRequestClose={ () => setPreview( null ) }
					className="neco-assist__modal"
				>
					<p>
						{ __( '送信先：', 'wp-neco' ) }
						<strong>{ provider.label }</strong>
						{ modelName ? `（${ modelName }）` : '' }
					</p>
					<p>{ __( '含める文脈：', 'wp-neco' ) }</p>
					{ preview.sections.map( ( s ) => (
						<CheckboxControl
							key={ s.id }
							label={ s.label }
							checked={ !! chosen[ s.id ] }
							onChange={ ( v: boolean ) =>
								setChosen( { ...chosen, [ s.id ]: v } )
							}
							__nextHasNoMarginBottom
						/>
					) ) }
					<p>
						{ __(
							'実際に送る内容（会話の履歴を含む）：',
							'wp-neco'
						) }
					</p>
					<pre className="neco-assist__preview">
						{ [
							context ? `【文脈】\n${ context }` : '',
							...nextTurns.map(
								( t ) =>
									`【${
										t.role === 'user' ? '質問' : '回答'
									}】\n${ t.text }`
							),
						]
							.filter( Boolean )
							.join( '\n\n' ) }
					</pre>
					<p
						className={
							chars > config.maxChars ? 'neco-assist__over' : ''
						}
					>
						{ `${ chars } / ${ config.maxChars } 文字` }
						{ chars > config.maxChars &&
							__(
								'（上限を超えています。文脈の項目を外すか、履歴を消してください）',
								'wp-neco'
							) }
					</p>
					<p className="neco-assist__muted">
						{ __(
							'スクリーンショットは送信しません。',
							'wp-neco'
						) }
					</p>
					{ needsConsent && (
						<>
							<ConsentText provider={ provider } />
							<CheckboxControl
								label={ __(
									'上記を理解して、この送信先に送ることに同意します',
									'wp-neco'
								) }
								checked={ agree }
								onChange={ setAgree }
								__nextHasNoMarginBottom
							/>
						</>
					) }
					<div className="neco-assist__actions">
						<Button
							variant="primary"
							disabled={ ! canSend || busy }
							onClick={ submit }
						>
							{ __( '送信する', 'wp-neco' ) }
						</Button>
						<Button
							variant="tertiary"
							onClick={ () => setPreview( null ) }
						>
							{ __( 'やめる', 'wp-neco' ) }
						</Button>
					</div>
				</Modal>
			) }
		</div>
	);
}

export default function Panel() {
	return (
		<PanelBody>
			<TabPanel className="neco-assist__tabs" tabs={ MODES }>
				{ ( tab ) => <Chat key={ tab.name } mode={ tab.name } /> }
			</TabPanel>
			{ config.canManage && (
				<p>
					<ExternalLink href={ config.settingsUrl }>
						{ __( '接続先と上限の設定', 'wp-neco' ) }
					</ExternalLink>
				</p>
			) }
		</PanelBody>
	);
}
