/**
 * ヘッダー・フッタースタジオ — the controls drawn from the schema.
 */
import { useState, useEffect, useRef } from '@wordpress/element';
import {
	Button,
	RangeControl,
	SelectControl,
	TextControl,
	TextareaControl,
	ToggleControl,
} from '@wordpress/components';
import apiFetch from '@wordpress/api-fetch';
import {
	buildGradient,
	DIRECTIONS,
	getAt,
	move,
	newItem,
	parseGradient,
	shapeMask,
	type EdgeShape,
	type Gradient,
	type MenuItem,
	type Tree,
} from './model';
import {
	ENTRANCE_GROUPS,
	ENTRANCES,
	entranceGroup,
	GRADIENTS,
	SNS_SERVICES,
	BAR_ICONS,
	BAR_KINDS,
	BAR_MAX,
	type Field,
} from './schema';

type Change = ( path: string, value: unknown ) => void;
type Config = {
	shapes?: EdgeShape[];
	palette?: Array< { color: string; name: string } >;
	languages?: Array< { slug: string; name: string } >;
};

export function ColorField( {
	label,
	value,
	onChange,
	palette,
	help,
}: {
	label: string;
	value: string;
	onChange: ( v: string ) => void;
	palette?: Config[ 'palette' ];
	help?: string;
} ) {
	let hex = '#ffffff';
	if ( /^#[0-9a-f]{6}$/i.test( value ) ) {
		hex = value;
	} else if ( /^#[0-9a-f]{3}$/i.test( value ) ) {
		hex = value.replace( /^#(.)(.)(.)$/, '#$1$1$2$2$3$3' );
	}
	return (
		<div className="neco-hstudio-field neco-hstudio-color">
			<span className="neco-hstudio-label">{ label }</span>
			<div className="neco-hstudio-color__row">
				<input
					type="color"
					value={ hex }
					aria-label={ label }
					onChange={ ( e ) => onChange( e.target.value ) }
				/>
				<input
					type="text"
					className="neco-hstudio-color__text"
					value={ value }
					placeholder="（なし）"
					aria-label={ `${ label }（コード）` }
					onChange={ ( e ) => onChange( e.target.value.trim() ) }
				/>
				<Button
					size="small"
					variant="tertiary"
					onClick={ () => onChange( '' ) }
					disabled={ value === '' }
				>
					クリア
				</Button>
			</div>
			{ !! palette?.length && (
				<div className="neco-hstudio-swatches">
					{ palette.slice( 0, 12 ).map( ( item ) => (
						<button
							key={ item.color + item.name }
							type="button"
							title={ item.name }
							aria-label={ item.name }
							style={ { background: item.color } }
							className={
								item.color === value ? 'is-active' : ''
							}
							onClick={ () => onChange( item.color ) }
						/>
					) ) }
				</div>
			) }
			{ help && <p className="neco-hstudio-help">{ help }</p> }
		</div>
	);
}

export function MediaField( {
	label,
	value,
	onChange,
}: {
	label: string;
	value: string;
	onChange: ( v: string ) => void;
} ) {
	const pick = () => {
		const media = ( window as any ).wp?.media;
		if ( ! media ) {
			// eslint-disable-next-line no-alert
			const url = window.prompt( '画像のURL', value );
			if ( url !== null ) {
				onChange( url.trim() );
			}
			return;
		}
		const frame = media( {
			title: label,
			library: { type: 'image' },
			multiple: false,
			button: { text: 'この画像を使う' },
		} );
		frame.on( 'select', () => {
			const item = frame.state().get( 'selection' ).first()?.toJSON();
			if ( item?.url ) {
				onChange( item.url );
			}
		} );
		frame.open();
	};
	return (
		<div className="neco-hstudio-field neco-hstudio-media">
			<span className="neco-hstudio-label">{ label }</span>
			{ value && <img src={ value } alt="" /> }
			<div className="neco-hstudio-media__row">
				<Button variant="secondary" size="small" onClick={ pick }>
					{ value ? '画像を変える' : '画像を選ぶ' }
				</Button>
				{ value && (
					<Button
						variant="tertiary"
						size="small"
						isDestructive
						onClick={ () => onChange( '' ) }
					>
						外す
					</Button>
				) }
			</div>
		</div>
	);
}

type Found = { id: number; title: string; url: string; subtype?: string };

/**
 * A link: typed, or picked from the site's pages and posts.
 * @param root0
 * @param root0.label
 * @param root0.value
 * @param root0.onChange
 * @param root0.onPick
 */
export function LinkField( {
	label,
	value,
	onChange,
	onPick,
}: {
	label: string;
	value: string;
	onChange: ( v: string ) => void;
	onPick?: ( found: Found ) => void;
} ) {
	const [ open, setOpen ] = useState( false );
	const [ term, setTerm ] = useState( '' );
	const [ found, setFound ] = useState< Found[] >( [] );
	useEffect( () => {
		if ( ! open ) {
			return;
		}
		let live = true;
		const t = window.setTimeout( () => {
			apiFetch< Found[] >( {
				path: `/wp/v2/search?per_page=8&type=post&search=${ encodeURIComponent(
					term
				) }`,
			} )
				.then(
					( list ) =>
						live && setFound( Array.isArray( list ) ? list : [] )
				)
				.catch( () => live && setFound( [] ) );
		}, 200 );
		return () => {
			live = false;
			window.clearTimeout( t );
		};
	}, [ open, term ] );
	const toPath = ( url: string ) => {
		try {
			const u = new URL( url );
			return u.origin === window.location.origin
				? u.pathname + u.search + u.hash
				: url;
		} catch {
			return url;
		}
	};
	return (
		<div className="neco-hstudio-field neco-hstudio-link">
			<div className="neco-hstudio-link__row">
				<TextControl
					__nextHasNoMarginBottom
					label={ label }
					value={ value }
					placeholder="/about/ や https://…"
					onChange={ ( v ) => onChange( v ) }
				/>
				<Button
					size="small"
					variant="secondary"
					onClick={ () => setOpen( ! open ) }
					aria-expanded={ open }
				>
					ページから選ぶ
				</Button>
			</div>
			{ open && (
				<div className="neco-hstudio-link__search">
					<input
						type="search"
						placeholder="ページを検索"
						aria-label="ページを検索"
						value={ term }
						onChange={ ( e ) => setTerm( e.target.value ) }
					/>
					<ul>
						{ found.map( ( item ) => (
							<li key={ item.id }>
								<button
									type="button"
									onClick={ () => {
										onChange( toPath( item.url ) );
										onPick?.( {
											...item,
											url: toPath( item.url ),
										} );
										setOpen( false );
									} }
								>
									<span
										dangerouslySetInnerHTML={ {
											__html: item.title || '（無題）',
										} }
									/>
									<small>{ toPath( item.url ) }</small>
								</button>
							</li>
						) ) }
						{ ! found.length && (
							<li className="is-empty">見つかりません</li>
						) }
					</ul>
				</div>
			) }
		</div>
	);
}

/**
 * Menu items (one level of sub items).
 * @param root0
 * @param root0.items
 * @param root0.onChange
 * @param root0.languages
 * @param root0.depth
 */
/** Note in an item's summary line about where it shows. */
const SHOW_NOTE: Record< string, string > = {
	all: '',
	pc: ' ・PCだけ',
	sp: ' ・スマホだけ',
};

export function MenuEditor( {
	items,
	onChange,
	languages,
	depth = 0,
}: {
	items: MenuItem[];
	onChange: ( items: MenuItem[] ) => void;
	languages?: Config[ 'languages' ];
	depth?: number;
} ) {
	const [ openIndex, setOpenIndex ] = useState< number | null >( null );
	const set = ( index: number, patch: Partial< MenuItem > ) =>
		onChange(
			items.map( ( item, i ) =>
				i === index ? { ...item, ...patch } : item
			)
		);
	return (
		<div className={ `neco-hstudio-menu depth-${ depth }` }>
			<ol>
				{ items.map( ( item, index ) => (
					<li
						key={ index }
						className={ openIndex === index ? 'is-open' : '' }
					>
						<div className="neco-hstudio-menu__head">
							<button
								type="button"
								className="neco-hstudio-menu__name"
								onClick={ () =>
									setOpenIndex(
										openIndex === index ? null : index
									)
								}
								aria-expanded={ openIndex === index }
							>
								<strong>
									{ item.label || '（名前なし）' }
								</strong>
								<small>
									{ item.url }
									{ item.children?.length
										? ` · サブ ${ item.children.length }件`
										: '' }
									{ item.lang ? ` [${ item.lang }]` : '' }
									{ SHOW_NOTE[ item.show || 'all' ] }
								</small>
							</button>
							<Button
								size="small"
								icon="arrow-up-alt2"
								label="上へ"
								disabled={ index === 0 }
								onClick={ () =>
									onChange( move( items, index, -1 ) )
								}
							/>
							<Button
								size="small"
								icon="arrow-down-alt2"
								label="下へ"
								disabled={ index === items.length - 1 }
								onClick={ () =>
									onChange( move( items, index, 1 ) )
								}
							/>
							<Button
								size="small"
								icon="trash"
								label="削除"
								isDestructive
								onClick={ () =>
									onChange(
										items.filter( ( _, i ) => i !== index )
									)
								}
							/>
						</div>
						{ openIndex === index && (
							<div className="neco-hstudio-menu__body">
								<TextControl
									__nextHasNoMarginBottom
									label="表示名"
									value={ item.label }
									onChange={ ( v ) =>
										set( index, { label: v } )
									}
								/>
								<LinkField
									label="リンク先"
									value={ item.url }
									onChange={ ( v ) =>
										set( index, { url: v } )
									}
									onPick={ ( found ) =>
										! item.label &&
										set( index, {
											url: found.url,
											label: found.title.replace(
												/<[^>]+>/g,
												''
											),
										} )
									}
								/>
								{ !! languages?.length && (
									<SelectControl
										__nextHasNoMarginBottom
										label="表示する言語"
										value={ item.lang }
										options={ [
											{
												value: '',
												label: 'すべての言語',
											},
											...languages.map( ( l ) => ( {
												value: l.slug,
												label: l.name,
											} ) ),
										] }
										onChange={ ( v ) =>
											set( index, { lang: v } )
										}
									/>
								) }
								<SelectControl
									__nextHasNoMarginBottom
									label="表示する画面"
									value={ item.show || 'all' }
									options={ [
										{ value: 'all', label: 'PCとスマホ' },
										{
											value: 'pc',
											label: 'PCのメニューだけ',
										},
										{
											value: 'sp',
											label: 'スマホのメニューだけ',
										},
									] }
									onChange={ ( v ) =>
										set( index, {
											show: v as MenuItem[ 'show' ],
										} )
									}
								/>
								{ depth === 0 && (
									<div className="neco-hstudio-menu__children">
										<span className="neco-hstudio-label">
											サブメニュー（マウスを乗せると出ます）
										</span>
										<MenuEditor
											items={ item.children || [] }
											depth={ 1 }
											languages={ languages }
											onChange={ ( children ) =>
												set( index, { children } )
											}
										/>
									</div>
								) }
							</div>
						) }
					</li>
				) ) }
			</ol>
			<Button
				variant="secondary"
				size="small"
				icon="plus"
				onClick={ () => {
					onChange( [
						...items,
						newItem( depth ? 'サブ項目' : '新しい項目', '/' ),
					] );
					setOpenIndex( items.length );
				} }
			>
				{ depth ? 'サブ項目を追加' : '項目を追加' }
			</Button>
		</div>
	);
}

type Group = { title: string; items: MenuItem[] };

export function GroupsEditor( {
	groups,
	onChange,
	languages,
}: {
	groups: Group[];
	onChange: ( groups: Group[] ) => void;
	languages?: Config[ 'languages' ];
} ) {
	return (
		<div className="neco-hstudio-groups">
			{ groups.map( ( group, index ) => (
				<fieldset key={ index } className="neco-hstudio-group">
					<div className="neco-hstudio-group__head">
						<TextControl
							__nextHasNoMarginBottom
							label={ `見出し ${ index + 1 }` }
							value={ group.title }
							placeholder="（見出しなし）"
							onChange={ ( title ) =>
								onChange(
									groups.map( ( g, i ) =>
										i === index ? { ...g, title } : g
									)
								)
							}
						/>
						<Button
							size="small"
							icon="arrow-up-alt2"
							label="上へ"
							disabled={ index === 0 }
							onClick={ () =>
								onChange( move( groups, index, -1 ) )
							}
						/>
						<Button
							size="small"
							icon="arrow-down-alt2"
							label="下へ"
							disabled={ index === groups.length - 1 }
							onClick={ () =>
								onChange( move( groups, index, 1 ) )
							}
						/>
						<Button
							size="small"
							icon="trash"
							label="このまとまりを削除"
							isDestructive
							onClick={ () =>
								onChange(
									groups.filter( ( _, i ) => i !== index )
								)
							}
						/>
					</div>
					<MenuEditor
						items={ group.items }
						languages={ languages }
						onChange={ ( items ) =>
							onChange(
								groups.map( ( g, i ) =>
									i === index ? { ...g, items } : g
								)
							)
						}
					/>
				</fieldset>
			) ) }
			<Button
				variant="secondary"
				size="small"
				icon="plus"
				onClick={ () =>
					onChange( [
						...groups,
						{ title: '', items: [ newItem( '新しい項目', '/' ) ] },
					] )
				}
			>
				まとまり（列）を追加
			</Button>
		</div>
	);
}

type Sns = { service: string; url: string };

export function SnsEditor( {
	list,
	onChange,
}: {
	list: Sns[];
	onChange: ( list: Sns[] ) => void;
} ) {
	return (
		<div className="neco-hstudio-sns">
			{ list.map( ( item, index ) => (
				<div key={ index } className="neco-hstudio-sns__row">
					<SelectControl
						__nextHasNoMarginBottom
						label="サービス"
						hideLabelFromVision
						value={ item.service }
						options={ SNS_SERVICES.map( ( [ value, label ] ) => ( {
							value,
							label,
						} ) ) }
						onChange={ ( service ) =>
							onChange(
								list.map( ( s, i ) =>
									i === index ? { ...s, service } : s
								)
							)
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						label="URL"
						hideLabelFromVision
						placeholder="https://…"
						value={ item.url }
						onChange={ ( url ) =>
							onChange(
								list.map( ( s, i ) =>
									i === index ? { ...s, url } : s
								)
							)
						}
					/>
					<Button
						size="small"
						icon="arrow-up-alt2"
						label="上へ"
						disabled={ index === 0 }
						onClick={ () => onChange( move( list, index, -1 ) ) }
					/>
					<Button
						size="small"
						icon="trash"
						label="削除"
						isDestructive
						onClick={ () =>
							onChange( list.filter( ( _, i ) => i !== index ) )
						}
					/>
				</div>
			) ) }
			<Button
				variant="secondary"
				size="small"
				icon="plus"
				onClick={ () =>
					onChange( [
						...list,
						{
							service:
								SNS_SERVICES.find(
									( [ s ] ) =>
										! list.some(
											( item ) => item.service === s
										)
								)?.[ 0 ] || 'x',
							url: '',
						},
					] )
				}
			>
				SNSを追加
			</Button>
		</div>
	);
}

/**
 * A gradient made from two colors and a direction (CSS stays available for the curious).
 * @param root0
 * @param root0.label
 * @param root0.value
 * @param root0.onChange
 * @param root0.palette
 */
export type BarTab = {
	kind: string;
	icon: string;
	label: string;
	url: string;
};

/** Default icon and label for a kind of bottom bar button. */
const BAR_DEFAULTS: Record< string, [ string, string ] > = {
	link: [ 'home', 'ホーム' ],
	menu: [ 'menu', 'メニュー' ],
	search: [ 'search', '検索' ],
	toc: [ 'toc', '目次' ],
	top: [ 'up', 'トップへ' ],
};

export function TabsEditor( {
	list,
	onChange,
}: {
	list: BarTab[];
	onChange: ( list: BarTab[] ) => void;
} ) {
	const update = ( index: number, patch: Partial< BarTab > ) =>
		onChange(
			list.map( ( tab, i ) =>
				i === index ? { ...tab, ...patch } : tab
			)
		);
	return (
		<div className="neco-hstudio-tabs">
			{ list.map( ( tab, index ) => (
				<div key={ index } className="neco-hstudio-tabs__row">
					<div className="neco-hstudio-tabs__line">
						<SelectControl
							__nextHasNoMarginBottom
							label="はたらき"
							value={ tab.kind }
							options={ BAR_KINDS.map( ( [ value, label ] ) => ( {
								value,
								label,
							} ) ) }
							onChange={ ( kind ) => {
								const [ icon, label ] = BAR_DEFAULTS[
									kind
								] || [ tab.icon, tab.label ];
								const known = Object.values(
									BAR_DEFAULTS
								).some( ( [ , l ] ) => l === tab.label );
								update( index, {
									kind,
									icon,
									label:
										known || ! tab.label
											? label
											: tab.label,
								} );
							} }
						/>
						<SelectControl
							__nextHasNoMarginBottom
							label="アイコン"
							value={ tab.icon }
							options={ BAR_ICONS.map( ( [ value, label ] ) => ( {
								value,
								label,
							} ) ) }
							onChange={ ( icon ) => update( index, { icon } ) }
						/>
					</div>
					<TextControl
						__nextHasNoMarginBottom
						label="文字"
						value={ tab.label }
						maxLength={ 20 }
						onChange={ ( label ) => update( index, { label } ) }
					/>
					{ tab.kind === 'link' && (
						<LinkField
							label="リンク先（tel:・mailto: も可）"
							value={ tab.url }
							onChange={ ( url ) => update( index, { url } ) }
						/>
					) }
					<div className="neco-hstudio-tabs__tools">
						<Button
							size="small"
							icon="arrow-up-alt2"
							label="前へ"
							disabled={ index === 0 }
							onClick={ () =>
								onChange( move( list, index, -1 ) )
							}
						/>
						<Button
							size="small"
							icon="arrow-down-alt2"
							label="後へ"
							disabled={ index === list.length - 1 }
							onClick={ () => onChange( move( list, index, 1 ) ) }
						/>
						<Button
							size="small"
							icon="trash"
							label="削除"
							isDestructive
							onClick={ () =>
								onChange(
									list.filter( ( _, i ) => i !== index )
								)
							}
						/>
					</div>
				</div>
			) ) }
			<Button
				variant="secondary"
				size="small"
				icon="plus"
				disabled={ list.length >= BAR_MAX }
				onClick={ () =>
					onChange( [
						...list,
						{ kind: 'link', icon: 'home', label: '', url: '' },
					] )
				}
			>
				ボタンを追加
			</Button>
			{ list.some( ( tab ) => tab.kind === 'link' && ! tab.url ) && (
				<p className="neco-hstudio-help">
					リンク先が空のボタンは保存されません。
				</p>
			) }
		</div>
	);
}

export function GradientField( {
	label,
	value,
	onChange,
	palette,
	optional = false,
	help,
}: {
	label: string;
	value: string;
	onChange: ( v: string ) => void;
	palette?: Config[ 'palette' ];
	optional?: boolean;
	help?: string;
} ) {
	// An optional gradient (a layer): empty means off, with a button to add one.
	if ( optional && ! value ) {
		return (
			<div className="neco-hstudio-field neco-hstudio-gradient">
				<span className="neco-hstudio-label">{ label }</span>
				<Button
					variant="secondary"
					size="small"
					icon="plus"
					onClick={ () =>
						onChange( 'linear-gradient(180deg, #000000, #0e4ea3)' )
					}
				>
					グラデーションを重ねる
				</Button>
				{ help && <p className="neco-hstudio-help">{ help }</p> }
			</div>
		);
	}
	const parsed = parseGradient( value );
	const g: Gradient = parsed || {
		type: 'linear',
		angle: 135,
		from: '#0e4ea3',
		to: '#3b7dd8',
	};
	const set = ( patch: Partial< Gradient > ) =>
		onChange( buildGradient( { ...g, ...patch } ) );
	return (
		<div className="neco-hstudio-field neco-hstudio-gradient">
			<span className="neco-hstudio-label">{ label }</span>
			<div
				className="neco-hstudio-gradient__preview"
				style={ { background: value || buildGradient( g ) } }
				aria-hidden="true"
			/>
			{ ! parsed && value && (
				<p className="neco-hstudio-help">
					3色以上などで指定されたグラデーションです。下で色を選ぶと2色のグラデーションに置き換わります。
				</p>
			) }
			<ColorField
				label="始まりの色"
				value={ g.from }
				onChange={ ( from ) => set( { from } ) }
				palette={ palette }
			/>
			<ColorField
				label="終わりの色"
				value={ g.to }
				onChange={ ( to ) => set( { to } ) }
				palette={ palette }
			/>
			<span className="neco-hstudio-label">向き</span>
			<div
				className="neco-hstudio-buttons neco-hstudio-directions"
				role="radiogroup"
				aria-label="グラデーションの向き"
			>
				{ DIRECTIONS.map( ( [ angle, arrow, name ] ) => (
					<button
						key={ angle }
						type="button"
						role="radio"
						title={ name }
						aria-label={ name }
						aria-checked={
							g.type === 'linear' && g.angle === angle
						}
						className={
							g.type === 'linear' && g.angle === angle
								? 'is-active'
								: ''
						}
						onClick={ () => set( { type: 'linear', angle } ) }
					>
						{ arrow }
					</button>
				) ) }
				<button
					type="button"
					role="radio"
					title="中心から外へ（円形）"
					aria-label="中心から外へ（円形）"
					aria-checked={ g.type === 'radial' }
					className={ g.type === 'radial' ? 'is-active' : '' }
					onClick={ () => set( { type: 'radial' } ) }
				>
					◎
				</button>
			</div>
			{ g.type === 'linear' && (
				<RangeControl
					__nextHasNoMarginBottom
					label="角度（度）"
					value={ g.angle }
					min={ 0 }
					max={ 359 }
					onChange={ ( angle ) =>
						set( {
							angle: typeof angle === 'number' ? angle : 180,
						} )
					}
				/>
			) }
			<span className="neco-hstudio-label">見本から選ぶ</span>
			<div className="neco-hstudio-gradients">
				{ GRADIENTS.map( ( [ css, name ] ) => (
					<button
						key={ css }
						type="button"
						title={ name }
						aria-label={ name }
						className={ css === value ? 'is-active' : '' }
						style={ { background: css } }
						onClick={ () => onChange( css ) }
					/>
				) ) }
			</div>
			<details className="neco-hstudio-advanced">
				<summary>CSSで直接指定する（上級者向け）</summary>
				<TextControl
					__nextHasNoMarginBottom
					label="CSS"
					value={ value }
					onChange={ onChange }
					help="例：linear-gradient(135deg, #0e4ea3, #3b7dd8)"
				/>
			</details>
			{ optional && (
				<Button
					variant="link"
					isDestructive
					onClick={ () => onChange( '' ) }
				>
					重ねるのをやめる
				</Button>
			) }
		</div>
	);
}

/**
 * An entrance of the standard editor, in groups, with a button to play it again.
 * @param root0
 * @param root0.label
 * @param root0.value
 * @param root0.onChange
 * @param root0.help
 */
export function EntranceField( {
	label,
	value,
	onChange,
	help,
}: {
	label: string;
	value: string;
	onChange: ( v: string ) => void;
	help?: string;
} ) {
	return (
		<div className="neco-hstudio-field neco-hstudio-entrance">
			<SelectControl
				__nextHasNoMarginBottom
				label={ label }
				value={ value }
				help={ help }
				onChange={ onChange }
			>
				<option value="none">なし</option>
				{ ENTRANCE_GROUPS.map( ( group ) => (
					<optgroup key={ group } label={ group }>
						{ ENTRANCES.filter(
							( [ name ] ) => entranceGroup( name ) === group
						).map( ( [ name, text ] ) => (
							<option key={ name } value={ name }>
								{ text }
							</option>
						) ) }
					</optgroup>
				) ) }
			</SelectControl>
			{ value !== 'none' && (
				<Button
					size="small"
					variant="secondary"
					icon="controls-play"
					onClick={ () =>
						window.dispatchEvent(
							new window.CustomEvent( 'neco-hs-replay' )
						)
					}
				>
					プレビューでもう一度見る
				</Button>
			) }
		</div>
	);
}

/**
 * Edge shapes as small pictures (the part that stays is drawn in the theme color).
 * @param root0
 * @param root0.label
 * @param root0.value
 * @param root0.onChange
 * @param root0.shapes
 * @param root0.flipY
 * @param root0.help
 */
export function ShapeField( {
	label,
	value,
	onChange,
	shapes,
	flipY,
	help,
}: {
	label: string;
	value: string;
	onChange: ( v: string ) => void;
	shapes: EdgeShape[];
	flipY?: boolean;
	help?: string;
} ) {
	return (
		<div className="neco-hstudio-field">
			<span className="neco-hstudio-label">{ label }</span>
			<div
				className="neco-hstudio-shapes"
				role="radiogroup"
				aria-label={ label }
			>
				{ [
					{ name: 'none', label: 'まっすぐ（なし）', paths: [] },
					...shapes,
				].map( ( shape ) => {
					const mask =
						shape.name === 'none'
							? 'none'
							: shapeMask( shape, false, flipY );
					return (
						<button
							key={ shape.name }
							type="button"
							role="radio"
							aria-checked={ value === shape.name }
							className={
								value === shape.name ? 'is-active' : ''
							}
							onClick={ () => onChange( shape.name ) }
						>
							<span
								className={ `neco-hstudio-shapes__pic${
									flipY ? ' is-top' : ''
								}` }
								style={
									shape.name === 'none'
										? {}
										: ( {
												WebkitMaskImage: mask,
												maskImage: mask,
										  } as Record< string, string > )
								}
								aria-hidden="true"
							/>
							<span className="neco-hstudio-shapes__name">
								{ shape.label }
							</span>
						</button>
					);
				} ) }
			</div>
			{ help && <p className="neco-hstudio-help">{ help }</p> }
		</div>
	);
}

/**
 * Any field of the schema.
 * @param root0
 * @param root0.field
 * @param root0.settings
 * @param root0.onChange
 * @param root0.config
 */
export function FieldControl( {
	field,
	settings,
	onChange,
	config,
}: {
	field: Field;
	settings: Tree;
	onChange: Change;
	config: Config;
} ) {
	const value = getAt( settings, field.path );
	const set = ( v: unknown ) => onChange( field.path, v );
	const ref = useRef< HTMLDivElement >( null );
	switch ( field.type ) {
		case 'range':
			return (
				<div className="neco-hstudio-field">
					<RangeControl
						__nextHasNoMarginBottom
						label={ `${ field.label }${
							field.unit ? `（${ field.unit }）` : ''
						}` }
						value={ Number( value ) }
						min={ field.min }
						max={ field.max }
						step={ field.step || 1 }
						help={ field.help }
						onChange={ ( v ) =>
							set( typeof v === 'number' ? v : field.min )
						}
					/>
				</div>
			);
		case 'color':
			return (
				<ColorField
					label={ field.label }
					value={ String( value ?? '' ) }
					onChange={ set }
					palette={ config.palette }
					help={ field.help }
				/>
			);
		case 'toggle':
			return (
				<div className="neco-hstudio-field">
					<ToggleControl
						__nextHasNoMarginBottom
						label={ field.label }
						checked={ !! value }
						help={ field.help }
						onChange={ ( v ) => set( v ) }
					/>
				</div>
			);
		case 'select':
			return (
				<div className="neco-hstudio-field">
					<SelectControl
						__nextHasNoMarginBottom
						label={ field.label }
						value={ String( value ) }
						help={ field.help }
						options={ ( field.options || [] ).map(
							( [ v, label ] ) => ( { value: v, label } )
						) }
						onChange={ ( v ) =>
							set( typeof value === 'number' ? Number( v ) : v )
						}
					/>
				</div>
			);
		case 'buttons':
			return (
				<div className="neco-hstudio-field" ref={ ref }>
					<span className="neco-hstudio-label">{ field.label }</span>
					<div
						className="neco-hstudio-buttons"
						role="radiogroup"
						aria-label={ field.label }
					>
						{ ( field.options || [] ).map( ( [ v, label ] ) => (
							<button
								key={ v }
								type="button"
								role="radio"
								aria-checked={ String( value ) === v }
								className={
									String( value ) === v ? 'is-active' : ''
								}
								onClick={ () => set( v ) }
							>
								{ label }
							</button>
						) ) }
					</div>
					{ field.help && (
						<p className="neco-hstudio-help">{ field.help }</p>
					) }
				</div>
			);
		case 'text':
			return (
				<div className="neco-hstudio-field">
					<TextControl
						__nextHasNoMarginBottom
						label={ field.label }
						value={ String( value ?? '' ) }
						help={ field.help }
						onChange={ set }
					/>
				</div>
			);
		case 'textarea':
			return (
				<div className="neco-hstudio-field">
					<TextareaControl
						__nextHasNoMarginBottom
						label={ field.label }
						value={ String( value ?? '' ) }
						help={ field.help }
						onChange={ set }
						rows={ 4 }
					/>
				</div>
			);
		case 'link':
			return (
				<LinkField
					label={ field.label }
					value={ String( value ?? '' ) }
					onChange={ set }
				/>
			);
		case 'media':
			return (
				<>
					<MediaField
						label={ field.label }
						value={ String( value ?? '' ) }
						onChange={ set }
					/>
					{ field.help && (
						<p className="neco-hstudio-help">{ field.help }</p>
					) }
				</>
			);
		case 'gradient':
			return (
				<GradientField
					label={ field.label }
					value={ String( value ?? '' ) }
					onChange={ set }
					palette={ config.palette }
					optional={ !! field.optional }
					help={ field.help }
				/>
			);
		case 'heading':
			return (
				<div className="neco-hstudio-subhead">
					<h3>{ field.label }</h3>
					{ field.help && (
						<p className="neco-hstudio-help">{ field.help }</p>
					) }
				</div>
			);
		case 'shape':
			return (
				<ShapeField
					label={ field.label }
					value={ String( value ?? 'none' ) }
					onChange={ set }
					shapes={ config.shapes || [] }
					flipY={ field.path.startsWith( 'footer.' ) }
					help={ field.help }
				/>
			);
		case 'entrance':
			return (
				<EntranceField
					label={ field.label }
					value={ String( value ?? 'none' ) }
					onChange={ set }
					help={ field.help }
				/>
			);
		case 'menu':
			return (
				<div className="neco-hstudio-field">
					<span className="neco-hstudio-label">{ field.label }</span>
					<MenuEditor
						items={ ( value as MenuItem[] ) || [] }
						onChange={ set }
						languages={ config.languages }
					/>
				</div>
			);
		case 'groups':
			return (
				<div className="neco-hstudio-field">
					<span className="neco-hstudio-label">{ field.label }</span>
					<GroupsEditor
						groups={ ( value as Group[] ) || [] }
						onChange={ set }
						languages={ config.languages }
					/>
				</div>
			);
		case 'tabs':
			return (
				<div className="neco-hstudio-field">
					<span className="neco-hstudio-label">{ field.label }</span>
					{ field.help && (
						<p className="neco-hstudio-help">{ field.help }</p>
					) }
					<TabsEditor
						list={ ( value as BarTab[] ) || [] }
						onChange={ set }
					/>
				</div>
			);
		case 'sns':
			return (
				<div className="neco-hstudio-field">
					{ field.help && (
						<p className="neco-hstudio-help">{ field.help }</p>
					) }
					<SnsEditor
						list={ ( value as Sns[] ) || [] }
						onChange={ set }
					/>
				</div>
			);
	}
	return null;
}
