/**
 * WP-NECO 埋め込み (neco/smart-embed) — editor. F02, design §7.3.4.
 * The editor preview never loads third-party content either.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	MediaUpload,
	MediaUploadCheck,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	Notice,
	PanelBody,
	Placeholder,
	SelectControl,
	Spinner,
	TextControl,
	ToggleControl,
	ToolbarButton,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import metadata from './block.json';
import './style.css';
import './editor.css';

interface Resolved {
	kind: string;
	url: string;
	videoId?: string;
	provider?: string;
	title?: string;
	description?: string;
	image?: string;
	siteName?: string;
}

const KIND_LABEL: Record< string, string > = {
	youtube: 'YouTube 動画',
	vimeo: 'Vimeo 動画',
	oembed: '外部サービスの埋め込み',
	card: 'リンクカード',
	link: 'リンク（埋め込めない URL）',
};

function Edit( { attributes, setAttributes }: any ) {
	const [ input, setInput ] = useState( attributes.url || '' );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ editing, setEditing ] = useState( ! attributes.url );
	const blockProps = useBlockProps( {
		className: `neco-embed is-${ attributes.kind || 'empty' }`,
		style: {
			'--neco-embed-ratio': attributes.aspectRatio.replace( '/', ' / ' ),
		} as any,
	} );

	const resolve = async () => {
		const url = input.trim();
		if ( ! /^https?:\/\//i.test( url ) ) {
			setError(
				__(
					'http:// または https:// から始まる URL を入力してください。',
					'wp-neco'
				)
			);
			return;
		}
		setBusy( true );
		setError( '' );
		try {
			const result = ( await apiFetch( {
				path: '/neco/v1/embed/resolve',
				method: 'POST',
				data: { url },
			} ) ) as Resolved;
			setAttributes( {
				url: result.url || url,
				kind: result.kind,
				videoId: result.videoId || '',
				provider: result.provider || '',
				title: result.title || '',
				description: result.description || '',
				image: result.image || '',
				siteName: result.siteName || '',
			} );
			setEditing( false );
		} catch ( e: any ) {
			// The lookup failed: keep the URL as a plain link so nothing is lost.
			setAttributes( { url, kind: 'link', title: '' } );
			setEditing( false );
		} finally {
			setBusy( false );
		}
	};

	if ( editing ) {
		return (
			<div { ...blockProps }>
				<Placeholder
					icon="embed-generic"
					label={ __( 'WP-NECO 埋め込み', 'wp-neco' ) }
					instructions={ __(
						'URL を貼り付けてください。動画、SNS、ほかのサイトのリンクカードを自動で選びます。',
						'wp-neco'
					) }
				>
					<form
						className="neco-embed__form"
						onSubmit={ ( event ) => {
							event.preventDefault();
							resolve();
						} }
					>
						<TextControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={ __( 'URL', 'wp-neco' ) }
							hideLabelFromVision
							type="url"
							placeholder="https://"
							value={ input }
							onChange={ setInput }
						/>
						<Button
							variant="primary"
							type="submit"
							disabled={ busy || ! input }
						>
							{ __( '埋め込む', 'wp-neco' ) }
						</Button>
						{ busy && <Spinner /> }
					</form>
					{ error && (
						<Notice status="error" isDismissible={ false }>
							{ error }
						</Notice>
					) }
				</Placeholder>
			</div>
		);
	}

	const isVideo =
		attributes.kind === 'youtube' || attributes.kind === 'vimeo';

	return (
		<>
			<BlockControls>
				<ToolbarButton
					icon="edit"
					label={ __( 'URL を変更', 'wp-neco' ) }
					onClick={ () => setEditing( true ) }
				/>
			</BlockControls>
			<InspectorControls>
				<PanelBody title={ __( '表示', 'wp-neco' ) }>
					<p className="neco-embed__kind">
						{ sprintf(
							/* translators: %s: kind of embed */
							__( '表示方法：%s', 'wp-neco' ),
							KIND_LABEL[ attributes.kind ] ?? attributes.kind
						) }
					</p>
					{ isVideo && (
						<>
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'クリックするまで動画を読み込まない',
									'wp-neco'
								) }
								help={ __(
									'オンのとき、閲覧者がクリックするまで配信元と通信しません（表示も速くなります）。',
									'wp-neco'
								) }
								checked={ attributes.facade }
								onChange={ ( facade: boolean ) =>
									setAttributes( { facade } )
								}
							/>
							<SelectControl
								__nextHasNoMarginBottom
								__next40pxDefaultSize
								label={ __( '縦横比', 'wp-neco' ) }
								value={ attributes.aspectRatio }
								options={ [
									'16/9',
									'4/3',
									'1/1',
									'9/16',
									'21/9',
								].map( ( value ) => ( {
									value,
									label: value.replace( '/', ':' ),
								} ) ) }
								onChange={ ( aspectRatio: string ) =>
									setAttributes( { aspectRatio } )
								}
							/>
							{ attributes.facade && (
								<MediaUploadCheck>
									<MediaUpload
										allowedTypes={ [ 'image' ] }
										value={ attributes.posterId }
										onSelect={ ( media: any ) =>
											setAttributes( {
												posterId: media.id,
											} )
										}
										render={ ( { open }: any ) => (
											<div className="neco-embed__poster-control">
												<Button
													variant="secondary"
													onClick={ open }
												>
													{ attributes.posterId
														? __(
																'サムネイル画像を変更',
																'wp-neco'
														  )
														: __(
																'サムネイル画像を選ぶ（任意）',
																'wp-neco'
														  ) }
												</Button>
												{ attributes.posterId > 0 && (
													<Button
														variant="link"
														isDestructive
														onClick={ () =>
															setAttributes( {
																posterId: 0,
															} )
														}
													>
														{ __(
															'外す',
															'wp-neco'
														) }
													</Button>
												) }
											</div>
										) }
									/>
								</MediaUploadCheck>
							) }
						</>
					) }
					{ attributes.kind === 'card' && attributes.image && (
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'リンク先の画像を表示する',
								'wp-neco'
							) }
							help={ __(
								'画像はリンク先のサイトから読み込まれ、閲覧者の情報が相手のサイトに送られます。',
								'wp-neco'
							) }
							checked={ attributes.showImage }
							onChange={ ( showImage: boolean ) =>
								setAttributes( { showImage } )
							}
						/>
					) }
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( 'キャプション', 'wp-neco' ) }
						value={ attributes.caption }
						onChange={ ( caption: string ) =>
							setAttributes( { caption } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<figure { ...blockProps }>
				{ isVideo && (
					<div className="neco-embed__facade" aria-hidden="true">
						<span className="neco-embed__play" />
						<span className="neco-embed__label">
							<span className="neco-embed__provider">
								{ attributes.provider }
							</span>
							<span className="neco-embed__title">
								{ attributes.title || attributes.url }
							</span>
							<span className="neco-embed__notice">
								{ attributes.facade
									? __(
											'公開ページでは、クリックすると動画を読み込みます',
											'wp-neco'
									  )
									: __(
											'公開ページでは動画プレーヤーを表示します（編集画面では読み込みません）',
											'wp-neco'
									  ) }
							</span>
						</span>
					</div>
				) }
				{ attributes.kind === 'card' && (
					<div className="neco-embed__card">
						{ attributes.showImage && attributes.image && (
							<span className="neco-embed__image neco-embed__image--placeholder" />
						) }
						<span className="neco-embed__body">
							<span className="neco-embed__title">
								{ attributes.title }
							</span>
							{ attributes.description && (
								<span className="neco-embed__description">
									{ attributes.description }
								</span>
							) }
							<span className="neco-embed__site">
								{ attributes.siteName }
							</span>
						</span>
					</div>
				) }
				{ attributes.kind === 'oembed' && (
					<div className="neco-embed__card">
						<span className="neco-embed__body">
							<span className="neco-embed__site">
								{ attributes.provider }
							</span>
							<span className="neco-embed__title">
								{ attributes.title || attributes.url }
							</span>
							<span className="neco-embed__description">
								{ __(
									'公開ページで埋め込み表示されます。',
									'wp-neco'
								) }
							</span>
						</span>
					</div>
				) }
				{ attributes.kind === 'link' && (
					<div className="neco-embed__link-note">
						<a
							className="neco-embed__link"
							href={ attributes.url }
							onClick={ ( event ) => event.preventDefault() }
						>
							{ attributes.url }
						</a>
						<span>
							{ __(
								'この URL は埋め込めないため、リンクとして表示します。',
								'wp-neco'
							) }
						</span>
					</div>
				) }
				{ attributes.caption && (
					<figcaption className="neco-embed__caption">
						{ attributes.caption }
					</figcaption>
				) }
			</figure>
		</>
	);
}

registerBlockType( metadata as any, {
	edit: Edit,
	save: () => null,
} );
