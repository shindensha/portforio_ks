/**
 * Site design presets (design §7.1.6): the theme's style variations applied in part — colours
 * only, typography only, spacing / radius / shadow only, or everything — to the site's Global
 * Styles. The change is a normal edit of the Global Styles entity: it is saved with the editor's
 * save button and can be undone with Global Styles revisions.
 */
import { __, sprintf } from '@wordpress/i18n';
import { useEffect, useState } from '@wordpress/element';
import { dispatch, select, useSelect } from '@wordpress/data';
import apiFetch from '@wordpress/api-fetch';
import { Button, Notice, SelectControl } from '@wordpress/components';
import { data } from './data';

interface Variation {
	title: string;
	settings?: Record< string, any >;
	styles?: Record< string, any >;
}

type Part = 'colors' | 'typography' | 'spacing' | 'all';

const PICK: Record<
	Exclude< Part, 'all' >,
	{ settings: string[]; styles: string[] }
> = {
	colors: { settings: [ 'color' ], styles: [ 'color', 'elements' ] },
	typography: { settings: [ 'typography' ], styles: [ 'typography' ] },
	spacing: {
		settings: [ 'spacing', 'shadow', 'custom' ],
		styles: [ 'spacing' ],
	},
};

function pick(
	source: Record< string, any > | undefined,
	keys: string[]
): Record< string, any > {
	const out: Record< string, any > = {};
	for ( const key of keys ) {
		if ( source?.[ key ] !== undefined ) {
			out[ key ] = source[ key ];
		}
	}
	return out;
}

/** What a partial apply writes, merged onto the current user Global Styles. */
export function partial(
	variation: Variation,
	part: Part,
	current: { settings?: any; styles?: any }
) {
	if ( part === 'all' ) {
		return {
			settings: {
				...( current.settings || {} ),
				...( variation.settings || {} ),
			},
			styles: {
				...( current.styles || {} ),
				...( variation.styles || {} ),
			},
		};
	}
	return {
		settings: {
			...( current.settings || {} ),
			...pick( variation.settings, PICK[ part ].settings ),
		},
		styles: {
			...( current.styles || {} ),
			...pick( variation.styles, PICK[ part ].styles ),
		},
	};
}

export function SitePresets() {
	const [ variations, setVariations ] = useState< Variation[] | null >(
		null
	);
	const [ index, setIndex ] = useState( '0' );
	const [ done, setDone ] = useState( '' );
	const id = useSelect(
		( s: any ) => s( 'core' ).__experimentalGetCurrentGlobalStylesId?.(),
		[]
	);

	useEffect( () => {
		if ( ! data.canEditDesign || ! data.theme ) {
			return;
		}
		apiFetch( {
			path: `/wp/v2/global-styles/themes/${ encodeURIComponent(
				data.theme
			) }/variations`,
		} )
			.then( ( list: any ) =>
				setVariations( Array.isArray( list ) ? list : [] )
			)
			.catch( () => setVariations( [] ) );
	}, [] );

	if ( ! data.canEditDesign || ! variations?.length || ! id ) {
		return null;
	}
	const apply = ( part: Part ) => {
		const variation = variations[ Number( index ) ];
		const record =
			( select( 'core' ) as any ).getEditedEntityRecord(
				'root',
				'globalStyles',
				id
			) || {};
		( dispatch( 'core' ) as any ).editEntityRecord(
			'root',
			'globalStyles',
			id,
			partial( variation, part, record )
		);
		setDone(
			sprintf(
				/* translators: %s: style name */
				__(
					'「%s」を適用しました。保存すると確定します（スタイルのリビジョンで戻せます）。',
					'wp-neco'
				),
				variation.title
			)
		);
	};
	return (
		<div className="neco-site-presets">
			<p className="neco-dual-setting__label">
				{ __( 'サイトのデザインプリセット', 'wp-neco' ) }
			</p>
			<SelectControl
				__nextHasNoMarginBottom
				__next40pxDefaultSize
				label={ __( 'スタイル', 'wp-neco' ) }
				value={ index }
				options={ variations.map( ( v, i ) => ( {
					value: String( i ),
					label: v.title,
				} ) ) }
				onChange={ setIndex }
			/>
			<div className="neco-site-presets__actions">
				<Button
					size="compact"
					variant="secondary"
					onClick={ () => apply( 'colors' ) }
				>
					{ __( '配色だけ', 'wp-neco' ) }
				</Button>
				<Button
					size="compact"
					variant="secondary"
					onClick={ () => apply( 'typography' ) }
				>
					{ __( '文字だけ', 'wp-neco' ) }
				</Button>
				<Button
					size="compact"
					variant="secondary"
					onClick={ () => apply( 'spacing' ) }
				>
					{ __( '余白・角丸・影だけ', 'wp-neco' ) }
				</Button>
				<Button
					size="compact"
					variant="primary"
					onClick={ () => apply( 'all' ) }
				>
					{ __( 'すべて', 'wp-neco' ) }
				</Button>
			</div>
			{ done && (
				<Notice
					status="success"
					isDismissible
					onRemove={ () => setDone( '' ) }
				>
					{ done }
				</Notice>
			) }
		</div>
	);
}
