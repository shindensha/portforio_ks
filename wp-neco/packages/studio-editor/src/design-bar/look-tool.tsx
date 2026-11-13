/**
 * Design bar tool "見た目" (design S3 / E5): copy the look of a block — colours, text, spacing,
 * border, shadow, WP-NECO effects and timeline, phone / tablet sizes — and paste it on
 * another block, on every block of the same kind at once, or save it as "マイプリセット".
 *
 * Text, images and links are never copied. Only attributes the target block has are pasted;
 * phone / tablet sizes get the block's stable id they need. The copied look is kept per
 * browser, so it can be pasted in another post too.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { Button } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { dispatch, select, useRegistry } from '@wordpress/data';
import { SaveModal } from '../presets';
import { notifyChange } from './notify';
import type { DesignTool, ToolContext } from './tools';

const STORAGE_KEY = 'neco-look-clipboard';

/** Attributes that make up the look (never content). */
const LOOK_KEYS = [
	'style',
	'backgroundColor',
	'textColor',
	'gradient',
	'borderColor',
	'fontSize',
	'fontFamily',
	'necoFx',
	'necoSize',
];

interface Clip {
	name: string;
	title: string;
	attributes: Record< string, unknown >;
}

function readClip(): Clip | null {
	try {
		const clip = JSON.parse(
			window.localStorage.getItem( STORAGE_KEY ) || 'null'
		);
		return clip && clip.attributes ? clip : null;
	} catch {
		return null;
	}
}

function lookOf(
	attributes: Record< string, any >
): Record< string, unknown > {
	const out: Record< string, unknown > = {};
	for ( const key of LOOK_KEYS ) {
		if ( attributes[ key ] !== undefined ) {
			out[ key ] = attributes[ key ];
		}
	}
	return out;
}

/**
 * The look limited to what the target block type has (missing keys clear the target's own).
 *
 * @param clip    Copied look.
 * @param name    Target block name.
 * @param current Target's attributes.
 */
function changesFor(
	clip: Clip,
	name: string,
	current: Record< string, any >
): Record< string, unknown > {
	const type = ( select( 'core/blocks' ) as any ).getBlockType( name );
	const defined = type?.attributes || {};
	const changes: Record< string, unknown > = {};
	for ( const key of LOOK_KEYS ) {
		if ( key in defined ) {
			changes[ key ] = clip.attributes[ key ];
		}
	}
	const neco = ( window as any ).neco;
	if (
		changes.necoSize &&
		! neco?.isValidNecoId?.( current.necoId ) &&
		neco?.generateNecoId
	) {
		changes.necoId = neco.generateNecoId();
	}
	return changes;
}

function LookTool( ctx: ToolContext ) {
	const registry = useRegistry();
	const [ clip, setClip ] = useState< Clip | null >( readClip );
	const [ confirmAll, setConfirmAll ] = useState( false );
	const [ saving, setSaving ] = useState( false );
	const editor = select( 'core/block-editor' ) as any;
	const sameKind: string[] = (
		editor.getClientIdsWithDescendants() as string[]
	 ).filter(
		( id ) =>
			id !== ctx.clientId && editor.getBlockName( id ) === ctx.blockName
	);
	const type = ( select( 'core/blocks' ) as any ).getBlockType(
		ctx.blockName
	);

	const copy = () => {
		const next: Clip = {
			name: ctx.blockName,
			title: type?.title || ctx.blockName,
			attributes: lookOf( ctx.attributes ),
		};
		try {
			window.localStorage.setItem( STORAGE_KEY, JSON.stringify( next ) );
		} catch {
			// Kept for this page only.
		}
		setClip( next );
	};

	const paste = () => {
		if ( clip ) {
			ctx.setAttributes(
				changesFor( clip, ctx.blockName, ctx.attributes )
			);
		}
	};

	const pasteAll = () => {
		const source = lookOf( ctx.attributes );
		const own: Clip = {
			name: ctx.blockName,
			title: '',
			attributes: source,
		};
		// One undo step for all blocks.
		registry.batch( () => {
			for ( const id of sameKind ) {
				(
					dispatch( 'core/block-editor' ) as any
				 ).updateBlockAttributes(
					id,
					changesFor(
						own,
						ctx.blockName,
						editor.getBlockAttributes( id ) || {}
					)
				);
			}
		} );
		setConfirmAll( false );
		notifyChange(
			ctx.clientId,
			sprintf(
				/* translators: %d: number of blocks */
				_n(
					'同じ種類の %d 個のブロックの見た目',
					'同じ種類の %d 個のブロックの見た目',
					sameKind.length,
					'wp-neco'
				),
				sameKind.length
			)
		);
	};

	return (
		<div className="neco-bar-tool">
			<div className="neco-bar-field">
				<span className="neco-bar-field__label">
					{ __( 'コピーと貼り付け', 'wp-neco' ) }
				</span>
				<div className="neco-bar-chips">
					<Button variant="secondary" size="compact" onClick={ copy }>
						{ __( '見た目をコピー', 'wp-neco' ) }
					</Button>
					<Button
						variant="secondary"
						size="compact"
						disabled={ ! clip }
						onClick={ paste }
					>
						{ __( '見た目を貼り付け', 'wp-neco' ) }
					</Button>
				</div>
				<p className="neco-bar-note">
					{ clip
						? sprintf(
								/* translators: %s: block name */
								__(
									'コピー中：%s の見た目（色・文字・余白・枠線・影・動き・画面別のサイズ）。文章や画像はコピーしません。',
									'wp-neco'
								),
								clip.title
						  )
						: __(
								'色・文字・余白・枠線・影・動き・画面別のサイズをコピーします。文章や画像はコピーしません。',
								'wp-neco'
						  ) }
				</p>
			</div>
			<div className="neco-bar-field">
				<span className="neco-bar-field__label">
					{ __( 'まとめて揃える', 'wp-neco' ) }
				</span>
				{ ! confirmAll ? (
					<Button
						variant="secondary"
						size="compact"
						disabled={ ! sameKind.length }
						onClick={ () => setConfirmAll( true ) }
					>
						{ sprintf(
							/* translators: %d: number of blocks */
							_n(
								'このページの同じ種類のブロック（%d 個）に、この見た目を適用',
								'このページの同じ種類のブロック（%d 個）に、この見た目を適用',
								sameKind.length,
								'wp-neco'
							),
							sameKind.length
						) }
					</Button>
				) : (
					<div className="neco-bar-chips">
						<Button
							variant="primary"
							size="compact"
							onClick={ pasteAll }
						>
							{ __(
								'適用する（取り消しで戻せます）',
								'wp-neco'
							) }
						</Button>
						<Button
							variant="tertiary"
							size="compact"
							onClick={ () => setConfirmAll( false ) }
						>
							{ __( 'やめる', 'wp-neco' ) }
						</Button>
					</div>
				) }
			</div>
			<div className="neco-bar-field">
				<span className="neco-bar-field__label">
					{ __( 'マイプリセット', 'wp-neco' ) }
				</span>
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => setSaving( true ) }
				>
					{ __( 'この見た目をマイプリセットに保存', 'wp-neco' ) }
				</Button>
			</div>
			{ saving && (
				<SaveModal
					clientId={ ctx.clientId }
					name={ ctx.blockName }
					onClose={ () => setSaving( false ) }
					onSaved={ () => setSaving( false ) }
				/>
			) }
		</div>
	);
}

export const lookTool: DesignTool = {
	name: 'look',
	label: __( '見た目', 'wp-neco' ),
	icon: 'admin-page',
	order: 70,
	render: ( ctx ) => <LookTool { ...ctx } />,
};
