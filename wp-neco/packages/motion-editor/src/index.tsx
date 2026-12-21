/**
 * WP-NECO Motion — editor panel "動き・エフェクト" and live preview (design §7.2).
 */
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment } from '@wordpress/element';
import { InspectorControls } from '@wordpress/block-editor';
import { registerPlugin } from '@wordpress/plugins';
import { PluginMoreMenuItem } from '@wordpress/editor';
import { useCommand } from '@wordpress/commands';
import { __ } from '@wordpress/i18n';
import { MotionPanel } from './panel';
import { EffectGallery } from './gallery';
import { getUiMode, useUiMode } from '../../editor-core/src/ui-mode';
import { TimelineDock, toggleTimeline } from './timeline-panel';
import { computeOutput, data, type FxAttr } from './fx';
import { PageImagesPanel, usePageImages, withPageImages } from './page-images';
import { useSelect } from '@wordpress/data';
import './editor.css';

const timelineIcon = (
	<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
		<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 1.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15zM11.25 7v5.4l3.7 2.2.8-1.3-3-1.8V7z" />
	</svg>
);

const withMotionPanel = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		if ( ! data.canEdit || ! props.isSelected ) {
			return <BlockEdit { ...props } />;
		}
		return (
			<Fragment>
				<BlockEdit { ...props } />
				<InspectorControls group="styles">
					<MotionPanel
						clientId={ props.clientId }
						blockName={ props.name }
						fx={ props.attributes?.necoFx as FxAttr | undefined }
						onChange={ ( necoFx?: FxAttr ) =>
							props.setAttributes( { necoFx } )
						}
					/>
				</InspectorControls>
			</Fragment>
		);
	},
	'withNecoMotionPanel'
);

const withMotionPreview = createHigherOrderComponent(
	( BlockListBlock: any ) => ( props: any ) => {
		// 「ページ内の画像の効果」 previewed on image / gallery blocks.
		const page = usePageImages();
		const image =
			props.name === 'core/image' || props.name === 'core/gallery';
		const inGallery = useSelect(
			( select: any ) => {
				if ( ! page || props.name !== 'core/image' ) {
					return false;
				}
				const store = select( 'core/block-editor' );
				const parent = store.getBlockRootClientId( props.clientId );
				return (
					!! parent && store.getBlockName( parent ) === 'core/gallery'
				);
			},
			[ page, props.name, props.clientId ]
		);
		const fx = ( ( page && image
			? withPageImages( page, props.name, props.attributes, inGallery )
			: undefined ) || props.attributes?.necoFx ) as FxAttr | undefined;
		if ( ! fx ) {
			return <BlockListBlock { ...props } />;
		}
		const output = computeOutput( fx, props.name );
		if ( ! output.classes.length ) {
			return <BlockListBlock { ...props } />;
		}
		const wrapperProps = {
			...( props.wrapperProps || {} ),
			...output.data,
			style: { ...( props.wrapperProps?.style || {} ), ...output.style },
		};
		const className = [ props.className, ...output.classes ]
			.filter( Boolean )
			.join( ' ' );
		return (
			<BlockListBlock
				{ ...props }
				className={ className }
				wrapperProps={ wrapperProps }
			/>
		);
	},
	'withNecoMotionPreview'
);

addFilter( 'editor.BlockEdit', 'neco/motion-panel', withMotionPanel );

/*
 * Design bar tool "動き" (design S1 / E1): the effect gallery right under the block. In the
 * "ホバー" state the gallery opens on hover effects.
 */
addFilter( 'neco.designBar.tools', 'neco/motion', ( tools: any[] ) =>
	data.canEdit
		? [
				...tools,
				{
					name: 'motion',
					label: __( '動き', 'wp-neco' ),
					icon: 'controls-play',
					order: 50,
					wide: true,
					panel: [ '.neco-motion-panel' ],
					render: ( ctx: any ) => (
						<EffectGallery
							clientId={ ctx.clientId }
							blockName={ ctx.blockName }
							fx={ ctx.attributes?.necoFx as FxAttr | undefined }
							onChange={ ( necoFx?: FxAttr ) =>
								ctx.setAttributes( { necoFx } )
							}
							initialKind={
								ctx.editState === 'hover' ? 'hover' : 'reveal'
							}
							kinds={
								getUiMode() === 'easy'
									? [ 'reveal', 'loop', 'hover', 'text' ]
									: undefined
							}
						/>
					),
				},
		  ]
		: tools
);
addFilter( 'editor.BlockListBlock', 'neco/motion-preview', withMotionPreview );

function TimelinePlugin() {
	const easy = useUiMode() === 'easy';
	useCommand( {
		name: 'neco/timeline',
		label: __( 'WP-NECO：タイムラインを開く・閉じる', 'wp-neco' ),
		icon: timelineIcon,
		disabled: easy,
		callback: ( { close }: { close: () => void } ) => {
			close();
			toggleTimeline();
		},
	} );
	// "かんたん" (design S4 / E7): no timeline.
	if ( easy ) {
		return null;
	}
	return (
		<>
			<PluginMoreMenuItem
				icon={ timelineIcon }
				onClick={ () => toggleTimeline() }
			>
				{ __( 'タイムライン（WP-NECO）', 'wp-neco' ) }
			</PluginMoreMenuItem>
			<TimelineDock />
		</>
	);
}

if ( data.canEdit ) {
	registerPlugin( 'neco-timeline', { render: TimelinePlugin } );
	registerPlugin( 'neco-page-images', { render: PageImagesPanel } );
}
