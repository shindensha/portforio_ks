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
import { useSelect } from '@wordpress/data';
import { Fragment, useEffect, useState } from '@wordpress/element';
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
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- UnitControl is the available WordPress control for typed CSS lengths; isolated here.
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
import { describe, deviceCss, specsFor, storedValue, type Spec } from './model';
import { supportsFor } from './supports';
import { SpaceSlider } from './space-slider';
import { FocalHandle, FOCAL_BLOCKS } from './focal';
import { canOffset, OffsetHandle } from './offset';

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

function specsOf(
	name: string,
	attributes: Record< string, any > = {}
): Spec[] {
	return specsFor( name, supportsFor( name, attributes ) );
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
							'キャンバスのハンドルをドラッグするか、ここで数値を入力します。デザインバーの「スマホ」か、エディター上部のプレビュー切り替えを使うと、その画面だけの値になります。',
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
				if ( spec.key === 'marginTop' ) {
					return (
						<div
							key={ spec.key }
							className="neco-size-panel__row"
							data-neco-size={ spec.key }
						>
							<SpaceSlider
								clientId={ clientId }
								spec={ spec }
								device={ device }
								value={ value }
								tokens={ tokens }
							/>
						</div>
					);
				}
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
 * @param props.name
 */
function DeviceStyle( {
	clientId,
	attributes,
	specs,
	name,
}: {
	clientId: string;
	attributes: Record< string, any >;
	specs: Spec[];
	name?: string;
} ) {
	const css = deviceCss( clientId, attributes, specs, name );

	// React mounts this style in the owning canvas, including a BlockPreview iframe.
	// A preview unmount must not remove styles belonging to the main canvas.
	return css ? <style data-neco-size={ clientId }>{ css }</style> : null;
}

/**
 * The height handle of a parent shown for its child (a hero's slide fills the hero, so the
 * bottom handle stretches the hero).
 *
 * @param props
 * @param props.clientId   Selected child.
 * @param props.parentName Parent block that owns the height.
 */
function ParentHeight( {
	clientId,
	parentName,
}: {
	clientId: string;
	parentName: string;
} ) {
	const parent = useSelect(
		( s: any ) => {
			const editor = s( 'core/block-editor' );
			const id = editor.getBlockParentsByBlockName(
				clientId,
				parentName,
				true
			)?.[ 0 ];
			return id
				? {
						id: id as string,
						attributes: editor.getBlockAttributes( id ) || {},
				  }
				: null;
		},
		[ clientId, parentName ]
	);
	if ( ! parent ) {
		return null;
	}
	const specs = specsOf( parentName, parent.attributes ).filter(
		( spec ) => spec.key === 'minHeight'
	);
	return specs.length ? (
		<DragOverlay
			clientId={ parent.id }
			specs={ specs }
			attributes={ parent.attributes }
		/>
	) : null;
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
							specs={ specsOf( props.name, props.attributes ) }
							name={ props.name }
						/>
					</Fragment>
				);
			}
			return <BlockEdit { ...props } />;
		}
		const specs = specsOf( props.name, props.attributes );
		if (
			! specs.length &&
			! FOCAL_BLOCKS.includes( props.name ) &&
			! canOffset( props.clientId ) &&
			props.name !== 'neco/hero-slide'
		) {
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
						name={ props.name }
					/>
				) }
				<InspectorControls>
					<DevicePanel
						clientId={ props.clientId }
						attributes={ props.attributes }
						specs={ specs }
					/>
				</InspectorControls>
				{ on && canOffset( props.clientId ) && (
					<OffsetHandle
						clientId={ props.clientId }
						attributes={ props.attributes }
					/>
				) }
				{ on && FOCAL_BLOCKS.includes( props.name ) && (
					<FocalHandle
						clientId={ props.clientId }
						name={ props.name }
						attributes={ props.attributes }
					/>
				) }
				{ on && (
					<DragOverlay
						clientId={ props.clientId }
						specs={ specs }
						attributes={ props.attributes }
					/>
				) }
				{ on && props.name === 'neco/hero-slide' && (
					<ParentHeight
						clientId={ props.clientId }
						parentName="neco/hero"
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
