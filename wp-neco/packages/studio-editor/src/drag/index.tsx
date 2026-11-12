/**
 * Drag adjustment (F10, design §7.1.5) — editor wiring.
 *
 * - Selected block: drag handles above the canvas (handles.tsx), switchable from the block
 *   toolbar ("ドラッグで調整"; remembered per browser).
 * - Sidebar panel "サイズ（WP-NECO）": the same values as numbers, for the device shown in
 *   the editor preview. With PC the panel points to the block's own controls, which edit
 *   the same attributes as the handles.
 */
import { __, sprintf } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment, useEffect, useState } from '@wordpress/element';
import { hasBlockSupport } from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	ToolbarButton,
	ToolbarGroup,
	__experimentalUnitControl as UnitControl,
} from '@wordpress/components';
import {
	canvas,
	commit,
	DEVICE_LABEL,
	DragOverlay,
	measureTokens,
	useDevice,
} from './handles';
import {
	CSS_PROPERTY,
	cssValue,
	describe,
	specsFor,
	storedValue,
	type Spec,
} from './model';

const STORAGE_KEY = 'neco-drag-handles';
const listeners = new Set< ( on: boolean ) => void >();

function readEnabled(): boolean {
	try {
		return window.localStorage.getItem( STORAGE_KEY ) !== 'off';
	} catch {
		return true;
	}
}

let enabled = readEnabled();

function setEnabled( on: boolean ): void {
	enabled = on;
	try {
		window.localStorage.setItem( STORAGE_KEY, on ? 'on' : 'off' );
	} catch {
		// Storage unavailable (private mode): keep the setting for this session only.
	}
	listeners.forEach( ( listener ) => listener( on ) );
}

function useEnabled(): boolean {
	const [ on, setOn ] = useState( enabled );
	useEffect( () => {
		listeners.add( setOn );
		return () => {
			listeners.delete( setOn );
		};
	}, [] );
	return on;
}

function specsOf( name: string ): Spec[] {
	return specsFor( name, {
		padding: Boolean( hasBlockSupport( name, 'spacing.padding' ) ),
		margin: Boolean( hasBlockSupport( name, 'spacing.margin' ) ),
	} );
}

function DevicePanel( {
	clientId,
	attributes,
	specs,
}: {
	clientId: string;
	attributes: Record< string, any >;
	specs: Spec[];
} ) {
	const device = useDevice();
	const [ rawTokens ] = useSettings( 'spacing.spacingSizes' ) as [
		any[] | undefined,
	];
	const tokens = measureTokens( canvas().doc, rawTokens );
	const overridden = specs.filter(
		( spec ) =>
			device !== 'base' &&
			storedValue( attributes, spec, device ) !== undefined
	);

	return (
		<PanelBody
			title={ __( 'サイズ（WP-NECO）', 'wp-neco' ) }
			className="neco-size-panel"
			initialOpen={ device !== 'base' }
		>
			<p className="neco-size-panel__device">
				{ sprintf(
					/* translators: %s: device */
					__( '編集中の画面：%s', 'wp-neco' ),
					DEVICE_LABEL[ device ]
				) }
				{ overridden.length > 0 && (
					<span className="neco-size-panel__badge">
						{ sprintf(
							/* translators: %s: device */
							__( '%sで上書き中', 'wp-neco' ),
							DEVICE_LABEL[ device ]
						) }
					</span>
				) }
			</p>
			<p className="description">
				{ device === 'base'
					? __(
							'キャンバスのハンドルをドラッグするか、ここで数値を入力します。エディター上部のプレビューをタブレット・モバイルにすると、その画面だけの値になります。',
							'wp-neco'
					  )
					: __(
							'この画面だけの値です。空にするとPCの値に戻ります。',
							'wp-neco'
					  ) }
			</p>
			{ specs.map( ( spec ) => {
				const value = storedValue( attributes, spec, device );
				const isToken = Boolean( value?.startsWith( 'var:' ) );
				return (
					<div
						key={ spec.key }
						className="neco-size-panel__row"
						data-neco-size={ spec.key }
					>
						<UnitControl
							__next40pxDefaultSize
							label={ spec.label }
							value={ isToken ? '' : value ?? '' }
							placeholder={
								isToken ? describe( value, tokens ) : undefined
							}
							units={
								spec.unit === '%'
									? [ { value: '%', label: '%' } ]
									: [
											{ value: 'px', label: 'px' },
											{ value: 'rem', label: 'rem' },
											{ value: 'em', label: 'em' },
											{ value: 'vh', label: 'vh' },
									  ]
							}
							min={ spec.min }
							onChange={ ( next?: string ) =>
								commit(
									clientId,
									spec,
									device,
									next && /^-?[0-9.]+[a-z%]+$/.test( next )
										? next
										: undefined
								)
							}
						/>
						{ value !== undefined && device !== 'base' && (
							<Button
								variant="link"
								size="small"
								onClick={ () =>
									commit( clientId, spec, device, undefined )
								}
							>
								{ __( 'PCの値に戻す', 'wp-neco' ) }
							</Button>
						) }
					</div>
				);
			} ) }
		</PanelBody>
	);
}

