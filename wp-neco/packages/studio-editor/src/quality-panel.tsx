/**
 * 公開前チェック (design §7.1.10): runs the quality checks on the current page and lists the
 * problems; choosing one selects the block. Also shown in the pre-publish panel.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { dispatch, select } from '@wordpress/data';
import { BlockPreview } from '@wordpress/block-editor';
import { Button, Notice, Spinner } from '@wordpress/components';
import {
	backgroundOf,
	contrast,
	headingSkips,
	parseColor,
	required,
	type Issue,
} from './quality';

const IMAGE_BLOCKS: Record< string, string > = {
	'core/image': 'alt',
	'core/media-text': 'mediaAlt',
	'core/cover': 'alt',
	'neco/hotspot': 'mediaAlt',
	'neco/panorama': 'alt',
	'neco/frames': 'alt',
};

const LABELS: Record< Issue[ 'kind' ], string > = {
	contrast: '文字と背景のコントラスト',
	alt: '代替テキスト',
	heading: '見出しの構造',
	overflow: 'スマホでのはみ出し',
	effects: '動き・エフェクトの量',
	fonts: 'フォント',
};

function canvasDoc(): Document {
	const frame = document.querySelector< HTMLIFrameElement >(
		'iframe[name="editor-canvas"]'
	);
	return frame?.contentDocument || document;
}

function allBlocks(): any[] {
	const out: any[] = [];
	const walk = ( blocks: any[] ) =>
		blocks.forEach( ( b ) => {
			out.push( b );
			walk( b.innerBlocks || [] );
		} );
	walk( ( select( 'core/block-editor' ) as any ).getBlocks() );
	return out;
}

function plain( html: unknown ): string {
	return String( html ?? '' )
		.replace( /<[^>]+>/g, '' )
		.trim();
}

/** Checks that only need block data and the editor canvas. */
export function staticChecks(): Issue[] {
	const issues: Issue[] = [];
	const blocks = allBlocks();
	// Alternative text.
	for ( const b of blocks ) {
		const key = IMAGE_BLOCKS[ b.name ];
		const hasImage =
			b.attributes?.url ||
			b.attributes?.mediaUrl ||
			b.attributes?.frames?.length;
		if (
			key &&
			hasImage &&
			! String( b.attributes?.[ key ] || '' ).trim()
		) {
			// Cover images are decorative unless they carry meaning; report as info.
			issues.push( {
				kind: 'alt',
				level: b.name === 'core/cover' ? 'info' : 'error',
				clientId: b.clientId,
				message:
					b.name === 'core/cover'
						? '背景画像に代替テキストがありません（装飾だけなら問題ありません）。'
						: '画像に代替テキストがありません。画像の内容を短く書いてください。',
			} );
		}
		if ( b.name === 'neco/gallery' ) {
			const missing = ( b.attributes?.images || [] ).filter(
				( i: any ) => ! i.alt
			).length;
			if ( missing ) {
				issues.push( {
					kind: 'alt',
					level: 'error',
					clientId: b.clientId,
					message: sprintf(
						'ギャラリーの %d 枚に代替テキストがありません。',
						missing
					),
				} );
			}
		}
	}
	// Headings.
	const headings = blocks
		.filter(
			( b ) => b.name === 'core/heading' || b.name === 'neco/heading'
		)
		.map( ( b ) => ( {
			level: Number( b.attributes?.level ) || 2,
			clientId: b.clientId,
			text: plain( b.attributes?.content ),
		} ) );
	issues.push( ...headingSkips( headings ) );
	if (
		blocks.some(
			( b ) =>
				( b.name === 'core/heading' || b.name === 'neco/heading' ) &&
				Number( b.attributes?.level ) === 1
		)
	) {
		issues.push( {
			kind: 'heading',
			level: 'info',
			message:
				'本文に H1 があります。多くのテーマではページのタイトルが H1 なので、本文の見出しは H2 から始めるのがおすすめです。',
		} );
	}
	// Effects.
	const effects: any[] = ( window as any ).necoMotion?.effects || [];
	let cost = 0;
	let moving = 0;
	for ( const b of blocks ) {
		const fx = b.attributes?.necoFx;
		const items = [ ...( fx?.anim || [] ), ...( fx?.interact || [] ) ];
		if ( items.length ) {
			moving++;
		}
		for ( const item of items ) {
			cost +=
				effects.find( ( e: any ) => e.id === item.effect )?.cost ?? 1;
		}
	}
	if ( cost > 40 || moving > 25 ) {
		issues.push( {
			kind: 'effects',
			level: 'warning',
			message: sprintf(
				'動きのあるブロックが %1$d 個（負荷の目安 %2$d）あります。多すぎると重く感じられ、読みにくくなります。重要な箇所に絞ってください。',
				moving,
				cost
			),
		} );
	}
	// Contrast (editor canvas, current width).
	const doc = canvasDoc();
	const seen = new Set< string >();
	for ( const b of blocks ) {
		if (
			! [
				'core/paragraph',
				'core/heading',
				'core/list',
				'core/button',
				'neco/heading',
				'core/quote',
			].includes( b.name ) ||
			seen.size > 300
		) {
			continue;
		}
		const el = doc.getElementById( `block-${ b.clientId }` );
		const target = (
			b.name === 'core/button'
				? el?.querySelector( '.wp-block-button__link' )
				: el
		) as HTMLElement | null;
		if ( ! target || ! plain( target.textContent ) ) {
			continue;
		}
		const style = doc.defaultView!.getComputedStyle( target );
		const fg = parseColor( style.color );
		const bg = backgroundOf( target );
		if ( ! fg || ! bg ) {
			continue;
		}
		const ratio = contrast(
			fg[ 3 ] < 1
				? [ 0, 1, 2 ].map(
						( i ) => fg[ i ] * fg[ 3 ] + bg[ i ] * ( 1 - fg[ 3 ] )
				  )
				: fg,
			bg
		);
		const need = required( style );
		seen.add( b.clientId );
		if ( ratio < need ) {
			issues.push( {
				kind: 'contrast',
				level: 'error',
				clientId: b.clientId,
				message: sprintf(
					'コントラスト比 %1$s:1（必要 %2$s:1）：「%3$s」',
					ratio.toFixed( 2 ),
					String( need ),
					plain( target.textContent ).slice( 0, 24 )
				),
			} );
		}
	}
	// Fonts installed but not used on this page or in the site styles.
	const settings = ( select( 'core/block-editor' ) as any ).getSettings?.();
	const families: any[] = [
		...( settings?.__experimentalFeatures?.typography?.fontFamilies
			?.theme || [] ),
		...( settings?.__experimentalFeatures?.typography?.fontFamilies
			?.custom || [] ),
	];
	const globalStyles = JSON.stringify( settings?.__experimentalStyles || {} );
	const content = JSON.stringify( blocks.map( ( b ) => b.attributes ) );
	const unused = families.filter(
		( f ) =>
			f.slug &&
			! content.includes( f.slug ) &&
			! globalStyles.includes( `font-family|${ f.slug }` ) &&
			! globalStyles.includes( `--font-family--${ f.slug }` )
	);
	if ( unused.length ) {
		issues.push( {
			kind: 'fonts',
			level: 'info',
			message: sprintf(
				'このページとサイトのスタイルで使っていない書体：%s（公開ページでは使った書体だけを読み込むので、表示速度への影響はありません。不要ならフォントライブラリから削除できます）',
				unused.map( ( f ) => f.name ).join( '、' )
			),
		} );
	}
	return issues;
}

