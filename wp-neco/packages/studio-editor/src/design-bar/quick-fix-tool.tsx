/**
 * Design bar tool "一言で直す" (design S4 / E6): type what you want ("もう少し大きく、
 * 余白を詰めて") and see the proposed changes before applying them (one undo step). Works
 * with the built-in dictionary (quick-fix.ts) without AI; phrases it does not understand can
 * be handed to the AI assistant (Assist), which proposes changes in its own checked format.
 *
 * Opened from the bar, or with the keyboard shortcut (J) / the command palette.
 */
import { __, sprintf } from '@wordpress/i18n';
import { Button, CheckboxControl, TextControl } from '@wordpress/components';
import { useSettings } from '@wordpress/block-editor';
import { dispatch, select } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';
import { combined, interpret, type Proposal } from './quick-fix';
import type { DesignTool, ToolContext } from './tools';

const EXAMPLES = [
	'もう少し大きく',
	'余白を詰めて',
	'角を丸く、影を付けて',
	'中央揃えにして',
	'ふわっと出して',
	'背景をアクセントの色に',
	'上品に',
];

function list( raw: any ): any[] {
	if ( Array.isArray( raw ) ) {
		return raw;
	}
	return raw
		? [
				...( raw.custom || [] ),
				...( raw.theme || [] ),
				...( raw.default || [] ),
		  ]
		: [];
}

function askAssist( text: string ): void {
	( window as any ).__necoAssistAsk = text;
	window.dispatchEvent(
		new window.CustomEvent( 'neco-assist-ask', { detail: { text } } )
	);
	try {
		( dispatch( 'core/interface' ) as any ).enableComplementaryArea(
			'core',
			'neco-assist/neco-assist'
		);
	} catch {
		// The assistant is not available here.
	}
}

function QuickFix( ctx: ToolContext ) {
	const [ fontSizes, spacing, palette, shadows ] = useSettings(
		'typography.fontSizes',
		'spacing.spacingSizes',
		'color.palette',
		'shadow.presets'
	) as any[];
	const [ text, setText ] = useState( '' );
	const [ result, setResult ] = useState< {
		proposals: Proposal[];
		unknown: string[];
	} | null >( null );
	const [ chosen, setChosen ] = useState< boolean[] >( [] );
	const hasAssist = Boolean( ( window as any ).necoAssist );
	const box = useRef< HTMLDivElement >( null );
	// Ready to type as soon as the tool opens (shortcut J).
	useEffect( () => {
		box.current?.querySelector< HTMLInputElement >( 'input' )?.focus();
	}, [] );

	const run = ( value = text ) => {
		const attributes =
			( select( 'core/block-editor' ) as any ).getBlockAttributes(
				ctx.clientId
			) || {};
		const next = interpret( value, {
			name: ctx.blockName,
			attributes,
			tokens: {
				fontSizes: list( fontSizes ),
				spacing: list( spacing ),
				palette: list( palette ),
				shadows: list( shadows ),
			},
		} );
		setResult( next );
		setChosen( next.proposals.map( () => true ) );
	};

	const apply = () => {
		if ( ! result ) {
			return;
		}
		const picked = result.proposals.filter( ( _, i ) => chosen[ i ] );
		if ( picked.length ) {
			ctx.setAttributes(
				combined(
					picked,
					( select( 'core/block-editor' ) as any ).getBlockAttributes(
						ctx.clientId
					) || {}
				)
			);
		}
		setResult( null );
		setText( '' );
	};

	return (
		<div className="neco-bar-tool neco-quick" ref={ box }>
			<form
				onSubmit={ ( event ) => {
					event.preventDefault();
					run();
				} }
			>
				<TextControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'どう直したいですか？', 'wp-neco' ) }
					placeholder={ __(
						'例：もう少し大きく、余白を詰めて',
						'wp-neco'
					) }
					value={ text }
					onChange={ setText }
				/>
			</form>
			{ ! result && (
				<div className="neco-bar-chips">
					{ EXAMPLES.map( ( example ) => (
						<button
							key={ example }
							type="button"
							className="neco-bar-chip"
							onClick={ () => {
								setText( example );
								run( example );
							} }
						>
							{ example }
						</button>
					) ) }
				</div>
			) }
			{ result && result.proposals.length > 0 && (
				<div className="neco-bar-field">
					<span className="neco-bar-field__label">
						{ __( 'この変更をします', 'wp-neco' ) }
					</span>
					{ result.proposals.map( ( proposal, i ) => (
						<CheckboxControl
							key={ proposal.label + i }
							__nextHasNoMarginBottom
							label={ proposal.label }
							checked={ Boolean( chosen[ i ] ) }
							onChange={ ( on: boolean ) =>
								setChosen(
									chosen.map( ( value, j ) =>
										j === i ? on : value
									)
								)
							}
						/>
					) ) }
					<div className="neco-bar-chips">
						<Button
							variant="primary"
							size="compact"
							disabled={ ! chosen.some( Boolean ) }
							onClick={ apply }
						>
							{ __( '適用する', 'wp-neco' ) }
						</Button>
						<Button
							variant="tertiary"
							size="compact"
							onClick={ () => setResult( null ) }
						>
							{ __( 'やめる', 'wp-neco' ) }
						</Button>
					</div>
				</div>
			) }
			{ result && result.unknown.length > 0 && (
				<div className="neco-bar-field">
					<p className="neco-bar-note">
						{ sprintf(
							/* translators: %s: phrases */
							__( 'わからなかった言い回し：%s', 'wp-neco' ),
							result.unknown.join( '、' )
						) }
					</p>
					{ hasAssist && (
						<Button
							variant="secondary"
							size="compact"
							onClick={ () => askAssist( text ) }
						>
							{ __( 'AI アシストに相談する', 'wp-neco' ) }
						</Button>
					) }
				</div>
			) }
			<p className="neco-bar-note">
				{ __(
					'文字の大きさ・太さ・色・余白・間隔・行間・角の丸み・影・揃え・動きを言葉で直せます。適用前に内容を確認でき、取り消しで戻せます。',
					'wp-neco'
				) }
			</p>
		</div>
	);
}

export const quickTool: DesignTool = {
	name: 'quick',
	label: __( '一言で直す', 'wp-neco' ),
	icon: 'format-chat',
	order: 2,
	render: ( ctx ) => <QuickFix { ...ctx } />,
};
