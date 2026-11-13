/**
 * Inspector panel for block effects. Every control writes the necoFx attribute through the
 * helpers in fx.ts; validation happens again on the server when the block renders.
 *
 * The panel only assembles the sections in ./sections (one per kind of effect), which the
 * design bar and the effect gallery reuse.
 */
import { __ } from '@wordpress/i18n';
import { Button, PanelBody } from '@wordpress/components';
import { RevealSection } from './sections/reveal';
import { LoopSection } from './sections/loop';
import { HoverSection } from './sections/hover';
import { SpecialSection } from './sections/special';
import { ClickSection } from './sections/click';
import { ScrollSection } from './sections/scroll';
import { LookSection } from './sections/look';
import type { SectionProps } from './sections/shared';
import { useUiMode } from '../../editor-core/src/ui-mode';

export function MotionPanel( props: SectionProps ) {
	const { fx, onChange } = props;
	const hasAny = Boolean( fx );
	// "かんたん" (design S4 / E7): the click, scroll and special sections are hidden.
	const easy = useUiMode() === 'easy';
	return (
		<PanelBody
			title={ __( '動き・エフェクト（WP-NECO）', 'wp-neco' ) }
			initialOpen={ hasAny }
			className="neco-motion-panel"
		>
			<RevealSection { ...props } />
			<LoopSection { ...props } />
			<HoverSection { ...props } />
			{ ! easy && <SpecialSection { ...props } /> }
			{ ! easy && <ClickSection { ...props } /> }
			{ ! easy && <ScrollSection { ...props } /> }
			<LookSection { ...props } />
			{ hasAny && (
				<Button
					variant="tertiary"
					isDestructive
					size="compact"
					onClick={ () => onChange( undefined ) }
				>
					{ __( 'このブロックのエフェクトをすべて外す', 'wp-neco' ) }
				</Button>
			) }
		</PanelBody>
	);
}
