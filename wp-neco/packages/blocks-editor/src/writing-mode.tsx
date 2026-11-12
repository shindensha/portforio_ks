/**
 * F09 縦書き (design §7.3.5): a writing direction for paragraphs and headings.
 *
 * - Saved as `necoWritingMode: "vertical-rl"`; the saved HTML is not changed (the server
 *   adds the class when rendering), so tags and heading levels stay as they are.
 * - The editor shows the block in vertical layout. When typing vertically is awkward in an
 *   environment (IME, caret, selection), "横書きで入力する" keeps the setting but shows the
 *   block horizontally while editing (remembered per browser).
 */
import { __ } from '@wordpress/i18n';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment, useEffect, useState } from '@wordpress/element';
import { BlockControls, InspectorControls } from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	ToggleControl,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';

export const TARGETS = [ 'core/paragraph', 'core/heading' ];
const VERTICAL = 'vertical-rl';
const PREF_KEY = 'neco-vertical-horizontal-input';
const listeners = new Set< ( value: boolean ) => void >();

function readPref(): boolean {
	try {
		return window.localStorage.getItem( PREF_KEY ) === '1';
	} catch {
		return false;
	}
}

let horizontalInput = readPref();

function setHorizontalInput( value: boolean ): void {
	horizontalInput = value;
	try {
		window.localStorage.setItem( PREF_KEY, value ? '1' : '0' );
	} catch {
		// Private mode: keep it for this session only.
	}
	listeners.forEach( ( listener ) => listener( value ) );
}

function useHorizontalInput(): boolean {
	const [ value, setValue ] = useState( horizontalInput );
	useEffect( () => {
		listeners.add( setValue );
		return () => {
			listeners.delete( setValue );
		};
	}, [] );
	return value;
}

const withControls = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		const horizontal = useHorizontalInput();
		if ( ! TARGETS.includes( props.name ) ) {
			return <BlockEdit { ...props } />;
		}
		const vertical = props.attributes.necoWritingMode === VERTICAL;
		const set = ( value: string ) =>
			props.setAttributes( {
				necoWritingMode: value === VERTICAL ? VERTICAL : undefined,
			} );
		return (
			<Fragment>
				<BlockEdit { ...props } />
				{ props.isSelected && (
					<>
						<BlockControls group="other">
							<ToolbarGroup>
								<ToolbarButton
									icon="editor-textcolor"
									label={
										vertical
											? __( '横書きに戻す', 'wp-neco' )
											: __( '縦書きにする', 'wp-neco' )
									}
									isPressed={ vertical }
									className="neco-writing-mode-toggle"
									onClick={ () =>
										set( vertical ? '' : VERTICAL )
									}
								/>
							</ToolbarGroup>
						</BlockControls>
						<InspectorControls group="typography">
							<div className="neco-writing-mode-panel">
								<SelectControl
									__nextHasNoMarginBottom
									__next40pxDefaultSize
									label={ __( '書字方向', 'wp-neco' ) }
									value={ vertical ? VERTICAL : '' }
									options={ [
										{
											value: '',
											label: __( '横書き', 'wp-neco' ),
										},
										{
											value: VERTICAL,
											label: __( '縦書き', 'wp-neco' ),
										},
									] }
									onChange={ set }
								/>
								{ vertical && (
									<ToggleControl
										__nextHasNoMarginBottom
										label={ __(
											'編集中は横書きで入力する',
											'wp-neco'
										) }
										help={ __(
											'文字入力やカーソル移動がうまくいかないときに使います。縦書きの設定は保たれ、公開ページは縦書きで表示されます。',
											'wp-neco'
										) }
										checked={ horizontal }
										onChange={ setHorizontalInput }
									/>
								) }
							</div>
						</InspectorControls>
					</>
				) }
			</Fragment>
		);
	},
	'withNecoWritingMode'
);

const withCanvasClass = createHigherOrderComponent(
	( BlockListBlock: any ) => ( props: any ) => {
		const horizontal = useHorizontalInput();
		if (
			! TARGETS.includes( props.name ) ||
			props.attributes?.necoWritingMode !== VERTICAL
		) {
			return <BlockListBlock { ...props } />;
		}
		const className = [
			props.className,
			horizontal ? 'neco-vertical-input-horizontal' : 'neco-vertical',
		]
			.filter( Boolean )
			.join( ' ' );
		return <BlockListBlock { ...props } className={ className } />;
	},
	'withNecoWritingModeClass'
);

export function registerWritingMode(): void {
	addFilter(
		'blocks.registerBlockType',
		'neco/writing-mode-attribute',
		( settings: any, name: string ) => {
			if (
				! TARGETS.includes( name ) ||
				settings.attributes?.necoWritingMode
			) {
				return settings;
			}
			return {
				...settings,
				attributes: {
					...settings.attributes,
					necoWritingMode: { type: 'string', enum: [ VERTICAL ] },
				},
			};
		}
	);
	addFilter( 'editor.BlockEdit', 'neco/writing-mode-controls', withControls );
	addFilter(
		'editor.BlockListBlock',
		'neco/writing-mode-class',
		withCanvasClass
	);
}
