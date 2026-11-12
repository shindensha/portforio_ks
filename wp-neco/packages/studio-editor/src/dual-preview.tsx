/**
 * デュアルプレビュー (design §7.1.4, D-18): a read-only phone-width preview next to the editor
 * canvas, built from the same block store, so unsaved changes appear right away.
 *
 * - Modes: "PC＋スマホ" (canvas + 390px preview), "スマホのみ" (the canvas switches to the
 *   Mobile preview), "オフ". Remembered per browser.
 * - The selected block is outlined in the preview too.
 * - Badge "スマホで上書き中" when the selected block has phone-only values.
 * - Updates are debounced (300 ms) and paused while a drag adjustment is in progress.
 * - Placed between the canvas and the sidebar; when the editor layout cannot be found it falls
 *   back to a floating panel.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	createPortal,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { dispatch, useSelect } from '@wordpress/data';
import { BlockPreview } from '@wordpress/block-editor';
import { parse, hasBlockSupport } from '@wordpress/blocks';
import { deviceCss, specsFor } from './drag/model';
import apiFetch from '@wordpress/api-fetch';
import { Button, ButtonGroup, SelectControl } from '@wordpress/components';
import {
	chooseDevice,
	useEditDevice,
} from '../../editor-core/src/editing-context';

export type Mode = 'dual' | 'mobile' | 'off';
const STORAGE_KEY = 'neco-dual-preview';
const WIDTH = 390;
const listeners = new Set< ( mode: Mode ) => void >();

function readMode(): Mode {
	try {
		const value = window.localStorage.getItem( STORAGE_KEY );
		return value === 'dual' || value === 'mobile' ? value : 'off';
	} catch {
		return 'off';
	}
}

let mode: Mode = readMode();

export function setMode( next: Mode ): void {
	mode = next;
	try {
		window.localStorage.setItem( STORAGE_KEY, next );
	} catch {
		// Session only.
	}
	const editor = dispatch( 'core/editor' ) as any;
	if ( next === 'mobile' ) {
		editor?.setDeviceType?.( 'Mobile' );
	} else {
		editor?.setDeviceType?.( 'Desktop' );
	}
	listeners.forEach( ( listener ) => listener( next ) );
}

export function useMode(): Mode {
	const [ value, setValue ] = useState( mode );
	useEffect( () => {
		listeners.add( setValue );
		return () => {
			listeners.delete( setValue );
		};
	}, [] );
	return value;
}

/** Switch shown in the Studio sidebar and the block toolbar menu. */
export function ModeSwitch() {
	const current = useMode();
	const options: Array< [ Mode, string ] > = [
		[ 'dual', __( 'PC＋スマホ', 'wp-neco' ) ],
		[ 'mobile', __( 'スマホのみ', 'wp-neco' ) ],
		[ 'off', __( 'オフ', 'wp-neco' ) ],
	];
	return (
		<ButtonGroup
			className="neco-dual-switch"
			aria-label={ __( 'デュアルプレビュー', 'wp-neco' ) }
		>
			{ options.map( ( [ value, label ] ) => (
				<Button
					key={ value }
					size="compact"
					variant={ current === value ? 'primary' : 'secondary' }
					aria-pressed={ current === value }
					onClick={ () => setMode( value ) }
				>
					{ label }
				</Button>
			) ) }
		</ButtonGroup>
	);
}

/**
 * Phone-only values of a block (drag sizes, container ratios, hero slide position…).
 * @param attributes
 */
export function mobileOverrides( attributes: Record< string, any > ): string[] {
	const out: string[] = [];
	const size = attributes?.necoSize?.mobile;
	if ( size && typeof size === 'object' ) {
		out.push( ...Object.keys( size ) );
	}
	if ( attributes?.ratios?.mobile ) {
		out.push( 'ratios' );
	}
	if ( attributes?.mobileContentPosition ) {
		out.push( 'mobileContentPosition' );
	}
	if ( attributes?.mobileMediaUrl ) {
		out.push( 'mobileMediaUrl' );
	}
	if ( attributes?.necoFx?.devices?.mobile ) {
		out.push( 'necoFx' );
	}
	return out;
}

