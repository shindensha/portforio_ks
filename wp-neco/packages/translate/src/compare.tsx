/**
 * 「並べて確認」 (presentation release §5): the original and a translation side by side at
 * the same width (PC, or phone where one toggles between them in place).
 *
 * On the translation, buttons and headings of the content are measured: a button that wraps
 * to more lines than in the original, text wider than its box, or text cut by its box are
 * listed — the reservation button first — with 「見る」 (scrolls both previews to it) and
 * shortening proposals or a hand-written text. Only the text of the link changes: its
 * address and formatting stay as they are.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useRef, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	Modal,
	Notice,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import type { Prepared } from './api';

type Width = 'pc' | 'phone';

const WIDTH: Record< Width, number > = { pc: 1280, phone: 390 };
const ACTION =
	/予約|申し?込|問い?合わ?せ|購入|注文|相談|来店|reserv|book|contact|order|buy/i;

export interface Issue {
	index: number;
	kind: 'wrap' | 'overflow' | 'clip';
	text: string;
	source: string;
	action: boolean;
	lines: number;
	sourceLines: number;
}

const KIND_LABEL: Record< Issue[ 'kind' ], string > = {
	wrap: __( '折り返し', 'wp-neco' ),
	overflow: __( 'はみ出し', 'wp-neco' ),
	clip: __( '切れ', 'wp-neco' ),
};

/**
 * Buttons of the content area of a previewed page.
 * @param doc
 */
function buttons( doc: Document | null | undefined ): HTMLElement[] {
	if ( ! doc ) {
		return [];
	}
	const root =
		doc.querySelector( '.wp-block-post-content' ) ||
		doc.querySelector( '.entry-content' ) ||
		doc.querySelector( 'main' ) ||
		doc.body;
	return Array.from(
		root.querySelectorAll< HTMLElement >( '.wp-block-button__link' )
	);
}

function lines( element: HTMLElement ): number {
	const view = element.ownerDocument.defaultView;
	if ( ! view ) {
		return 1;
	}
	const style = view.getComputedStyle( element );
	const line =
		parseFloat( style.lineHeight ) ||
		parseFloat( style.fontSize ) * 1.4 ||
		20;
	const padding =
		parseFloat( style.paddingTop ) + parseFloat( style.paddingBottom );
	return Math.max(
		1,
		Math.round(
			( element.getBoundingClientRect().height - padding ) / line
		)
	);
}

/**
 * Problems of the translation's buttons, compared with the original.
 *
 * @param source      Original page.
 * @param translation Translated page.
 */
export function measure(
	source: Document | null | undefined,
	translation: Document | null | undefined
): Issue[] {
	const a = buttons( source );
	const b = buttons( translation );
	const out: Issue[] = [];
	b.forEach( ( element, index ) => {
		const original = a[ index ];
		const text = ( element.textContent || '' ).trim();
		const sourceText = ( original?.textContent || '' ).trim();
		const view = element.ownerDocument.defaultView;
		const width = element.ownerDocument.documentElement.clientWidth;
		const rect = element.getBoundingClientRect();
		const now = lines( element );
		const before = original ? lines( original ) : 1;
		const style = view?.getComputedStyle( element );
		const base = {
			index,
			text,
			source: sourceText,
			action: ACTION.test( sourceText ) || ACTION.test( text ),
			lines: now,
			sourceLines: before,
		};
		if (
			element.scrollWidth > element.clientWidth + 1 ||
			rect.right > width + 1 ||
			rect.left < -1
		) {
			out.push( { ...base, kind: 'overflow' } );
		} else if (
			style &&
			/hidden|clip/.test( style.overflow + style.textOverflow ) &&
			element.scrollHeight > element.clientHeight + 1
		) {
			out.push( { ...base, kind: 'clip' } );
		} else if ( now > before ) {
			out.push( { ...base, kind: 'wrap' } );
		}
	} );
	return out.sort( ( x, y ) => Number( y.action ) - Number( x.action ) );
}

const SHORT_EN: Array< [ RegExp, string ] > = [
	[
		/^(make|book) an? (reservation|appointment)( now| here| online)?$/i,
		'Book now',
	],
	[ /reserv(e|ation)/i, 'Book' ],
	[ /^(please )?contact us( here| now)?$/i, 'Contact' ],
	[ /^(click here to |please )?(see|view) (the |our )?menu$/i, 'Menu' ],
	[ /^(learn|find out|read) more( about .*)?$/i, 'More' ],
	[ /^(see|view) (more )?details$/i, 'Details' ],
	[ /^(get|request) a (free )?(quote|estimate)$/i, 'Get a quote' ],
	[ /^(apply|sign up|register)( now| here| today)?$/i, '$1' ],
];

