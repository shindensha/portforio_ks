/**
 * Sidebar "設定を探す（WP-NECO）" (design §7.1.1).
 */
import { helpFor } from './guide';
import { __ } from '@wordpress/i18n';
import {
	Button,
	Notice,
	SearchControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useEffect, useMemo, useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import {
	data,
	index,
	openPageSettings,
	resolveSettings,
	saveSite,
	targetOf,
	type Resolved,
} from './data';
import { GROUP_LABELS, SCOPE_LABELS, search, type SettingDef } from './search';

let pendingQuery = '';

/**
 * Lets the command palette open the sidebar with a query already typed.
 * @param query
 */
export function setPendingQuery( query: string ): void {
	pendingQuery = query;
}

function SiteControl( { def }: { def: SettingDef } ) {
	const [ value, setValue ] = useState< unknown >(
		data.site[ def.id ]?.value ?? def.default
	);
	const [ error, setError ] = useState( '' );
	const save = async ( next: unknown ) => {
		const previous = value;
		setValue( next );
		setError( '' );
		try {
			await saveSite( def.id, next );
		} catch ( e: any ) {
			setValue( previous );
			setError( e?.message || __( '保存できませんでした。', 'wp-neco' ) );
		}
	};
	return (
		<>
			{ def.type === 'boolean' ? (
				<ToggleControl
					__nextHasNoMarginBottom
					label={ __( 'サイト全体で有効にする', 'wp-neco' ) }
					checked={ Boolean( value ) }
					onChange={ ( checked: boolean ) => save( checked ) }
				/>
			) : (
				<SelectControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ __( 'サイト全体の値', 'wp-neco' ) }
					value={ String( value ?? '' ) }
					options={ ( def.spec.options || [] ).map(
						( option: string ) => ( {
							value: option,
							label: option || __( '（なし）', 'wp-neco' ),
						} )
					) }
					onChange={ ( next: string ) => save( next ) }
				/>
			) }
			{ error && (
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) }
		</>
	);
}

const LAYER_LABELS: Record< string, string > = {
	block: 'ブロック',
	page: 'このページ',
	template: 'テンプレート',
	site: 'サイト共通',
	theme: 'テーマの既定',
};

function formatValue( value: unknown ): string {
	if ( value === true ) {
		return 'オン';
	}
	if ( value === false ) {
		return 'オフ';
	}
	if ( value === null || value === undefined || value === '' ) {
		return '（なし）';
	}
	return typeof value === 'object'
		? JSON.stringify( value )
		: String( value );
}

function Result( {
	def,
	postType,
	resolved,
}: {
	def: SettingDef;
	postType: string | null;
	resolved?: Resolved;
} ) {
	const target = targetOf( def, postType );
	return (
		<li className="neco-search__result" data-setting={ def.id }>
			<div className="neco-search__title">{ def.label }</div>
			{ resolved && (
				<div className="neco-search__current">
					{ __( '現在の値：', 'wp-neco' ) }
					<code>{ formatValue( resolved.value ) }</code>
					<span className="neco-search__layer">
						{ LAYER_LABELS[ resolved.layer ] ?? resolved.layer }
					</span>
				</div>
			) }
			<div className="neco-search__meta">
				<span>{ GROUP_LABELS[ def.group ] ?? def.group }</span>
				{ def.scopes.map( ( scope ) => (
					<span key={ scope } className="neco-search__badge">
						{ SCOPE_LABELS[ scope ] ?? scope }
					</span>
				) ) }
			</div>
			{ def.description && (
				<p className="neco-search__description">{ def.description }</p>
			) }
			{ helpFor( def.id ) && (
				<p className="neco-search__help">💡 { helpFor( def.id ) }</p>
			) }
			{ target.kind === 'page' && (
				<Button
					variant="secondary"
					size="compact"
					onClick={ () => openPageSettings( def.id ) }
				>
					{ target.label }
				</Button>
			) }
			{ target.kind === 'site-inline' && <SiteControl def={ def } /> }
			{ ( target.kind === 'global-styles' ||
				target.kind === 'studio' ||
				target.kind === 'header' ) && (
				<Button
					variant="secondary"
					size="compact"
					href={ target.url }
					target="_blank"
				>
					{ target.label }
				</Button>
			) }
		</li>
	);
}

export function SearchPanel() {
	const [ query, setQuery ] = useState( () => {
		const initial = pendingQuery;
		pendingQuery = '';
		return initial;
	} );
	const postType = useSelect(
		( select: any ) =>
			select( 'core/editor' )?.getCurrentPostType?.() ?? null,
		[]
	);
	const postId = useSelect(
		( select: any ) =>
			Number( select( 'core/editor' )?.getCurrentPostId?.() ) || 0,
		[]
	);
	const results = useMemo( () => search( index, query ), [ query ] );
	const [ current, setCurrent ] = useState< Record< string, Resolved > >(
		{}
	);
	const ids = results.map( ( { def } ) => def.id ).join( ',' );
	useEffect( () => {
		if ( ! ids ) {
			return;
		}
		let cancelled = false;
		const timer = window.setTimeout( () => {
			resolveSettings( ids.split( ',' ), postId )
				.then( ( values ) => ! cancelled && setCurrent( values ) )
				.catch( () => ! cancelled && setCurrent( {} ) );
		}, 250 );
		return () => {
			cancelled = true;
			window.clearTimeout( timer );
		};
	}, [ ids, postId ] );

	return (
		<div className="neco-search">
			<SearchControl
				__nextHasNoMarginBottom
				label={ __( '設定を探す', 'wp-neco' ) }
				placeholder={ __(
					'例：ヘッダーの余白、タイトルを消す',
					'wp-neco'
				) }
				value={ query }
				onChange={ setQuery }
			/>
			{ query && ! results.length && (
				<p className="neco-search__empty">
					{ __(
						'見つかりませんでした。別の言い方や、CSS のプロパティ名でも探せます。',
						'wp-neco'
					) }
				</p>
			) }
			{ ! query && (
				<p className="neco-search__hint">
					{ __(
						'日本語のふだんの言葉や「padding」などの CSS 名で、WP-NECO の設定を探せます。',
						'wp-neco'
					) }
				</p>
			) }
			<ul className="neco-search__results">
				{ results.map( ( { def } ) => (
					<Result
						key={ def.id }
						def={ def }
						postType={ postType }
						resolved={ current[ def.id ] }
					/>
				) ) }
			</ul>
		</div>
	);
}
