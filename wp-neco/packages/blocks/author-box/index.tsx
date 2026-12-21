/**
 * WP-NECO 著者ボックス (neco/author-box) — editor. The box is drawn by the server for the post
 * being edited (render.php → Author::box()).
 */
import { __ } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { PanelBody, TextControl, ToggleControl } from '@wordpress/components';
import ServerSideRender from '@wordpress/server-side-render';
import metadata from './block.json';
import './style.css';

function Edit( { attributes, setAttributes, context }: any ) {
	const blockProps = useBlockProps();
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '著者ボックス', 'wp-neco' ) }>
					<TextControl
						__nextHasNoMarginBottom
						__next40pxDefaultSize
						label={ __( '見出し', 'wp-neco' ) }
						help={ __(
							'空にすると見出しなしになります。',
							'wp-neco'
						) }
						value={ attributes.title }
						onChange={ ( title: string ) =>
							setAttributes( { title } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'プロフィール（紹介文）', 'wp-neco' ) }
						checked={ !! attributes.showBio }
						onChange={ ( showBio: boolean ) =>
							setAttributes( { showBio } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( 'サイト・SNS のリンク', 'wp-neco' ) }
						checked={ !! attributes.showSns }
						onChange={ ( showSns: boolean ) =>
							setAttributes( { showSns } )
						}
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __( '「○○ の記事一覧」のリンク', 'wp-neco' ) }
						checked={ !! attributes.showPosts }
						onChange={ ( showPosts: boolean ) =>
							setAttributes( { showPosts } )
						}
					/>
					<p className="components-base-control__help">
						{ __(
							'肩書きと SNS は「ユーザー → プロフィール」の「著者ボックス（WP-NECO）」、写真は Gravatar で設定します。',
							'wp-neco'
						) }
					</p>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				<ServerSideRender
					block="neco/author-box"
					attributes={ attributes }
					urlQueryArgs={
						context?.postId ? { post_id: context.postId } : {}
					}
					EmptyResponsePlaceholder={ () => (
						<p className="neco-author__empty">
							{ __(
								'記事を保存すると、著者のボックスが表示されます。',
								'wp-neco'
							) }
						</p>
					) }
				/>
			</div>
		</>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: () => null } );
