/** Scroll interpolation/backtracking, reduced motion and bundled inference runtime smoke. */
import { BASE, launch, runner } from './lib.mjs';
import { wp, wpEval } from './wp.mjs';

const t = runner( 'WP-NECO M2 remaining browser checks' );
const browser = await launch(); let id;
try {
 id = wpEval( `$attrs=array('length'=>400,'lengthMobile'=>350,'bgTransition'=>'none','backgrounds'=>array(array('start'=>0,'kind'=>'color','color'=>'#112233'),array('start'=>50,'kind'=>'color','color'=>'#445566')));$fx=array('v'=>1,'anim'=>array(array('id'=>'rv','effect'=>'reveal.fade-up','trigger'=>'scroll','timeline'=>array('scope'=>'scene','start'=>20,'end'=>40,'mode'=>'scrub','out'=>60))));$child=array('blockName'=>'core/paragraph','attrs'=>array('necoId'=>'m2scenefx1','necoFx'=>$fx),'innerBlocks'=>array(),'innerHTML'=>'<p class="neco-b-m2scenefx1">Scene acceptance text</p>','innerContent'=>array('<p class="neco-b-m2scenefx1">Scene acceptance text</p>'));$scene=array('blockName'=>'neco/scroll-scene','attrs'=>$attrs,'innerBlocks'=>array($child),'innerHTML'=>'','innerContent'=>array(null));echo wp_insert_post(array('post_type'=>'page','post_status'=>'publish','post_title'=>'M2 scene follow-up','post_content'=>wp_slash(serialize_block($scene))));` );
 const context = await browser.newContext( { viewport: { width: 1280, height: 800 } } );
 const page = await context.newPage(); const errors = []; page.on( 'pageerror', e => errors.push( e.message ) );
 await page.goto( `${ BASE }/?page_id=${ id }`, { waitUntil: 'load' } );
 const scene = page.locator( '.wp-block-neco-scroll-scene' ); const text = page.locator( '.neco-b-m2scenefx1' );
 const at = async percent => {
  await scene.evaluate( ( el, p ) => window.scrollTo( 0, window.scrollY + el.getBoundingClientRect().top + ( el.getBoundingClientRect().height - innerHeight ) * p / 100 ), percent );
  await page.waitForFunction( p => Math.abs( Number( document.querySelector( '.wp-block-neco-scroll-scene' ).dataset.necoProgress ) * 100 - p ) < 1, percent );
  return Number( await text.evaluate( el => getComputedStyle( el ).opacity ) );
 };
 for ( const [ percent, expected ] of [ [ 10, 0 ], [ 30, .5 ], [ 50, 1 ], [ 70, .5 ], [ 30, .5 ] ] ) {
  const opacity = await at( percent ); t.ok( `scene at ${ percent }% interpolates to ${ expected }`, Math.abs( opacity - expected ) < .08 );
 }
 await at( 60 );
 t.check( 'second background activates past its marker', await scene.locator( '.neco-scene__bg.is-active' ).getAttribute( 'data-start' ), '50' );
 await page.emulateMedia( { reducedMotion: 'reduce' } );
 await page.waitForFunction( () => ! document.querySelector( '.wp-block-neco-scroll-scene' ).classList.contains( 'is-neco-running' ) );
 t.check( 'reduced motion resets to the first static background', await scene.locator( '.neco-scene__bg.is-active' ).getAttribute( 'data-start' ), '0' );
 t.check( 'reduced motion leaves scene text visible', await text.evaluate( el => getComputedStyle( el ).opacity ), '1' );
 const runtime = await page.evaluate( async () => {
  const base = '/wp-content/plugins/wp-neco-core/modules/translate/vendor/wllama/';
  const module = await import( base + 'wllama.mjs' );
  const engine = new module.Wllama( { default: base + 'wllama.wasm' }, { logger: module.LoggerWithoutDebug } );
  engine.setCompat( null );
  const response = await fetch( base + 'wllama.wasm' );
  const valid = WebAssembly.validate( await response.arrayBuffer() );
  return { methods: [ 'loadModelFromUrl', 'createCompletion', 'exit' ].every( key => typeof engine[key] === 'function' ), valid, status: response.status };
 } );
 t.check( 'bundled wllama exposes the translation engine API', runtime.methods, true );
 t.check( 'bundled WASM is served and validates', [ runtime.status, runtime.valid ], [ 200, true ] );
 t.check( 'scene has no JavaScript errors', errors, [] );
 await context.close();
} catch ( error ) { t.ok( `suite completed: ${ error.message }`, false ); throw error; }
finally { if ( id ) wp( 'post', 'delete', id, '--force' ); await browser.close(); t.done(); }