/**
 * Overflow at phone width, measured in an off-screen 390px preview.
 * @param frame
 */
function overflowChecks( frame: HTMLIFrameElement | null ): Issue[] {
	const doc = frame?.contentDocument;
	if ( ! doc ) {
		return [];
	}
	const width = doc.documentElement.clientWidth || 390;
	const issues: Issue[] = [];
	doc.querySelectorAll< HTMLElement >( '[data-block]' ).forEach( ( el ) => {
		const rect = el.getBoundingClientRect();
		if ( rect.width > 0 && rect.right > width + 2 && issues.length < 20 ) {
			const clientId = el.getAttribute( 'data-block' ) || undefined;
			const name = clientId
				? ( select( 'core/block-editor' ) as any ).getBlockName(
						clientId
				  )
				: '';
			const title = name
				? ( select( 'core/blocks' ) as any ).getBlockType( name )
						?.title || name
				: '';
			// Report the outermost overflowing block only.
			if (
				! issues.some(
					( i ) =>
						i.clientId &&
						el.closest( `[data-block="${ i.clientId }"]` )
				)
			) {
				issues.push( {
					kind: 'overflow',
					level: 'warning',
					clientId,
					message: sprintf(
						'スマホ幅（%1$dpx）で「%2$s」が %3$dpx はみ出す可能性があります。',
						width,
						title,
						Math.round( rect.right - width )
					),
				} );
			}
		}
	} );
	return issues;
}

