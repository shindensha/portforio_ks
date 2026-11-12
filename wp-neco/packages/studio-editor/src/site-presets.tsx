/**
 * Site design presets (design §7.1.6): the theme's style variations applied in part — colours
 * only, typography only, spacing / radius / shadow only, or everything — to the site's Global
 * Styles. The change is a normal edit of the Global Styles entity: it is saved with the editor's
 * save button and can be undone with Global Styles revisions.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useState } from '@wordpress/element';
import { dispatch, select, useSelect } from '@wordpress/data';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	Modal,
	Notice,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { data } from './data';

import {
	diff,
	label,
	partial,
	type Variation,
	type Part,
} from './site-preset-model';

interface UserSitePreset {
	id: string;
	postId?: number;
	name: string;
	kind?: string;
	site?: { settings?: Record< string, any >; styles?: Record< string, any > };
	canEdit?: boolean;
}

const PART_LABELS: Record< Part, string > = {
	colors: '配色だけ',
	typography: '文字だけ',
	spacing: '余白・角丸・影だけ',
	all: 'すべて',
};

export function SitePresets() {
	const [ variations, setVariations ] = useState< Variation[] | null >(
		null
	);
	const [ mine, setMine ] = useState< UserSitePreset[] >( [] );
	const [ canSave, setCanSave ] = useState( false );
	const [ index, setIndex ] = useState( '0' );
	const [ done, setDone ] = useState( '' );
	const [ confirm, setConfirm ] = useState< {
		part: Part;
		next: { settings: any; styles: any };
		changes: ReturnType< typeof diff >;
	} | null >( null );
	const [ saving, setSaving ] = useState( false );
	const [ saveName, setSaveName ] = useState( '' );
	const [ error, setError ] = useState( '' );
	const loadMine = () =>
		apiFetch( { path: '/neco/v1/presets' } )
			.then( ( res: any ) => {
				setCanSave( Boolean( res?.canManage ) );
				setMine(
					( res?.presets || [] ).filter(
						( p: UserSitePreset ) => p.kind === 'site' && p.site
					)
				);
			} )
			.catch( () => setMine( [] ) );
	const id = useSelect(
		( s: any ) => s( 'core' ).__experimentalGetCurrentGlobalStylesId?.(),
		[]
	);

	useEffect( () => {
		if ( ! data.canEditDesign || ! data.theme ) {
			return;
		}
		apiFetch( {
			path: `/wp/v2/global-styles/themes/${ encodeURIComponent(
				data.theme
			) }/variations`,
		} )
			.then( ( list: any ) =>
				setVariations( Array.isArray( list ) ? list : [] )
			)
			.catch( () => setVariations( [] ) );
		loadMine();
	}, [] );

	if ( ! data.canEditDesign || ! variations || ! id ) {
		return null;
	}
	// Theme style variations first, then the site presets saved by users.
	const choices: Variation[] = [
		...variations,
		...mine.map( ( p ) => ( {
			title: `${ p.name }（${ __( 'マイプリセット', 'wp-neco' ) }）`,
			settings: p.site?.settings,
			styles: p.site?.styles,
		} ) ),
	];
	if ( ! choices.length && ! canSave ) {
		return null;
	}
	const current = () =>
		( select( 'core' ) as any ).getEditedEntityRecord(
			'root',
			'globalStyles',
			id
		) || {};
	const preview = ( part: Part ) => {
		const variation = choices[ Number( index ) ];
		if ( ! variation ) {
			return;
		}
		const record = current();
		const next = partial( variation, part, record );
		setConfirm( {
			part,
			next,
			changes: [
				...diff( record.settings || {}, next.settings, 'settings' ),
				...diff( record.styles || {}, next.styles, 'styles' ),
			],
		} );
	};
	const saveCurrent = async () => {
		const record = current();
		setError( '' );
		try {
			await apiFetch( {
				path: '/neco/v1/presets',
				method: 'POST',
				data: {
					preset: {
						name: saveName,
						kind: 'site',
						parts: [ 'style' ],
						targets: [ '*' ],
						category: [ __( 'サイトのデザイン', 'wp-neco' ) ],
						site: {
							settings: record.settings || {},
							styles: record.styles || {},
						},
					},
				},
			} );
			setSaving( false );
			setSaveName( '' );
			loadMine();
		} catch ( e: any ) {
			setError( e?.message || __( '保存できませんでした。', 'wp-neco' ) );
		}
	};
	const apply = () => {
		if ( ! confirm ) {
			return;
		}
		const variation = choices[ Number( index ) ];
		( dispatch( 'core' ) as any ).editEntityRecord(
			'root',
			'globalStyles',
			id,
			confirm.next
		);
		setConfirm( null );
		setDone(
			sprintf(
				/* translators: %s: style name */
				__(
					'「%s」を適用しました。保存すると確定します（スタイルのリビジョンで戻せます）。',
					'wp-neco'
				),
				variation.title
			)
		);
	};
	return (
		<div className="neco-site-presets">
			<p className="neco-dual-setting__label">
				{ __( 'サイトのデザインプリセット', 'wp-neco' ) }
			</p>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'スタイル', 'wp-neco' ) }
				value={ index }
				options={ choices.map( ( v, i ) => ( {
					value: String( i ),
					label: v.title,
				} ) ) }
				onChange={ setIndex }
			/>
			<div className="neco-site-presets__actions">
				<Button
					size="compact"
					variant="secondary"
					onClick={ () => preview( 'colors' ) }
				>
					{ __( '配色だけ', 'wp-neco' ) }
				</Button>
				<Button
					size="compact"
					variant="secondary"
					onClick={ () => preview( 'typography' ) }
				>
					{ __( '文字だけ', 'wp-neco' ) }
				</Button>
				<Button
					size="compact"
					variant="secondary"
					onClick={ () => preview( 'spacing' ) }
				>
					{ __( '余白・角丸・影だけ', 'wp-neco' ) }
				</Button>
				<Button
					size="compact"
					variant="primary"
					onClick={ () => preview( 'all' ) }
				>
					{ __( 'すべて', 'wp-neco' ) }
				</Button>
			</div>
			{ canSave && (
				<Button
					size="compact"
					variant="link"
					onClick={ () => setSaving( true ) }
				>
					{ __(
						'現在のサイトのデザインをマイプリセットに保存',
						'wp-neco'
					) }
				</Button>
			) }
			{ confirm && (
				<Modal
					title={ sprintf(
						/* translators: 1: style name, 2: part */
						__( '「%1$s」を適用（%2$s）', 'wp-neco' ),
						choices[ Number( index ) ]?.title || '',
						PART_LABELS[ confirm.part ]
					) }
					onRequestClose={ () => setConfirm( null ) }
				>
					{ confirm.changes.length ? (
						<>
							<p>
								{ sprintf(
									/* translators: %d: number of changed values */
									__(
										'%d か所の設定が変わります。',
										'wp-neco'
									),
									confirm.changes.length
								) }
							</p>
							<ul className="neco-site-presets__diff">
								{ confirm.changes.slice( 0, 40 ).map( ( c ) => (
									<li key={ c.path }>
										<strong>{ label( c.path ) }</strong>{ ' ' }
										<code>{ c.path }</code>：
										{ JSON.stringify( c.before ) ?? '—' } →{ ' ' }
										{ JSON.stringify( c.after ) ?? '—' }
									</li>
								) ) }
							</ul>
							{ confirm.changes.length > 40 && (
								<p>{ __( 'ほか', 'wp-neco' ) }</p>
							) }
						</>
					) : (
						<p>{ __( '変わる設定はありません。', 'wp-neco' ) }</p>
					) }
					<p className="description">
						{ __(
							'保存すると確定します。スタイルのリビジョンで元に戻せます。',
							'wp-neco'
						) }
					</p>
					<Button
						variant="primary"
						disabled={ ! confirm.changes.length }
						onClick={ apply }
					>
						{ __( '適用', 'wp-neco' ) }
					</Button>{ ' ' }
					<Button
						variant="tertiary"
						onClick={ () => setConfirm( null ) }
					>
						{ __( 'やめる', 'wp-neco' ) }
					</Button>
				</Modal>
			) }
			{ saving && (
				<Modal
					title={ __( 'サイトのデザインを保存', 'wp-neco' ) }
					onRequestClose={ () => setSaving( false ) }
				>
					<p>
						{ __(
							'配色・文字・余白・角丸・影など、現在のサイト全体のスタイルを保存します。あとで「配色だけ」などの部分適用ができます。',
							'wp-neco'
						) }
					</p>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '名前', 'wp-neco' ) }
						value={ saveName }
						onChange={ setSaveName }
					/>
					{ error && (
						<Notice status="error" isDismissible={ false }>
							{ error }
						</Notice>
					) }
					<Button
						variant="primary"
						disabled={ ! saveName.trim() }
						onClick={ saveCurrent }
					>
						{ __( '保存', 'wp-neco' ) }
					</Button>
				</Modal>
			) }
			{ done && (
				<Notice
					status="success"
					isDismissible
					onRemove={ () => setDone( '' ) }
				>
					{ done }
				</Notice>
			) }
		</div>
	);
}
