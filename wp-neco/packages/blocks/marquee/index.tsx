/**
 * WP-NECO マーキー (neco/marquee) — text or images that keep scrolling sideways.
 * The saved markup holds the content once; view.ts duplicates it (aria-hidden) for a
 * seamless loop and adds the pause button.
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import {
	PanelBody,
	RangeControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { presetToCss } from '../container/shared';
import metadata from './block.json';
import './style.css';

function props( attributes: any ) {
	return {
		className: [
			`is-direction-${ attributes.direction }`,
			attributes.pauseOnHover ? 'has-pause-on-hover' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style: {
			'--neco-marquee-duration': `${ Math.max(
				4,
				Number( attributes.speed ) || 30
			) }s`,
			'--neco-marquee-gap': presetToCss( attributes.gap ),
		} as Record< string, string >,
		'data-neco-marquee-pause': attributes.showPause ? '1' : undefined,
	};
}

function Edit( { attributes, setAttributes }: any ) {
	const blockProps = useBlockProps( props( attributes ) );
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'neco-marquee__track' },
		{
			orientation: 'horizontal',
			template: [
				[
					'core/paragraph',
					{ content: __( '流れる文字をここに入力', 'wp-neco' ) },
				],
			],
		}
	);
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'マーキー', 'wp-neco' ) }>
					<RangeControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '1周にかかる秒数', 'wp-neco' ) }
						help={ __( '大きいほどゆっくり流れます。', 'wp-neco' ) }
						min={ 4 }
						max={ 120 }
						value={ attributes.speed }
						onChange={ ( speed?: number ) =>
							setAttributes( { speed: speed ?? 30 } )
						}
					/>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '流れる向き', 'wp-neco' ) }
						value={ attributes.direction }
						options={ [
							{ value: 'left', label: __( '左へ', 'wp-neco' ) },
							{ value: 'right', label: __( '右へ', 'wp-neco' ) },
						] }
						onChange={ ( direction: string ) =>
							setAttributes( { direction } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'ポインターを重ねると一時停止',
							'wp-neco'
						) }
						checked={ attributes.pauseOnHover }
						onChange={ ( pauseOnHover: boolean ) =>
							setAttributes( { pauseOnHover } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '停止ボタンを表示', 'wp-neco' ) }
						help={ __(
							'5秒を超えて動き続ける内容には、止める手段が必要です（WCAG 2.2.2）。',
							'wp-neco'
						) }
						checked={ attributes.showPause }
						onChange={ ( showPause: boolean ) =>
							setAttributes( { showPause } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<div { ...innerBlocksProps } />
			</div>
		</>
	);
}

function Save( { attributes }: any ) {
	const blockProps = useBlockProps.save( props( attributes ) );
	const innerBlocksProps = useInnerBlocksProps.save( {
		className: 'neco-marquee__track',
	} );
	return (
		<div { ...blockProps }>
			<div { ...innerBlocksProps } />
		</div>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: Save } );
