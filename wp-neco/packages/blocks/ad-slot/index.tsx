/**
 * WP-NECO 広告枠 (neco/ad-slot) — choose a registered ad. The editor only shows a placeholder:
 * ad code is never run and nothing is requested from ad networks while editing.
 */
import { __, sprintf } from '@wordpress/i18n';
import { registerBlockType } from '@wordpress/blocks';
import {
	BlockControls,
	InspectorControls,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	ExternalLink,
	PanelBody,
	Placeholder,
	SelectControl,
	ToolbarButton,
} from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import apiFetch from '@wordpress/api-fetch';
import metadata from './block.json';
import './style.css';

interface Ad {
	id: number;
	name: string;
	type: string;
	enabled: boolean;
	devices: string;
	minHeight: number;
}

let cache: Promise< Ad[] > | null = null;

function Edit( { attributes: a, setAttributes }: any ) {
	const [ ads, setAds ] = useState< Ad[] | null >( null );
	const [ error, setError ] = useState( false );
	useEffect( () => {
		cache =
			cache ||
			( apiFetch( { path: '/neco/v1/ads' } ) as Promise< Ad[] > );
		cache.then( setAds ).catch( () => {
			cache = null;
			setError( true );
		} );
	}, [] );
	const ad = ads?.find( ( x ) => x.id === a.adId );
	const devices: Record< string, string > = {
		all: __( 'すべての端末', 'wp-neco' ),
		desktop: __( 'PC・タブレットだけ', 'wp-neco' ),
		mobile: __( 'スマホだけ', 'wp-neco' ),
	};
	const picker = (
		<SelectControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			label={ __( '表示する広告', 'wp-neco' ) }
			value={ String( a.adId || '' ) }
			options={ [
				{ value: '', label: __( '（選択）', 'wp-neco' ) },
				...( ads || [] ).map( ( x ) => ( {
					value: String( x.id ),
					label: `${ x.name }${
						x.enabled ? '' : __( '（無効）', 'wp-neco' )
					}`,
				} ) ),
			] }
			onChange={ ( v: string ) =>
				setAttributes( { adId: Number( v ) || 0 } )
			}
		/>
	);
	const emptyInstructions =
		ads && ! ads.length
			? __(
					'広告がまだ登録されていません。管理者が「WP-NECO → 広告」で登録します。',
					'wp-neco'
			  )
			: __( '表示する広告を選んでください。', 'wp-neco' );

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( '広告', 'wp-neco' ) }>
					{ picker }
					<ExternalLink href="admin.php?page=wp-neco-ads">
						{ __( '広告を登録・管理する（管理者）', 'wp-neco' ) }
					</ExternalLink>
				</PanelBody>
			</InspectorControls>
			{ ad && (
				<BlockControls>
					<ToolbarButton
						icon="update"
						label={ __( '広告を選び直す', 'wp-neco' ) }
						onClick={ () => setAttributes( { adId: 0 } ) }
					/>
				</BlockControls>
			) }
			<div { ...useBlockProps() }>
				{ ad ? (
					<div
						className="neco-ad-slot__placeholder"
						style={ {
							minHeight: Math.max( 90, ad.minHeight || 0 ),
						} }
					>
						<strong>{ __( '広告', 'wp-neco' ) }</strong>
						<span>
							{ sprintf(
								/* translators: 1: ad name, 2: devices */
								__( '「%1$s」（%2$s）', 'wp-neco' ),
								ad.name,
								devices[ ad.devices ] || ad.devices
							) }
						</span>
						{ ! ad.enabled && (
							<span className="neco-ad-slot__off">
								{ __(
									'この広告は無効のため、公開ページには表示されません。',
									'wp-neco'
								) }
							</span>
						) }
					</div>
				) : (
					<Placeholder
						icon="megaphone"
						label={ __( 'WP-NECO 広告枠', 'wp-neco' ) }
						instructions={
							error
								? __(
										'広告の一覧を読み込めませんでした（権限がない可能性があります）。',
										'wp-neco'
								  )
								: emptyInstructions
						}
					>
						{ ads && ads.length > 0 && picker }
					</Placeholder>
				) }
			</div>
		</>
	);
}

registerBlockType( metadata as any, { edit: Edit, save: () => null } );
