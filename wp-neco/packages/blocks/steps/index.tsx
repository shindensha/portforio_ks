/**
 * WP-NECO ステップ (neco/steps + neco/step) — shows one step at a time with previous / next and
 * a list of steps. Without JavaScript every step is shown in order.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InnerBlocks,
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import metadata from './block.json';
import './style.css';

function StepsEdit( { attributes: a, setAttributes, clientId }: any ) {
	const count = useSelect(
		( s: any ) => s( 'core/block-editor' ).getBlockCount( clientId ),
		[ clientId ]
	);
	const blockProps = useBlockProps( {
		className: `is-editing${ a.showNumbers ? ' has-numbers' : '' }`,
	} );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-steps__list' },
		{
			allowedBlocks: [ 'neco/step' ],
			template: [
				[ 'neco/step', { title: __( '準備する', 'wp-neco' ) } ],
				[ 'neco/step', { title: __( '入力する', 'wp-neco' ) } ],
				[ 'neco/step', { title: __( '確認する', 'wp-neco' ) } ],
			],
			renderAppender: InnerBlocks.ButtonBlockAppender,
		}
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'ステップ', 'wp-neco' ) }>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '番号を表示', 'wp-neco' ) }
						checked={ a.showNumbers }
						onChange={ ( showNumbers: boolean ) =>
							setAttributes( { showNumbers } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'進み具合（手順の一覧）を表示',
							'wp-neco'
						) }
						checked={ a.showProgress }
						onChange={ ( showProgress: boolean ) =>
							setAttributes( { showProgress } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '「次へ」の文言', 'wp-neco' ) }
						placeholder={ __( '次へ', 'wp-neco' ) }
						value={ a.nextLabel }
						onChange={ ( nextLabel: string ) =>
							setAttributes( { nextLabel } )
						}
					/>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '「前へ」の文言', 'wp-neco' ) }
						placeholder={ __( '前へ', 'wp-neco' ) }
						value={ a.prevLabel }
						onChange={ ( prevLabel: string ) =>
							setAttributes( { prevLabel } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<p className="neco-steps__editor-label">
					{ sprintf(
						/* translators: %d: number of steps */
						__(
							'ステップ（%d 段階）— 公開ページでは1つずつ表示されます',
							'wp-neco'
						),
						count
					) }
				</p>
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

function StepsSave( { attributes: a }: any ) {
	const blockProps = useBlockProps.save( {
		className: [
			a.showNumbers ? 'has-numbers' : '',
			a.showProgress ? 'has-progress' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		'data-wp-interactive': 'neco/steps',
		'data-wp-context': JSON.stringify( {
			current: 0,
			total: 0,
			titles: [],
			ready: false,
		} ),
		'data-wp-init': 'callbacks.init',
		'data-wp-class--is-neco-ready': 'context.ready',
	} );
	return (
		<div { ...blockProps }>
			{ a.showProgress && (
				<ol
					className="neco-steps__progress"
					hidden
					data-wp-bind--hidden="!context.ready"
				>
					<template data-wp-each--item="context.titles">
						<li
							data-wp-class--is-current="state.isCurrentItem"
							data-wp-class--is-done="state.isDoneItem"
						>
							<button
								type="button"
								data-wp-on--click="actions.goToItem"
								data-wp-bind--aria-current="state.ariaCurrentItem"
								data-wp-text="context.item.title"
							></button>
						</li>
					</template>
				</ol>
			) }
			<div
				{ ...useInnerBlocksProps.save( {
					className: 'neco-steps__list',
				} ) }
			/>
			<div
				className="neco-steps__nav"
				hidden
				data-wp-bind--hidden="!context.ready"
			>
				<button
					type="button"
					className="neco-steps__prev"
					data-wp-on--click="actions.prev"
					data-wp-bind--disabled="state.atStart"
				>
					{ a.prevLabel || __( '前へ', 'wp-neco' ) }
				</button>
				<span
					className="neco-steps__status"
					aria-live="polite"
					data-wp-text="state.status"
				></span>
				<button
					type="button"
					className="neco-steps__next"
					data-wp-on--click="actions.next"
					data-wp-bind--disabled="state.atEnd"
				>
					{ a.nextLabel || __( '次へ', 'wp-neco' ) }
				</button>
			</div>
		</div>
	);
}

registerBlockType( metadata as any, { edit: StepsEdit, save: StepsSave } );
