/**
 * Change proposal card (design §7.7.2): shows what the AI proposes, which changes passed the
 * checks, and applies the chosen ones on request (with undo).
 */
import { __, sprintf } from '@wordpress/i18n';
import { useMemo, useState } from '@wordpress/element';
import { dispatch } from '@wordpress/data';
import { Button, CheckboxControl, Notice } from '@wordpress/components';
import { apply, check, extract, stillCurrent, undo } from './change-applier';

export function ProposalCard( { text }: { text: string } ) {
	const proposal = useMemo( () => {
		const data = extract( text );
		return data ? check( data ) : null;
	}, [ text ] );
	const [ stale, setStale ] = useState( false );
	const [ chosen, setChosen ] = useState< Record< number, boolean > >( () =>
		Object.fromEntries(
			( proposal?.changes || [] ).map( ( c, i ) => [ i, c.ok ] )
		)
	);
	const [ before, setBefore ] = useState< Record< string, any > | null >(
		null
	);
	if ( ! proposal ) {
		return null;
	}
	const valid = proposal.changes.filter( ( c ) => c.ok ).length;
	return (
		<div className="neco-assist__proposal">
			<strong>{ __( '変更案', 'wp-neco' ) }</strong>
			{ proposal.summary && <p>{ proposal.summary }</p> }
			<ul>
				{ proposal.changes.map( ( c, i ) => (
					<li key={ i } className={ c.ok ? '' : 'is-invalid' }>
						<CheckboxControl
							__nextHasNoMarginBottom
							disabled={ ! c.ok || Boolean( before ) }
							checked={ Boolean( chosen[ i ] ) && c.ok }
							onChange={ ( on: boolean ) =>
								setChosen( { ...chosen, [ i ]: on } )
							}
							label={ `${ c.blockTitle }：${ c.label }` }
							help={ c.ok ? undefined : c.reason }
						/>
						{ c.clientId && (
							<Button
								variant="link"
								size="small"
								onClick={ () =>
									(
										dispatch( 'core/block-editor' ) as any
									 ).selectBlock( c.clientId )
								}
							>
								{ __( '対象を選ぶ', 'wp-neco' ) }
							</Button>
						) }
					</li>
				) ) }
			</ul>
			{ stale && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'対象または設定値が変更されています。変更案を作り直してください。',
						'wp-neco'
					) }
				</Notice>
			) }
			{ ! valid && (
				<Notice status="warning" isDismissible={ false }>
					{ __( '適用できる変更がありません。', 'wp-neco' ) }
				</Notice>
			) }
			{ before ? (
				<>
					<p className="neco-assist__muted">
						{ __(
							'適用しました。保存するまでは元に戻せます（エディターの取り消しでも戻せます）。',
							'wp-neco'
						) }
					</p>
					<Button
						variant="secondary"
						onClick={ () => {
							undo( before );
							setBefore( null );
						} }
					>
						{ __( '元に戻す', 'wp-neco' ) }
					</Button>
				</>
			) : (
				valid > 0 && (
					<Button
						variant="primary"
						onClick={ () => {
							const selected = proposal.changes.filter(
								( c, i ) => c.ok && chosen[ i ]
							);
							if ( ! selected.every( stillCurrent ) ) {
								setStale( true );
								return;
							}
							setBefore( apply( selected ) );
						} }
						disabled={
							! proposal.changes.some(
								( c, i ) => c.ok && chosen[ i ]
							)
						}
					>
						{ sprintf(
							/* translators: %d: number of changes */
							__( '選んだ変更を適用（%d 件）', 'wp-neco' ),
							proposal.changes.filter(
								( c, i ) => c.ok && chosen[ i ]
							).length
						) }
					</Button>
				)
			) }
		</div>
	);
}
