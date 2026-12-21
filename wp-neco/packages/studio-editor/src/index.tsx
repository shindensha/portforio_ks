/**
 * WP-NECO Studio — editor features (design §7.1, M1).
 */
import { __ } from '@wordpress/i18n';
import { registerPlugin } from '@wordpress/plugins';
import {
	PluginPrePublishPanel,
	PluginSidebar,
	PluginSidebarMoreMenuItem,
} from '@wordpress/editor';
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { Fragment, useMemo } from '@wordpress/element';
import { InspectorControls } from '@wordpress/block-editor';
import { dispatch } from '@wordpress/data';
import { useCommandLoader } from '@wordpress/commands';
import { search as searchIcon } from '@wordpress/icons';
import domReady from '@wordpress/dom-ready';
import { SearchPanel, setPendingQuery } from './search-panel';
import { BlockPanel } from './block-panel';
import { PresetPanel } from './presets';
import { SitePresets } from './site-presets';
import { index, SIDEBAR } from './data';
import { search } from './search';
import { startQuickInserter } from './quick-inserter';
import { startDragAdjust } from './drag';
import { startDimensionPanel } from './dimension-panel';
import { selectFromUrl } from './select-from-url';
import { DualPreview, ModeSwitch } from './dual-preview';
import { QualityPanel } from './quality-panel';
import { LessonsPanel } from './lessons';
import { GuideLayer } from './guide';
import { DesignBarHost, startDesignBar } from './design-bar';
import { ChangesPanel, startChangeViews } from './changes-panel';
import { EditorCommands } from './commands';
import './editor.css';

function openSidebar( query: string ): void {
	setPendingQuery( query );
	const area = dispatch( 'core/interface' ) as any;
	area?.enableComplementaryArea?.( 'core', SIDEBAR );
}

function useSettingsCommands( { search: term }: { search: string } ) {
	const commands = useMemo( () => {
		return search( index, term, 8 ).map( ( { def } ) => ( {
			name: `neco/setting/${ def.id }`,
			label: `WP-NECO：${ def.label }`,
			// The palette filters by its own fuzzy match; synonyms and CSS names let a result
			// found by the WP-NECO search (e.g. 「余白」 → ヘッダーの高さ) stay visible.
			searchLabel: `${ def.label } ${ term }`,
			keywords: [
				...def.search.synonyms,
				...def.search.cssNames,
				def.labelEn,
				term,
			].filter( Boolean ),
			icon: searchIcon,
			callback: ( { close }: { close: () => void } ) => {
				close();
				openSidebar( term );
			},
		} ) );
	}, [ term ] );
	return { commands, isLoading: false };
}

function StudioPlugin() {
	useCommandLoader( { name: 'neco/settings', hook: useSettingsCommands } );
	return (
		<>
			<DualPreview />
			<DesignBarHost />
			<ChangesPanel />
			<EditorCommands />
			<GuideLayer />
			<PluginPrePublishPanel
				title={ __( '公開前チェック（WP-NECO）', 'wp-neco' ) }
				initialOpen={ false }
			>
				<QualityPanel compact />
			</PluginPrePublishPanel>
			<PluginSidebarMoreMenuItem target="neco-quality" icon="yes-alt">
				{ __( '公開前チェック（WP-NECO）', 'wp-neco' ) }
			</PluginSidebarMoreMenuItem>
			<PluginSidebar
				name="neco-quality"
				title={ __( '公開前チェック（WP-NECO）', 'wp-neco' ) }
				icon="yes-alt"
			>
				<div className="neco-quality-sidebar">
					<QualityPanel />
				</div>
			</PluginSidebar>
			<PluginSidebarMoreMenuItem
				target="neco-lessons"
				icon="welcome-learn-more"
			>
				{ __( 'デザインの教材（WP-NECO）', 'wp-neco' ) }
			</PluginSidebarMoreMenuItem>
			<PluginSidebar
				name="neco-lessons"
				title={ __( 'デザインの教材（WP-NECO）', 'wp-neco' ) }
				icon="welcome-learn-more"
			>
				<LessonsPanel />
			</PluginSidebar>
			<PluginSidebarMoreMenuItem
				target="neco-settings-search"
				icon={ searchIcon }
			>
				{ __( '設定を探す（WP-NECO）', 'wp-neco' ) }
			</PluginSidebarMoreMenuItem>
			<PluginSidebar
				name="neco-settings-search"
				title={ __( '設定を探す（WP-NECO）', 'wp-neco' ) }
				icon={ searchIcon }
			>
				<div className="neco-dual-setting">
					<p className="neco-dual-setting__label">
						{ __( 'デュアルプレビュー', 'wp-neco' ) }
					</p>
					<ModeSwitch />
				</div>
				<SitePresets />
				<SearchPanel />
			</PluginSidebar>
		</>
	);
}

registerPlugin( 'neco-studio', { render: StudioPlugin } );

const withBlockPanel = createHigherOrderComponent(
	( BlockEdit: any ) => ( props: any ) => {
		if ( ! props.isSelected ) {
			return <BlockEdit { ...props } />;
		}
		return (
			<Fragment>
				<BlockEdit { ...props } />
				<InspectorControls>
					<PresetPanel
						clientId={ props.clientId }
						name={ props.name }
					/>
				</InspectorControls>
				<InspectorControls group="advanced">
					<BlockPanel
						clientId={ props.clientId }
						name={ props.name }
					/>
				</InspectorControls>
			</Fragment>
		);
	},
	'withNecoStudioBlockPanel'
);

addFilter( 'editor.BlockEdit', 'neco/studio-block-panel', withBlockPanel );

startDragAdjust();
startDimensionPanel();
startDesignBar();
startChangeViews();

domReady( startQuickInserter );
domReady( selectFromUrl );