function useDebouncedBlocks(): any[] {
	const blocks = useSelect(
		( select: any ) => select( 'core/block-editor' ).getBlocks(),
		[]
	);
	const [ shown, setShown ] = useState( blocks );
	const timer = useRef( 0 );
	useEffect( () => {
		window.clearTimeout( timer.current );
		const apply = () => {
			// Paused during drag adjustment (PERF-02).
			if ( document.body.classList.contains( 'neco-dragging' ) ) {
				timer.current = window.setTimeout( apply, 300 );
				return;
			}
			setShown( blocks );
		};
		timer.current = window.setTimeout( apply, 300 );
		return () => window.clearTimeout( timer.current );
	}, [ blocks ] );
	return shown;
}

/**
 * Translations of the post for the preview's language switch (I18N-07), when the Translate
 * module is on. Language slug → translated post content.
 */
function useTranslations(): Record<
	string,
	{ name: string; content: string }
> {
	const postId = useSelect(
		( s: any ) => Number( s( 'core/editor' )?.getCurrentPostId?.() ) || 0,
		[]
	);
	const [ list, setList ] = useState<
		Record< string, { name: string; content: string } >
	>( {} );
	useEffect( () => {
		if ( ! postId || ! ( window as any ).necoTranslate?.available ) {
			return;
		}
		apiFetch( { path: `/neco/v1/translate/prepare/${ postId }` } )
			.then( ( data: any ) => {
				const out: Record< string, { name: string; content: string } > =
					{};
				for ( const [ slug, item ] of Object.entries< any >(
					data?.translations || {}
				) ) {
					if ( item?.content ) {
						out[ slug ] = {
							name:
								data.languages?.find(
									( l: any ) => l.slug === slug
								)?.name || slug,
							content: item.content,
						};
					}
				}
				setList( out );
			} )
			.catch( () => setList( {} ) );
	}, [ postId ] );
	return list;
}

