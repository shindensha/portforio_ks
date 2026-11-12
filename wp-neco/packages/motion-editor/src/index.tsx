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
import { TimelineDock, toggleTimeline } from './timeline-panel';
import { computeOutput, data, type FxAttr } from './fx';
import './editor.css';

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
		const fx = props.attributes?.necoFx as FxAttr | undefined;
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
addFilter( 'editor.BlockListBlock', 'neco/motion-preview', withMotionPreview );

function TimelinePlugin() {
	useCommand( {
		name: 'neco/timeline',
		label: __( 'WP-NECO：タイムラインを開く・閉じる', 'wp-neco' ),
		icon: 'clock' as any,
		callback: ( { close }: { close: () => void } ) => {
			close();
			toggleTimeline();
		},
	} );
	return (
		<>
			<PluginMoreMenuItem icon="clock" onClick={ () => toggleTimeline() }>
				{ __( 'タイムライン（WP-NECO）', 'wp-neco' ) }
			</PluginMoreMenuItem>
			<TimelineDock />
		</>
	);
}

if ( data.canEdit ) {
	registerPlugin( 'neco-timeline', { render: TimelinePlugin } );
}
