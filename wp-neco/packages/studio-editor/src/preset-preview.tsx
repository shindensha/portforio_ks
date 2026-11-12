/**
 * Preset previews (design §7.1.6 UI): a moving demo on hover for presets with effects, and a
 * before / after comparison of the selected block at PC or phone width before applying.
 */
import { __ } from '@wordpress/i18n';
import { useMemo, useRef, useState } from '@wordpress/element';
import { select } from '@wordpress/data';
import { BlockPreview } from '@wordpress/block-editor';
import { cloneBlock } from '@wordpress/blocks';
import { Button, ButtonGroup } from '@wordpress/components';

/**
 * Keyframes that approximate an effect for the hover demo (the real CSS lives in the canvas).
 *
 * @param effect Effect id.
 */
export function demoKeyframes( effect: string ): Keyframe[] | null {
	const id = effect.split( '.' )[ 1 ] || '';
	const [ group ] = effect.split( '.' );
	if ( group === 'loop' ) {
		if ( /float|bob/.test( id ) ) {
			return [
				{ translate: '0 0' },
				{ translate: '0 -6px' },
				{ translate: '0 0' },
			];
		}
		if ( /spin|rotate/.test( id ) ) {
			return [ { rotate: '0deg' }, { rotate: '360deg' } ];
		}
		if ( /pulse|beat|heart/.test( id ) ) {
			return [ { scale: 1 }, { scale: 1.12 }, { scale: 1 } ];
		}
		if ( /swing|pendulum/.test( id ) ) {
			return [
				{ rotate: '-8deg' },
				{ rotate: '8deg' },
				{ rotate: '-8deg' },
			];
		}
		return [ { opacity: 1 }, { opacity: 0.5 }, { opacity: 1 } ];
	}
	if ( group === 'hover' ) {
		return [ { scale: 1 }, { scale: 1.08 } ];
	}
	if ( group !== 'reveal' && group !== 'text' ) {
		return null;
	}
	const from: Keyframe = { opacity: 0 };
	if ( /up/.test( id ) ) {
		from.translate = '0 14px';
	} else if ( /down/.test( id ) ) {
		from.translate = '0 -14px';
	} else if ( /left/.test( id ) ) {
		from.translate = '14px 0';
	} else if ( /right/.test( id ) ) {
		from.translate = '-14px 0';
	}
	if ( /zoom-in|puff/.test( id ) ) {
		from.scale = 0.6;
	} else if ( /zoom-out/.test( id ) ) {
		from.scale = 1.4;
	}
	if ( /flip|door|swing/.test( id ) ) {
		from.transform = 'perspective(200px) rotateX(80deg)';
	}
	if ( /blur/.test( id ) ) {
		from.filter = 'blur(6px)';
	}
	if ( /tracking/.test( id ) ) {
		from.letterSpacing = '0.4em';
	}
	return [
		from,
		{
			opacity: 1,
			translate: '0 0',
			scale: 1,
			transform: 'none',
			filter: 'none',
			letterSpacing: 'normal',
		},
	];
}

/**
 * Small "Aa" box that plays the preset's first effect while hovered or focused.
 *
 * @param props        Props.
 * @param props.effect Effect id.
 */
export function MotionDemo( { effect }: { effect: string } ) {
	const box = useRef< HTMLSpanElement | null >( null );
	const animation = useRef< Animation | null >( null );
	const frames = useMemo( () => demoKeyframes( effect ), [ effect ] );
	if ( ! frames ) {
		return null;
	}
	const loop = /^loop\./.test( effect );
	const play = () => {
		if (
			! box.current?.animate ||
			window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches
		) {
			return;
		}
		animation.current?.cancel();
		animation.current = box.current.animate( frames, {
			duration: loop ? 1600 : 700,
			iterations: loop ? Infinity : 1,
			easing: 'cubic-bezier(.33,1,.68,1)',
			fill: 'both',
		} );
	};
	const stop = () => {
		animation.current?.cancel();
		animation.current = null;
	};
	return (
		<span
			className="neco-preset__demo"
			aria-hidden="true"
			onMouseEnter={ play }
			onMouseLeave={ stop }
		>
			<span ref={ box }>Aa</span>
		</span>
	);
}

/**
 * Before / after of the selected block with the preset's changes, at PC or phone width.
 *
 * @param props          Props.
 * @param props.clientId Selected block.
 * @param props.preset   Preset (identity decides when the preview is rebuilt).
 * @param props.change   Function returning the changed copy of the block.
 */
export function PresetCompare( {
	clientId,
	preset,
	change,
}: {
	clientId: string;
	preset: unknown;
	change: ( block: any, preset: any ) => any;
} ) {
	const [ device, setDevice ] = useState< 'desktop' | 'mobile' >( 'desktop' );
	const blocks = useMemo( () => {
		const block = ( select( 'core/block-editor' ) as any ).getBlock(
			clientId
		);
		if ( ! block ) {
			return null;
		}
		return {
			before: [ cloneBlock( block ) ],
			after: [ change( cloneBlock( block ), preset ) ],
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ clientId, preset ] );
	if ( ! blocks ) {
		return null;
	}
	const width = device === 'desktop' ? 1200 : 390;
	return (
		<div className="neco-preset__compare">
			<ButtonGroup>
				<Button
					size="small"
					variant={ device === 'desktop' ? 'primary' : 'secondary' }
					onClick={ () => setDevice( 'desktop' ) }
				>
					{ __( 'PC', 'wp-neco' ) }
				</Button>
				<Button
					size="small"
					variant={ device === 'mobile' ? 'primary' : 'secondary' }
					onClick={ () => setDevice( 'mobile' ) }
				>
					{ __( 'スマホ', 'wp-neco' ) }
				</Button>
			</ButtonGroup>
			<div className="neco-preset__compare-row">
				<figure>
					<figcaption>{ __( '適用前', 'wp-neco' ) }</figcaption>
					<div className="neco-preset__compare-frame">
						<BlockPreview
							blocks={ blocks.before }
							viewportWidth={ width }
						/>
					</div>
				</figure>
				<figure>
					<figcaption>{ __( '適用後', 'wp-neco' ) }</figcaption>
					<div className="neco-preset__compare-frame">
						<BlockPreview
							blocks={ blocks.after }
							viewportWidth={ width }
						/>
					</div>
				</figure>
			</div>
		</div>
	);
}