/**
 * Shorter texts for a button (the first proposals are the shortest that keep the meaning).
 *
 * @param text Button text.
 * @param lang Target language.
 */
export function shorten( text: string, lang: string ): string[] {
	const out = new Set< string >();
	const trimmed = text.trim();
	if ( /^en/.test( lang ) ) {
		for ( const [ pattern, value ] of SHORT_EN ) {
			if ( pattern.test( trimmed ) ) {
				out.add(
					trimmed
						.replace( pattern, value )
						.replace( /^\w/, ( c ) => c.toUpperCase() )
				);
			}
		}
	}
	const simpler = trimmed
		.replace( /\s*[（(][^）)]*[）)]\s*/g, ' ' )
		.replace(
			/^(please|kindly|click here to|bitte|veuillez|por favor)\s+/i,
			''
		)
		.replace( /\s+(here|now|today|online)$/i, '' )
		.replace( /\s+and\s+/gi, ' & ' )
		.replace( /\s{2,}/g, ' ' )
		.trim();
	if ( simpler && simpler !== trimmed ) {
		out.add( simpler.replace( /^\w/, ( c ) => c.toUpperCase() ) );
	}
	const words = simpler.split( /\s+/ );
	if ( words.length > 2 ) {
		out.add( words.slice( 0, 2 ).join( ' ' ) );
	}
	out.delete( trimmed );
	return Array.from( out ).filter( Boolean ).slice( 0, 3 );
}

function escapeHtml( text: string ): string {
	return text
		.replace( /&/g, '&amp;' )
		.replace( /</g, '&lt;' )
		.replace( />/g, '&gt;' );
}

/**
 * Content with the text of the n-th button link replaced (links with inner markup are not
 * changed: they are edited by hand).
 *
 * @param content Saved content.
 * @param index   Button index in the content.
 * @param text    New text.
 */
export function replaceButton(
	content: string,
	index: number,
	text: string
): string | null {
	let n = -1;
	let done = false;
	const next = content.replace(
		/(<a\b[^>]*class="[^"]*wp-block-button__link[^"]*"[^>]*>)([\s\S]*?)(<\/a>)/g,
		( match, open, inner, close ) => {
			n += 1;
			if ( n !== index || /<[a-z]/i.test( inner ) ) {
				return match;
			}
			done = true;
			return `${ open }${ escapeHtml( text ) }${ close }`;
		}
	);
	return done ? next : null;
}

function hideChrome( frame: HTMLIFrameElement | null ) {
	const doc = frame?.contentDocument;
	if ( ! doc?.head ) {
		return;
	}
	const style = doc.createElement( 'style' );
	style.textContent =
		'#wpadminbar{display:none!important}html{margin-top:0!important}.neco-tr-flash{outline:3px solid #f0a020!important;outline-offset:3px}';
	doc.head.appendChild( style );
}

function flash( frame: HTMLIFrameElement | null, index: number ) {
	const element = buttons( frame?.contentDocument )[ index ];
	if ( ! element ) {
		return;
	}
	element.scrollIntoView( { block: 'center' } );
	element.classList.add( 'neco-tr-flash' );
	window.setTimeout(
		() => element.classList.remove( 'neco-tr-flash' ),
		2400
	);
}