export function QualityPanel( { compact = false }: { compact?: boolean } ) {
	const [ running, setRunning ] = useState( false );
	const [ issues, setIssues ] = useState< Issue[] | null >( null );
	const [ blocks, setBlocks ] = useState< any[] | null >( null );

	const run = () => {
		setRunning( true );
		const base = staticChecks();
		setBlocks( ( select( 'core/block-editor' ) as any ).getBlocks() );
		// Wait for the off-screen phone preview to lay out.
		window.setTimeout( () => {
			const frame = document.querySelector< HTMLIFrameElement >(
				'.neco-quality__probe iframe'
			);
			setIssues( [ ...base, ...overflowChecks( frame ) ] );
			setBlocks( null );
			setRunning( false );
		}, 1800 );
	};

	const counts = ( issues || [] ).reduce(
		( acc, i ) => ( { ...acc, [ i.level ]: ( acc[ i.level ] || 0 ) + 1 } ),
		{} as Record< string, number >
	);

	return (
		<div className="neco-quality">
			{ ! compact && (
				<p className="components-base-control__help">
					{ __(
						'コントラスト（WCAG 2.2 AA）、代替テキスト、見出しの構造、スマホでのはみ出し、動きの量、使っていない書体を確認します。',
						'wp-neco'
					) }
				</p>
			) }
			<Button variant="secondary" onClick={ run } disabled={ running }>
				{ running
					? __( '確認中…', 'wp-neco' )
					: __( 'チェックする', 'wp-neco' ) }
			</Button>
			{ running && <Spinner /> }
			{ blocks && (
				<div className="neco-quality__probe" aria-hidden="true">
					<BlockPreview blocks={ blocks } viewportWidth={ 390 } />
				</div>
			) }
			{ issues && ! running && (
				<>
					{ issues.length === 0 ? (
						<Notice status="success" isDismissible={ false }>
							{ __( '問題は見つかりませんでした。', 'wp-neco' ) }
						</Notice>
					) : (
						<p className="neco-quality__summary">
							{ sprintf(
								/* translators: 1: errors, 2: warnings, 3: notes */
								__(
									'要修正 %1$d・注意 %2$d・参考 %3$d',
									'wp-neco'
								),
								counts.error || 0,
								counts.warning || 0,
								counts.info || 0
							) }
						</p>
					) }
					<ul className="neco-quality__list">
						{ issues.map( ( issue, i ) => (
							<li key={ i } className={ `is-${ issue.level }` }>
								<strong>{ LABELS[ issue.kind ] }</strong>
								<span>{ issue.message }</span>
								{ issue.clientId && (
									<Button
										variant="link"
										onClick={ () =>
											(
												dispatch(
													'core/block-editor'
												) as any
											 ).selectBlock( issue.clientId )
										}
									>
										{ __(
											'このブロックを選ぶ',
											'wp-neco'
										) }
									</Button>
								) }
							</li>
						) ) }
					</ul>
				</>
			) }
		</div>
	);
}
