/**
 * 「前のブロックとの余白」 as a slider (0–200px), for the sidebar size panel and the design
 * bar. Theme sizes picked elsewhere show at their measured size.
 */
import { __ } from '@wordpress/i18n';
import { RangeControl } from '@wordpress/components';
import { commit } from './handles';
import type { Spec, Token } from './model';
import type { EditDevice } from '../../../editor-core/src/editing-context';

/**
 * Pixels of a stored value (token, px, rem / em), or undefined.
 *
 * @param value  Stored value.
 * @param tokens Spacing tokens with their size.
 */
export function pixelsOf(
	value: string | undefined,
	tokens: Token[]
): number | undefined {
	if ( ! value ) {
		return undefined;
	}
	const token = /^var:preset\|spacing\|([a-z0-9-]+)$/.exec( value );
	if ( token ) {
		return tokens.find( ( t ) => t.slug === token[ 1 ] )?.px;
	}
	const m = /^(-?\d+(?:\.\d+)?)(px|rem|em)$/.exec( value );
	if ( ! m ) {
		return undefined;
	}
	return Math.round( Number( m[ 1 ] ) * ( m[ 2 ] === 'px' ? 1 : 16 ) );
}

export function SpaceSlider( {
	clientId,
	spec,
	device,
	value,
	tokens,
	label,
}: {
	clientId: string;
	spec: Spec;
	device: EditDevice;
	value: string | undefined;
	tokens: Token[];
	label?: string;
} ) {
	return (
		<RangeControl
			__nextHasNoMarginBottom
			__next40pxDefaultSize
			className="neco-space-slider"
			label={ label ?? spec.label }
			help={ __(
				'スライダーで px を決めます。リセットで元（テーマの間隔）に戻ります。',
				'wp-neco'
			) }
			min={ 0 }
			max={ 200 }
			step={ 1 }
			value={ pixelsOf( value, tokens ) }
			initialPosition={ 0 }
			allowReset
			resetFallbackValue={ undefined }
			onChange={ ( next?: number ) =>
				commit(
					clientId,
					spec,
					device,
					next === undefined || Number.isNaN( next )
						? undefined
						: `${ next }px`
				)
			}
		/>
	);
}