function PreviewPanel() {
	const edited = useDebouncedBlocks();
	const translations = useTranslations();
	const [ language, setLanguage ] = useState( '' );
	const translated = useMemo(
		() =>
			language && translations[ language ]
				? parse( translations[ language ].content )
				: null,
		[ language, translations ]
	);
	const blocks = translated || edited;
	const { selected, attributes } = useSelect( ( select: any ) => {
		const editor = select( 'core/block-editor' );
		const id = editor.getSelectedBlockClientId();
		return {
			selected: id as string | null,
			attributes: id ? editor.getBlockAttributes( id ) : null,
		};
	}, [] );
	const overrides = attributes ? mobileOverrides( attributes ) : [];
	const editing = useEditDevice();
	const styles = useMemo( () => {
		const rules: string[] = [];
		const walk = ( items: any[] ) => {
			for ( const block of items ) {
				const specs = specsFor( block.name, {
					padding: Boolean(
						hasBlockSupport( block.name, 'spacing.padding' )
					),
					margin: Boolean(
						hasBlockSupport( block.name, 'spacing.margin' )
					),
				} );
				rules.push(
					deviceCss( block.clientId, block.attributes, specs )
				);
				walk( block.innerBlocks || [] );
			}
		};
		walk( blocks );
		if ( selected ) {
			rules.push(
				`[data-block="${ selected }"]{outline:2px solid #3858e9 !important;outline-offset:2px;}`
			);
		}
		return [ { css: rules.join( '\n' ) } ];
	}, [ blocks, selected ] );
	return (
		<aside
			className="neco-dual"
			aria-label={ __( 'スマホ表示のプレビュー', 'wp-neco' ) }
		>
			<div className="neco-dual__head">
				<strong>{ __( 'スマホ（390px）', 'wp-neco' ) }</strong>
				{ overrides.length > 0 && (
					<span
						className="neco-dual__badge"
						title={ overrides.join( ', ' ) }
					>
						{ __( 'スマホで上書き中', 'wp-neco' ) }
					</span>
				) }
				{ attributes && overrides.length === 0 && (
					<span className="neco-dual__note">
						{ __( '選択中のブロックはPCと同じ設定', 'wp-neco' ) }
					</span>
				) }
				<Button
					size="small"
					variant={ editing === 'mobile' ? 'primary' : 'secondary' }
					isPressed={ editing === 'mobile' }
					onClick={ () =>
						chooseDevice( editing === 'mobile' ? 'base' : 'mobile' )
					}
					title={ __(
						'デザインバーとサイドバーで、スマホだけの値を編集します。',
						'wp-neco'
					) }
				>
					{ editing === 'mobile'
						? __( 'スマホを編集中', 'wp-neco' )
						: __( 'スマホを編集', 'wp-neco' ) }
				</Button>
				<Button
					size="small"
					icon="no-alt"
					label={ __( 'プレビューを閉じる', 'wp-neco' ) }
					onClick={ () => setMode( 'off' ) }
				/>
			</div>
			{ Object.keys( translations ).length > 0 && (
				<SelectControl
					__nextHasNoMarginBottom
					size="compact"
					label={ __( 'プレビューの言語', 'wp-neco' ) }
					value={ language }
					options={ [
						{
							value: '',
							label: __( 'この記事（編集中）', 'wp-neco' ),
						},
						...Object.entries( translations ).map(
							( [ slug, item ] ) => ( {
								value: slug,
								label: sprintf(
									/* translators: %s: language */
									__( '翻訳：%s（保存済み）', 'wp-neco' ),
									item.name
								),
							} )
						),
					] }
					onChange={ setLanguage }
				/>
			) }
			<div
				className="neco-dual__frame"
				style={ { width: WIDTH } }
				role="button"
				tabIndex={ 0 }
				aria-label={ __( 'スマホの値を編集', 'wp-neco' ) }
				onClick={ () => chooseDevice( 'mobile' ) }
				onKeyDown={ ( event ) => {
					if ( event.key === 'Enter' || event.key === ' ' ) {
						event.preventDefault();
						chooseDevice( 'mobile' );
					}
				} }
			>
				<BlockPreview
					blocks={ blocks }
					viewportWidth={ WIDTH }
					additionalStyles={ styles }
				/>
			</div>
			<p className="neco-dual__hint">
				{ sprintf(
					/* translators: %d: preview width */
					__(
						'編集内容は約0.3秒後に反映されます（幅 %dpx）。',
						'wp-neco'
					),
					WIDTH
				) }
			</p>
		</aside>
	);
}

/** Mounts the preview between the canvas and the sidebar when the mode is "PC＋スマホ". */
export function DualPreview() {
	const current = useMode();
	const [ host, setHost ] = useState< HTMLElement | null >( null );

	useEffect( () => {
		if ( current !== 'dual' ) {
			setHost( null );
			return;
		}
		const body = document.querySelector(
			'.interface-interface-skeleton__body'
		);
		const node = document.createElement( 'div' );
		node.className = 'neco-dual-host';
		if ( body ) {
			const sidebar = body.querySelector(
				':scope > .interface-interface-skeleton__sidebar'
			);
			body.insertBefore( node, sidebar );
		} else {
			node.classList.add( 'is-floating' );
			document.body.appendChild( node );
		}
		setHost( node );
		return () => node.remove();
	}, [ current ] );

	// Keep the canvas on desktop width while the side preview is shown.
	useEffect( () => {
		if ( current === 'dual' ) {
			( dispatch( 'core/editor' ) as any )?.setDeviceType?.( 'Desktop' );
		}
	}, [ current ] );

	return host ? createPortal( <PreviewPanel />, host ) : null;
}
