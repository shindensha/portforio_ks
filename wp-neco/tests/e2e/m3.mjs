/** M3 acceptance: saved blocks, live controls, failure fallback and module removal. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, testImage, wp, wpEval } from './wp.mjs';

const t = runner( 'WP-NECO M3 browser checks' );
const browser = await launch();
const cleanup = [];
const previous = JSON.parse( wpEval( "echo wp_json_encode(array('modules'=>get_option('neco_modules',null),'motion'=>get_option('neco_motion_site',null),'spam'=>get_option('neco_antispam',null),'auto'=>get_option('neco_ads_auto',null)));" ) );
const toggle = ( id, enabled ) => wpEval( `wp_set_current_user((int)get_users(array('role'=>'administrator','number'=>1,'fields'=>'ID'))[0]);$p=WPNeco\\Plugin::instance();$r=$p->modules()->set_enabled('${ id }',${ enabled ? 'true' : 'false' },$p);if(is_wp_error($r))throw new Exception($r->get_error_message());` );
try {
 for ( const id of [ 'ads', 'anti-spam', 'motion' ] ) toggle( id, true );
 wpEval( "update_option('neco_m3_audit_secrets_backup',array('value'=>get_option('neco_secrets',null)),false);WPNeco\\Plugin::instance()->secrets()->put('antispam.turnstile','audit-placeholder');update_option('neco_antispam',array('turnstile'=>true,'siteKey'=>'audit-placeholder'));update_option('neco_motion_site',array('loader'=>'bar','loaderMax'=>500,'loaderOnce'=>false,'cursor'=>'dot-ring','transition'=>'fade'));" );
 const ad = Number( wpEval( `wp_set_current_user((int)get_users(array('role'=>'administrator','number'=>1,'fields'=>'ID'))[0]);echo WPNeco\\Modules\\Ads\\Ads::save(0,array('name'=>'M3 E2E ad','enabled'=>true,'type'=>'html','code'=>'<b data-neco-audit-ad>Advertisement fixture</b><script src="/neco-audit-slow.js"></script><script>window.necoAuditAd=true</script>'));` ) );
 cleanup.push( ad );
 const image = testImage();
 const videoBytes = readFileSync( new URL( '../fixtures/video.mp4', import.meta.url ) ).toString( 'base64' );
 const video = wpEval( `$u=wp_upload_bits('neco-e2e-video.mp4',null,base64_decode('${ videoBytes }'));echo $u['url'];` );
 const postId = wp( 'post', 'create', '--post_type=post', '--post_status=publish', '--comment_status=open', '--post_title=M3 acceptance fixture', '--porcelain' ); cleanup.push( postId );
 const context = await browser.newContext( { viewport: { width: 1440, height: 1000 } } );
 await context.addCookies( adminCookies() );
 const page = await context.newPage(); const errors = []; const chunks = [];
 page.on( 'pageerror', e => errors.push( e.message ) );
 page.on( 'request', r => { if ( /neco-(assist|translate)-panel\.js/.test( r.url() ) ) chunks.push( r.url() ); } );
 await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );
 await page.getByRole( 'button', { name: 'ガイドを見る', exact: true } ).click();
 t.ok( 'guide can be reopened from the cat control', await page.getByRole( 'dialog', { name: 'WP-NECO ガイド', exact: true } ).isVisible() );
 await page.getByRole( 'dialog', { name: 'WP-NECO ガイド', exact: true } ).getByRole( 'button', { name: '閉じる', exact: true } ).click();
 t.ok( 'guide can be dismissed before editing', ! await page.getByRole( 'dialog', { name: 'WP-NECO ガイド', exact: true } ).count() );
 const fixture = await page.evaluate( ( { image, video, ad } ) => {
  const w = window.wp, b = w.blocks.createBlock, p = text => b( 'core/paragraph', { content: text } );
  const names = [ 'frames', 'panorama', 'steps', 'video', 'calculator', 'chart', 'filter-list', 'conditional', 'dynamic-field', 'ad-slot' ];
  const blocks = names.map( name => {
   const attrs = {}; let inner = [];
   if ( name === 'frames' ) Object.assign( attrs, { frames: [ { url: image, width: 1600, height: 1000 }, { url: image + '?frame=2', width: 1600, height: 1000 } ], alt: 'Animation fixture' } );
   if ( name === 'panorama' ) Object.assign( attrs, { url: image, alt: 'Panorama fixture', autoRotate: false } );
   if ( name === 'steps' ) inner = [ b( 'neco/step', { title: 'Step one' }, [ p( 'First step body' ) ] ), b( 'neco/step', { title: 'Step two' }, [ p( 'Second step body' ) ] ) ];
   if ( name === 'video' ) Object.assign( attrs, { src: video, cues: [ { time: .2, title: 'Chapter one', text: 'Video explanation', duration: 2, pause: false } ] } );
   if ( name === 'conditional' ) { attrs.login = 'out'; inner = [ p( 'Guest-only fixture' ) ]; }
   if ( name === 'ad-slot' ) attrs.adId = ad;
   return b( `neco/${ name }`, attrs, inner );
  } );
  const fx = b( 'core/paragraph', { content: 'Motion fixture remains readable', necoId: 'm3motion01', necoFx: { v: 1, anim: [ { id: 'rv', effect: 'reveal.fade-up', trigger: 'inview' } ] } } );
  blocks.push( fx, b( 'neco/conditional', { login: 'in' }, [ p( 'Member-only fixture' ) ] ) );
  w.data.dispatch( 'core/block-editor' ).resetBlocks( blocks );
  const bad = blocks => blocks.flatMap( block => [ ...( block.isValid ? [] : [ block.name ] ), ...bad( block.innerBlocks || [] ) ] );
  return { names, invalid: bad( w.blocks.parse( w.blocks.serialize( blocks ) ) ) };
 }, { image, video, ad } );
 t.check( 'new blocks and nested step items serialize without validation errors', fixture.invalid, [] );
 if ( fixture.invalid.length ) throw new Error( `Invalid block fixtures: ${ fixture.invalid.join( ', ' ) }` );
 t.check( 'ad code does not run in the editor', await page.evaluate( () => Boolean( window.necoAuditAd ) ), false );
 t.check( 'Assist and Translate panel chunks are initially deferred', chunks, [] );
 await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
 await page.waitForFunction( () => ! window.wp.data.select( 'core/editor' ).isSavingPost() && ! window.wp.data.select( 'core/editor' ).isEditedPostDirty() );
 await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );
 const saved = await page.evaluate( () => {
  const blocks = window.wp.data.select( 'core/block-editor' ).getBlocks();
  const flat = list => list.flatMap( b => [ b, ...flat( b.innerBlocks || [] ) ] );
  return { names: flat( blocks ).map( b => b.name ), invalid: flat( blocks ).filter( b => ! b.isValid ).map( b => b.name ) };
 } );
 t.check( 'saved M3 blocks reopen without validation errors', saved.invalid, [] );
 for ( const name of [ ...fixture.names, 'step' ] ) t.ok( `saved ${ name } survives reopening`, saved.names.includes( `neco/${ name }` ) );
 const guest = await browser.newContext( { viewport: { width: 1280, height: 900 } } );
 await guest.route( 'https://challenges.cloudflare.com/**', route => route.fulfill( { contentType: 'application/javascript', body: 'window.turnstile={};' } ) );
 const publicPage = await guest.newPage(); let providerRequests = 0; publicPage.on( 'request', r => { if ( r.url().includes( 'challenges.cloudflare.com' ) ) ++providerRequests; } );
 await publicPage.route( '**/neco-audit-slow.js', async route => { await new Promise( resolve => setTimeout( resolve, 2500 ) ); await route.abort(); } );
 await publicPage.goto( `${ BASE }/?p=${ postId }`, { waitUntil: 'commit' } );
 await publicPage.waitForFunction( () => document.readyState === 'loading' && ! document.querySelector( '.neco-loader:not(.is-done)' ), null, { timeout: 2200 } );
 t.ok( 'loader releases before a stalled script finishes', await publicPage.evaluate( () => document.readyState === 'loading' ) );
 await publicPage.waitForLoadState( 'load' );
 // The paragraph has an entrance animation and starts below the fold: it is read after
 // scrolling to it, with the ad script still blocked.
 const article = publicPage.locator( 'p.neco-b-m3motion01' );
 await article.scrollIntoViewIfNeeded();
 await publicPage.waitForFunction( () => { const el = document.querySelector( 'p.neco-b-m3motion01' ); const cs = el && getComputedStyle( el ); return !! cs && cs.visibility === 'visible' && Number( cs.opacity ) > 0.99; }, null, { timeout: 8000 } ).catch( () => {} );
 t.ok( 'failed ad script leaves the article readable', await article.isVisible() && await article.evaluate( el => { const cs = getComputedStyle( el ); return cs.visibility === 'visible' && Number( cs.opacity ) > 0.99; } ) );
 await publicPage.evaluate( () => window.scrollTo( 0, 0 ) );
 t.ok( 'registered ad appears on the public page', await publicPage.locator( '[data-neco-audit-ad]' ).isVisible() );
 t.ok( 'anti-spam fields are attached to the comment form', await publicPage.locator( 'input[name="neco_ts"]' ).count() > 0 );
 t.ok( 'configured AntiSpam renders its widget', await publicPage.locator( '.neco-turnstile' ).count() > 0 );
 t.ok( 'configured AntiSpam loads the mocked provider script', providerRequests > 0 );
 t.ok( 'login-only content is not sent to guests', ! ( await publicPage.content() ).includes( 'Member-only fixture' ) );
 t.ok( 'guest-only content remains visible', await publicPage.getByText( 'Guest-only fixture', { exact: true } ).isVisible() );
 const calc = publicPage.locator( '.wp-block-neco-calculator' );
 await calc.locator( 'input[name="price"]' ).fill( '2000' ); await calc.locator( 'input[name="price"]' ).dispatchEvent( 'input' );
 await publicPage.waitForFunction( () => document.querySelector( '.neco-calc__outputs' )?.textContent.includes( '6,600' ) );
 t.ok( 'calculator recomputes after input', ( await calc.locator( '.neco-calc__outputs' ).textContent() ).includes( '6,600' ) );
 const steps = publicPage.locator( '.wp-block-neco-steps' );
 await steps.locator( '.neco-steps__nav button' ).last().click();
 t.ok( 'steps advance to the second body', await steps.getByText( 'Second step body', { exact: true } ).isVisible() );
 t.ok( 'steps hide the previous body', ! await steps.getByText( 'First step body', { exact: true } ).isVisible() );
 t.ok( 'chart includes an accessible data table', await publicPage.locator( '.wp-block-neco-chart table' ).count() > 0 );
 const require = createRequire( import.meta.url );
 const axe = readFileSync( require.resolve( 'axe-core/axe.min.js' ), 'utf8' );
 await publicPage.addScriptTag( { content: axe } );
 const violations = await publicPage.evaluate( async () => ( await window.axe.run( document ) ).violations.filter( v => [ 'serious', 'critical' ].includes( v.impact ) ).map( v => ( { id: v.id, target: v.nodes.map( n => n.target ) } ) ) );
 t.check( 'M3 public fixture has no serious accessibility violations', violations, [] );
 await publicPage.setViewportSize( { width: 390, height: 844 } );
 t.check( 'M3 mobile fixture has no serious accessibility violations', await publicPage.evaluate( async () => ( await window.axe.run( document ) ).violations.filter( v => [ 'serious', 'critical' ].includes( v.impact ) ).map( v => v.id ) ), [] );
 const nojs = await browser.newContext( { javaScriptEnabled: false } ); const fallback = await nojs.newPage();
 await fallback.goto( `${ BASE }/?p=${ postId }` );
 t.ok( 'no-JS steps retain every body', await fallback.getByText( 'First step body', { exact: true } ).isVisible() && await fallback.getByText( 'Second step body', { exact: true } ).isVisible() );
 t.ok( 'no-JS calculator retains its initial result', ( await fallback.locator( '.neco-calc__outputs' ).textContent() ).includes( '3,300' ) );
 t.ok( 'no-JS panorama retains its image', await fallback.locator( '.neco-pano__img' ).isVisible() );
 t.ok( 'no-JS frames retain their first image source', ( await fallback.locator( '.neco-frames__img' ).getAttribute( 'src' ) ) === image );
 t.ok( 'no-JS loader cannot cover the page', ! await fallback.locator( '.neco-loader' ).isVisible() );
 await nojs.close();
 for ( const id of [ 'ads', 'anti-spam', 'motion' ] ) {
  toggle( id, false );
  const off = await guest.newPage(); const requests = []; off.on( 'request', r => requests.push( r.url() ) );
  await off.goto( `${ BASE }/?p=${ postId }`, { waitUntil: 'load' } ); const html = await off.content();
  if ( id === 'ads' ) {
   t.ok( 'Ads off removes public ad markup', ! html.includes( 'data-neco-audit-ad' ) && ! html.includes( 'class="neco-ad ' ) );
   t.ok( 'Ads off removes code requests', ! requests.some( u => u.includes( 'neco-audit-slow.js' ) ) );
   t.ok( 'Ads off unregisters its block', wpEval( "echo WP_Block_Type_Registry::get_instance()->is_registered('neco/ad-slot')?'yes':'no';" ) === 'no' );
  } else if ( id === 'anti-spam' ) {
   t.ok( 'AntiSpam off removes form fields and styles', ! /neco_ts|neco_hp|neco-antispam|neco-turnstile/.test( html ) );
   t.ok( 'AntiSpam off sends no Turnstile requests', ! requests.some( u => u.includes( 'challenges.cloudflare.com' ) ) );
   t.check( 'AntiSpam off unregisters judging hooks and cron', wpEval( "echo (has_filter('preprocess_comment',array('WPNeco\\\\Modules\\\\AntiSpam\\\\Guard','score'))?'hook':'nohook').','.(wp_next_scheduled('neco_antispam_cleanup')?'cron':'nocron');" ), 'nohook,nocron' );
  } else {
   t.ok( 'Motion off removes loader, cursor, FX attributes and assets', ! /neco-loader|neco-cursor|neco-site-motion|data-neco-rv|motion-runtime\.js|modules\/motion\/assets/.test( html ) );
   t.ok( 'Motion off leaves the article visible', await off.locator( 'p.neco-b-m3motion01' ).isVisible() );
  }
  await off.close(); toggle( id, true );
 }
 t.check( 'editor has no JavaScript errors', errors, [] );
 await guest.close(); await context.close();
} catch ( error ) {
 t.ok( `suite completed: ${ error.message }`, false ); throw error;
} finally {
 for ( const id of cleanup ) { try { wp( 'post', 'delete', String( id ), '--force' ); } catch {} }
 for ( const id of [ 'ads', 'anti-spam' ] ) { if ( ! previous.modules?.[ id ]?.enabled ) { try { toggle( id, false ); } catch {} } }
 wpEval( "$b=get_option('neco_m3_audit_secrets_backup');if(is_array($b)){if($b['value']===null)delete_option('neco_secrets');else update_option('neco_secrets',$b['value'],false);delete_option('neco_m3_audit_secrets_backup');}" );
 wpEval( `$s=json_decode(base64_decode('${ Buffer.from( JSON.stringify( previous ) ).toString( 'base64' ) }'),true);foreach(array('modules'=>'neco_modules','motion'=>'neco_motion_site','spam'=>'neco_antispam','auto'=>'neco_ads_auto')as$k=>$n){if($s[$k]===null)delete_option($n);else update_option($n,$s[$k]);}` );
 await browser.close();t.done();
}
