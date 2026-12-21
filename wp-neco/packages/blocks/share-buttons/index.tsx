/**
 * WP-NECO シェアボタン (neco/share-buttons) — editor. The preview shows the buttons; the links are
 * made on the public page from the page's address and title (render.php).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	PanelBody,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import metadata from './block.json';
import {
	SERVICES,
	cleanServices,
	moveService,
	toggleService,
	type Service,
} from './model';
import './style.css';

const LABELS: Record< Service, string > = {
	x: 'X',
	facebook: 'Facebook',
	hatena: __( 'はてブ', 'wp-neco' ),
	line: 'LINE',
	copy: __( 'コピー', 'wp-neco' ),
};

const NAMES: Record< Service, string > = {
	...LABELS,
	hatena: __( 'はてなブックマーク', 'wp-neco' ),
	copy: __( 'URL をコピー', 'wp-neco' ),
};

function Icon( { service }: { service: Service } ) {
	const common = {
		className: 'neco-share__icon',
		viewBox: '0 0 24 24',
		width: 20,
		height: 20,
		'aria-hidden': true,
		focusable: false,
	} as const;
	switch ( service ) {
		case 'x':
			return (
				<svg { ...common }>
					<path
						fill="currentColor"
						d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.4l-5.8-7.59-6.64 7.59H.47l8.6-9.83L0 1.15h7.6l5.24 6.93Zm-1.29 19.5h2.04L6.49 3.24H4.3Z"
					/>
				</svg>
			);
		case 'facebook':
			return (
				<svg { ...common }>
					<path
						fill="currentColor"
						d="M24 12.04C24 5.4 18.63.04 12 .04S0 5.4 0 12.04c0 6 4.39 10.97 10.13 11.87v-8.4H7.08v-3.47h3.05V9.4c0-3.01 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.95h-1.52c-1.49 0-1.96.93-1.96 1.88v2.25h3.33l-.53 3.47h-2.8v8.4C19.61 23.01 24 18.04 24 12.04Z"
					/>
				</svg>
			);
		case 'hatena':
			return (
				<svg { ...common }>
					<text
						x="12"
						y="17.5"
						textAnchor="middle"
						fontFamily="Verdana,Arial,sans-serif"
						fontSize="15"
						fontWeight="700"
						fill="currentColor"
					>
						B!
					</text>
				</svg>
			);
		case 'line':
			return (
				<svg { ...common }>
					<path
						fill="currentColor"
						d="M12 2C6.2 2 1.5 5.8 1.5 10.5c0 4.2 3.7 7.7 8.8 8.4.3.1.8.2.9.5.1.3.1.7 0 1l-.2.9c0 .3-.2 1 .9.5 1.1-.5 6.1-3.6 8.3-6.1 1.5-1.7 2.3-3.4 2.3-5.2C22.5 5.8 17.8 2 12 2Z"
					/>
					<text
						x="12"
						y="13.2"
						textAnchor="middle"
						fontFamily="Arial,sans-serif"
						fontSize="5.6"
						fontWeight="700"
						fill="var(--neco-share-line-text,#fff)"
					>
						LINE
					</text>
				</svg>
			);
		default:
			return (
				<svg { ...common }>
					<path
						fill="none"
						stroke="currentColor"
						strokeWidth="2"
						strokeLinecap="round"
						strokeLinejoin="round"
						d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"
					/>
				</svg>
			);
	}
}

function Edit( { attributes, setAttributes }: any ) {
	const services = cleanServices( attributes.services );
	const blockProps = useBlockProps( {
		'data-share-style': attributes.shareStyle || 'color',
	} as any );
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'シェアボタン', 'wp-neco' ) }>
					<SelectControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '見た目', 'wp-neco' ) }
						value={ attributes.shareStyle || 'color' }
						options={ [
							{
								value: 'color',
								label: __( '色付き', 'wp-neco' ),
							},
							{
								value: 'outline',
								label: __( '枠線', 'wp-neco' ),
							},
							{
								value: 'icon',
								label: __( 'アイコンだけ（丸）', 'wp-neco' ),
							},
						] }
						onChange={ ( value: string ) =>
							setAttributes( { shareStyle: value } )
						}
					/>
					{ SERVICES.map( ( service ) => {
						const on = services.includes( service );
						return (
							<div
								key={ service }
								className="neco-share-editor__row"
								style={ {
									display: 'flex',
									alignItems: 'center',
									gap: 4,
								} }
							>
								<ToggleControl
									__nextHasNoMarginBottom
									label={ NAMES[ service ] }
									checked={ on }
									onChange={ ( value: boolean ) =>
										setAttributes( {
											services: toggleService(
												services,
												service,
												value
											),
										} )
									}
								/>
								{ on && (
									<>
										<Button
											size="small"
											icon="arrow-up-alt2"
											label={ __( '前へ', 'wp-neco' ) }
											disabled={
												services.indexOf( service ) ===
												0
											}
											onClick={ () =>
												setAttributes( {
													services: moveService(
														services,
														service,
														-1
													),
												} )
											}
										/>
										<Button
											size="small"
											icon="arrow-down-alt2"
											label={ __( '後へ', 'wp-neco' ) }
											disabled={
												services.indexOf( service ) ===
												services.length - 1
											}
											onClick={ () =>
												setAttributes( {
													services: moveService(
														services,
														service,
														1
													),
												} )
											}
										/>
									</>
								) }
							</div>
						);
					} ) }
					<p className="description">
						{ __(
							'リンク先は、公開ページでそのページのアドレスとタイトルから作られます。',
							'wp-neco'
						) }
					</p>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<RichText
					tagName="p"
					className="neco-share__title"
					value={ attributes.title }
					allowedFormats={ [] }
					placeholder={ __( '見出し（なしでも可）', 'wp-neco' ) }
					onChange={ ( value: string ) =>
						setAttributes( { title: value } )
					}
				/>
				{ services.length ? (
					<ul className="neco-share__list">
						{ services.map( ( service ) => (
							<li key={ service } className="neco-share__item">
								<span
									className={ `neco-share__button is-${ service }` }
								>
									<Icon service={ service } />
									<span className="neco-share__label">
										{ LABELS[ service ] }
									</span>
								</span>
							</li>
						) ) }
					</ul>
				) : (
					<p>
						{ __(
							'表示するサービスを右の設定で選んでください。',
							'wp-neco'
						) }
					</p>
				) }
			</div>
		</>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: () => null,
} );