const BREAKPOINT: Record< 'tablet' | 'mobile', string > = {
	tablet: '(max-width: 1023px)',
	mobile: '(max-width: 781px)',
};

/**
 * Tablet / mobile values in the editor canvas. The server prints them as rules for the
 * block's class; in the editor the block also carries inline styles, so the preview rules
 * target the block element with priority. The canvas width follows the editor's device
 * preview, so the media queries match what visitors see.
 *
 * @param props
 * @param props.clientId
 * @param props.attributes
 * @param props.specs
 */
function DeviceStyle( {
	clientId,
	attributes,
	specs,
}: {
	clientId: string;
	attributes: Record< string, any >;
	specs: Spec[];
} ) {
	const css = ( [ 'tablet', 'mobile' ] as const )
		.map( ( device ) => {
			const rules: Record< string, string[] > = {};
			for ( const spec of specs ) {
				const value = storedValue( attributes, spec, device );
				if ( ! value ) {
					continue;
				}
				let property = CSS_PROPERTY[ spec.key ];
				if ( spec.key === 'width' && spec.unit === '%' ) {
					property = 'flex-basis';
				}
				const selector =
					`#block-${ clientId }` +
					( spec.target === 'img' ? ' img' : '' );
				( rules[ selector ] ||= [] ).push(
					`${ property }: ${ cssValue( value ) } !important;`
				);
				if ( spec.key === 'gap' ) {
					rules[ selector ].push(
						`gap: ${ cssValue( value ) } !important;`
					);
				}
			}
			const body = Object.entries( rules )
				.map(
					( [ selector, declarations ] ) =>
						`${ selector } { ${ declarations.join( ' ' ) } }`
				)
				.join( ' ' );
			return body ? `@media ${ BREAKPOINT[ device ] } { ${ body } }` : '';
		} )
		.join( '\n' );

	useEffect( () => {
		const { doc } = canvas();
		const id = `neco-size-${ clientId }`;
		let node = doc.getElementById( id );
		if ( ! css ) {
			node?.remove();
			return;
		}
		if ( ! node ) {
			node = doc.createElement( 'style' );
			node.id = id;
			doc.head.appendChild( node );
		}
		node.textContent = css;
	}, [ clientId, css ] );
	useEffect(
		() => () =>
			canvas().doc.getElementById( `neco-size-${ clientId }` )?.remove(),
		[ clientId ]
	);
	return null;
}

const withDragAdjust = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		const on = useEnabled();
		if ( ! props.isSelected ) {
			if ( props.attributes?.necoSize ) {
				return (
					<Fragment>
						<BlockEdit { ...props } />
						<DeviceStyle
							clientId={ props.clientId }
							attributes={ props.attributes }
							specs={ specsOf( props.name ) }
						/>
					</Fragment>
				);
			}
			return <BlockEdit { ...props } />;
		}
		const specs = specsOf( props.name );
		if ( ! specs.length ) {
			return <BlockEdit { ...props } />;
		}
		return (
			<Fragment>
				<BlockEdit { ...props } />
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton
							icon="move"
							label={
								on
									? __(
											'ドラッグでのサイズ調整をやめる',
											'wp-neco'
									  )
									: __( 'ドラッグでサイズを調整', 'wp-neco' )
							}
							isPressed={ on }
							onClick={ () => setEnabled( ! on ) }
							className="neco-drag-toggle"
						/>
					</ToolbarGroup>
				</BlockControls>
				{ props.attributes?.necoSize && (
					<DeviceStyle
						clientId={ props.clientId }
						attributes={ props.attributes }
						specs={ specs }
					/>
				) }
				<InspectorControls>
					<DevicePanel
						clientId={ props.clientId }
						attributes={ props.attributes }
						specs={ specs }
					/>
				</InspectorControls>
				{ on && (
					<DragOverlay
						clientId={ props.clientId }
						specs={ specs }
						attributes={ props.attributes }
					/>
				) }
			</Fragment>
		);
	},
	'withNecoDragAdjust'
);

export function startDragAdjust(): void {
	addFilter( 'editor.BlockEdit', 'neco/drag-adjust', withDragAdjust, 20 );
}