export function CompareModal( {
	data,
	lang,
	onClose,
	onSaved,
}: {
	data: Prepared;
	lang: string;
	onClose: () => void;
	onSaved: () => void;
} ) {
	const languages = Object.keys( data.translations ).filter(
		( slug ) => data.translations[ slug ]?.preview
	);
	const [ slug, setSlug ] = useState( lang );
	const [ width, setWidth ] = useState< Width >( 'pc' );
	const [ showing, setShowing ] = useState< 'source' | 'translation' >(
		'translation'
	);
	const [ issues, setIssues ] = useState< Issue[] | null >( null );
	const [ loaded, setLoaded ] = useState( 0 );
	const [ reload, setReload ] = useState( 0 );
	const [ own, setOwn ] = useState< Record< number, string > >( {} );
	const [ error, setError ] = useState( '' );
	const [ saving, setSaving ] = useState( false );
	const [ content, setContent ] = useState(
		data.translations[ lang ]?.content || ''
	);
	const left = useRef< HTMLIFrameElement >( null );
	const right = useRef< HTMLIFrameElement >( null );
	const translation = data.translations[ slug ];
	const name =
		data.languages.find( ( item ) => item.slug === slug )?.name || slug;

	useEffect( () => {
		setContent( data.translations[ slug ]?.content || '' );
		setOwn( {} );
	}, [ slug, data ] );
	useEffect( () => {
		setIssues( null );
		setLoaded( 0 );
	}, [ width, reload, slug ] );
	useEffect( () => {
		if ( loaded < 2 ) {
			return;
		}
		// Fonts and images settle after load.
		const timer = window.setTimeout( () => {
			setIssues(
				measure(
					left.current?.contentDocument,
					right.current?.contentDocument
				)
			);
		}, 600 );
		return () => window.clearTimeout( timer );
	}, [ loaded ] );

	const save = async ( index: number, text: string ) => {
		const next = replaceButton( content, index, text );
		if ( next === null ) {
			setError(
				__(
					'このボタンは中に書式があるため、自動では直せません。「訳文を編集」から直してください。',
					'wp-neco'
				)
			);
			return;
		}
		setSaving( true );
		setError( '' );
		try {
			const base = data.post.type === 'page' ? 'pages' : 'posts';
			const path = `/wp/v2/${ base }/${ translation.id }`;
			const [ latest, source ] = await Promise.all(
				[ translation.id, data.post.id ].map( ( id ) =>
					apiFetch< { content: { raw: string } } >( {
						path: `/wp/v2/${ base }/${ id }?context=edit&_fields=content`,
					} )
				)
			);
			if (
				latest.content.raw !== content ||
				source.content.raw !== data.post.content
			) {
				setError(
					__(
						'原文または訳文が更新されています。比較画面を開き直して確認してください。',
						'wp-neco'
					)
				);
				return;
			}
			await apiFetch( {
				path,
				method: 'POST',
				data: { content: next },
			} );
			setContent( next );
			setReload( ( n ) => n + 1 );
			onSaved();
		} catch ( e: any ) {
			setError( e?.message || String( e ) );
		} finally {
			setSaving( false );
		}
	};

	const frameWidth = WIDTH[ width ];
	const scale = width === 'pc' ? 0.42 : 0.8;
	const frame = (
		ref: typeof left,
		src: string | undefined,
		label: string,
		hidden = false
	) => (
		<figure
			className={ `neco-tr-compare__pane${ hidden ? ' is-off' : '' }` }
			aria-hidden={ hidden || undefined }
			style={ {
				width: frameWidth * scale,
				height: 760 * scale,
			} }
		>
			<figcaption>{ label }</figcaption>
			<iframe
				key={ `${ slug }-${ src }-${ width }-${ reload }` }
				ref={ ref }
				title={ label }
				src={ src }
				style={ {
					width: frameWidth,
					height: 760,
					transform: `scale(${ scale })`,
				} }
				onLoad={ () => {
					hideChrome( ref.current );
					setLoaded( ( n ) => n + 1 );
				} }
			/>
		</figure>
	);

	return (
		<Modal
			title={ __( '原文と訳文を並べて確認', 'wp-neco' ) }
			onRequestClose={ onClose }
			className="neco-tr-compare"
			isFullScreen
		>
			<div className="neco-tr-compare__bar">
				{ languages.length > 1 && (
					<SelectControl
						__nextHasNoMarginBottom
						label={ __( '言語', 'wp-neco' ) }
						value={ slug }
						options={ languages.map( ( item ) => ( {
							value: item,
							label:
								data.languages.find( ( l ) => l.slug === item )
									?.name || item,
						} ) ) }
						onChange={ setSlug }
					/>
				) }
				<div role="group" aria-label={ __( '幅', 'wp-neco' ) }>
					<Button
						variant={ width === 'pc' ? 'primary' : 'secondary' }
						onClick={ () => setWidth( 'pc' ) }
					>
						{ __( 'PCの幅', 'wp-neco' ) }
					</Button>
					<Button
						variant={ width === 'phone' ? 'primary' : 'secondary' }
						onClick={ () => setWidth( 'phone' ) }
					>
						{ __( 'スマホの幅', 'wp-neco' ) }
					</Button>
				</div>
				{ width === 'phone' && (
					<Button
						variant="secondary"
						onClick={ () =>
							setShowing(
								showing === 'source' ? 'translation' : 'source'
							)
						}
					>
						{ showing === 'source'
							? __( '訳文に切り替える', 'wp-neco' )
							: __( '原文に切り替える', 'wp-neco' ) }
					</Button>
				) }
			</div>
			<div className="neco-tr-compare__body">
				<div className="neco-tr-compare__frames">
					{ frame(
						left,
						data.post.preview,
						__( '原文', 'wp-neco' ),
						width === 'phone' && showing !== 'source'
					) }
					{ frame(
						right,
						translation?.preview,
						sprintf(
							/* translators: %s: language */
							__( '訳文（%s）', 'wp-neco' ),
							name
						),
						width === 'phone' && showing !== 'translation'
					) }
				</div>
				<aside className="neco-tr-compare__issues">
					<h3>{ __( 'ボタンの確認', 'wp-neco' ) }</h3>
					{ error && (
						<Notice
							status="error"
							onRemove={ () => setError( '' ) }
						>
							{ error }
						</Notice>
					) }
					{ issues === null && (
						<p>{ __( '測っています…', 'wp-neco' ) }</p>
					) }
					{ issues && issues.length === 0 && (
						<p className="neco-tr-compare__ok">
							{ __(
								'折り返し・はみ出し・切れはありません。',
								'wp-neco'
							) }
						</p>
					) }
					{ issues?.map( ( issue ) => {
						const proposals = shorten( issue.text, slug );
						return (
							<div
								key={ `${ issue.index }-${ issue.kind }` }
								className={ `neco-tr-issue${
									issue.action ? ' is-action' : ''
								}` }
							>
								<p>
									<b>
										{ issue.action
											? __(
													'予約・問い合わせボタン',
													'wp-neco'
											  )
											: __( 'ボタン', 'wp-neco' ) }
									</b>{ ' ' }
									<span className="neco-tr-issue__kind">
										{ KIND_LABEL[ issue.kind ] }
									</span>
								</p>
								<p className="neco-tr-issue__texts">
									{ issue.source } →{ ' ' }
									<strong>{ issue.text }</strong>
									{ issue.kind === 'wrap' &&
										sprintf(
											/* translators: 1: lines before, 2: lines now */
											__(
												'（%1$d行 → %2$d行）',
												'wp-neco'
											),
											issue.sourceLines,
											issue.lines
										) }
								</p>
								<Button
									variant="link"
									onClick={ () => {
										if ( width === 'phone' ) {
											setShowing( 'translation' );
										}
										flash( left.current, issue.index );
										flash( right.current, issue.index );
									} }
								>
									{ __( '見る', 'wp-neco' ) }
								</Button>
								{ proposals.length > 0 && (
									<div className="neco-tr-issue__proposals">
										<span>
											{ __( '短くする案：', 'wp-neco' ) }
										</span>
										{ proposals.map( ( text ) => (
											<Button
												key={ text }
												variant="secondary"
												size="compact"
												disabled={ saving }
												onClick={ () =>
													save( issue.index, text )
												}
											>
												{ text }
											</Button>
										) ) }
									</div>
								) }
								<div className="neco-tr-issue__own">
									<TextControl
										__nextHasNoMarginBottom
										label={ __( '自分で書く', 'wp-neco' ) }
										value={
											own[ issue.index ] ?? issue.text
										}
										onChange={ ( value: string ) =>
											setOwn( {
												...own,
												[ issue.index ]: value,
											} )
										}
									/>
									<Button
										variant="secondary"
										size="compact"
										disabled={
											saving ||
											! (
												own[ issue.index ] || ''
											).trim() ||
											own[ issue.index ] === issue.text
										}
										onClick={ () =>
											save(
												issue.index,
												own[ issue.index ].trim()
											)
										}
									>
										{ __( 'この文にする', 'wp-neco' ) }
									</Button>
								</div>
							</div>
						);
					} ) }
					<p className="description">
						{ __(
							'直すのはボタンの文字だけです。リンク先や書式はそのまま残ります。訳文は下書きのまま保存されます。',
							'wp-neco'
						) }
					</p>
					{ translation?.editUrl && (
						<a
							href={ translation.editUrl }
							target="_blank"
							rel="noreferrer"
						>
							{ __( '訳文を編集', 'wp-neco' ) }
						</a>
					) }
				</aside>
			</div>
		</Modal>
	);
}
