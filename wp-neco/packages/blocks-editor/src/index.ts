/**
 * WP-NECO Blocks — editor extensions of core blocks (design §7.3.2). Loaded while the
 * Blocks module is on.
 */
import { registerWritingMode } from './writing-mode';
import { registerBoxMedia } from './box-media';
import { registerStackMobile } from './stack-mobile';
import { registerJustify } from './justify';
import { registerTocPage } from './toc-page';

registerWritingMode();
registerBoxMedia();
registerStackMobile();
registerJustify();
registerTocPage();
