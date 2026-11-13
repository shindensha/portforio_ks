/** M2 editor round trips, interactive blocks and real client REST saves. */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { BASE, launch, runner } from './lib.mjs';
import { adminCookies, openEditor, testImage, wp, wpEval } from './wp.mjs';

const require = createRequire( import.meta.url );
const axeSource = readFileSync( require.resolve( 'axe-core/axe.min.js' ), 'utf8' );
const accessibility = async page => { await page.addScriptTag( { content: axeSource } ); return page.evaluate( async () => ( await window.axe.run( document, { resultTypes: [ 'violations' ] } ) ).violations.filter( v => [ 'serious', 'critical' ].includes( v.impact ) ).map( v => `${ v.id }: ${ v.nodes.map( n => n.target.join( ' ' ) ).join( ', ' ) }` ) ); };
const t = runner( 'WP-NECO M2 browser checks' );
const modulesBefore=wpEval('echo base64_encode(serialize(get_option("neco_modules",null)));');
const browser = await launch();
const cleanup = [];
let clientId;
try {
 wpEval(String.raw`wp_set_current_user((int)get_users(array('role'=>'administrator','number'=>1,'fields'=>'ID'))[0]);$p=WPNeco\Plugin::instance();$p->modules()->set_enabled('code',true,$p);`);
 const context = await browser.newContext( { viewport: { width: 1500, height: 1000 } } );
 await context.addCookies( adminCookies() );
 const page = await context.newPage();
 const errors = [];
 page.on( 'pageerror', error => errors.push( error.message ) );
 const postId = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=M2 acceptance fixture', '--porcelain' );
 cleanup.push( postId );
 const image = testImage();
 await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );
 const fixture = await page.evaluate( image => {
  const w = window.wp;
  const b = w.blocks.createBlock;
  const p = text => b( 'core/paragraph', { content: text } );
  const imageItem = { id: 0, url: image, alt: 'Sample image', caption: 'Image caption', width: 1600, height: 1000 };
  const names = [ 'marquee', 'shape', 'section', 'gallery', 'before-after', 'hotspot', 'slider', 'flip-card', 'modal', 'timeline', 'compare', 'post-cards', 'language-switcher', 'scroll-scene' ];
  const blocks = names.map( name => {
   const attrs = {};
   let inner = [];
   if ( name === 'marquee' || name === 'section' ) inner = [ p( 'M2 sample' ) ];
   if ( name === 'gallery' ) Object.assign( attrs, { images: [ imageItem, imageItem ], lightbox: true } );
   if ( name === 'before-after' ) Object.assign( attrs, { beforeUrl: image, afterUrl: image, beforeAlt: 'Before', afterAlt: 'After' } );
   if ( name === 'hotspot' ) Object.assign( attrs, { mediaUrl: image, mediaAlt: 'Hotspot', spots: [ { x: 25, y: 30, title: 'Marker one', text: 'First explanation' }, { x: 70, y: 60, title: 'Marker two', text: 'Second explanation' } ] } );
   if ( name === 'slider' ) inner = [ b( 'core/group', {}, [ p( 'Slide one' ) ] ), b( 'core/group', {}, [ p( 'Slide two' ) ] ) ];
   if ( name === 'flip-card' ) inner = [ b( 'core/group', { className: 'neco-flip-card__front' }, [ p( 'Front face' ) ] ), b( 'core/group', { className: 'neco-flip-card__back' }, [ p( 'Back face' ) ] ) ];
   if ( name === 'modal' ) { Object.assign( attrs, { buttonText: 'Open M2 dialog', title: 'M2 dialog' } ); inner = [ p( 'Dialog body' ) ]; }
   if ( name === 'timeline' ) inner = [ b( 'neco/timeline-item', { date: '2026' }, [ p( 'Timeline event' ) ] ) ];
   if ( name === 'compare' ) inner = [ b( 'neco/compare-column', {}, [ p( 'Plan one' ) ] ), b( 'neco/compare-column', {}, [ p( 'Plan two' ) ] ) ];
   if ( name === 'scroll-scene' ) inner = [ p( 'Scene body' ) ];
   return b( `neco/${ name }`, attrs, inner );
  } );
  const vertical = b( 'core/paragraph', { content: '縦書きの本文（ABC）123。', necoWritingMode: 'vertical-rl', style: { spacing: { padding: { top: '20px' } } }, necoSize: { mobile: { paddingTop: '7px' } } } );
  const load = b( 'core/paragraph', { content: 'Page entrance', necoId: 'm2load01', necoFx: { v: 1, anim: [ { id: 'a1', trigger: 'load', effect: 'reveal.fade-up', timeline: { scope: 'page', start: 0, end: 400 }, params: { duration: 400 } } ] } } );
  blocks.push( vertical, load );
  w.data.dispatch( 'core/block-editor' ).resetBlocks( blocks );
  w.data.dispatch( 'core/block-editor' ).selectBlock( vertical.clientId );
  const serialized = w.blocks.serialize( blocks );
  const parsed = w.blocks.parse( serialized );
  const valid = blocks => blocks.every( block => block.isValid && valid( block.innerBlocks || [] ) );
  const invalid = blocks => blocks.flatMap( block => [ ...( block.isValid ? [] : [ { name: block.name, issues: block.validationIssues } ] ), ...invalid( block.innerBlocks || [] ) ] );
  return { names, sliderContent: serialized.includes( 'Slide one' ) && serialized.includes( 'Slide two' ), invalid: invalid( parsed ), roundTrip: valid( parsed ), vertical: vertical.clientId, load: load.clientId };
 }, image );
 t.ok( 'M2 blocks and nested children serialize without validation errors', fixture.roundTrip );
 t.ok( 'slider preserves its slide content when serialized', fixture.sliderContent );
 const canvas = page.frameLocator( 'iframe[name="editor-canvas"]' );
 t.check( 'vertical paragraph is vertical in the editor', await canvas.locator( `#block-${ fixture.vertical }` ).evaluate( el => getComputedStyle( el ).writingMode ), 'vertical-rl' );

 // Exercise the real command palette, including the timeline command's icon.
 await page.locator( 'body' ).press( 'Control+k' );
 const search = page.getByPlaceholder( /コマンドや設定を検索|Search commands and settings/i );
 await search.fill( 'タイムライン' );
 const command = page.getByRole( 'option', { name: /WP-NECO：タイムライン/ } );
 await command.waitFor(); await command.click();
 await page.locator( '.neco-tl' ).waitFor();
 t.ok( 'timeline opens as a body-level dock', await page.locator( '.neco-tl' ).evaluate( el => ! el.closest( '.interface-interface-skeleton' ) ) );
 t.check( 'page entrance produces a timeline track', await page.locator( '.neco-tl__row' ).count(), 1 );
 await page.getByLabel( '開始', { exact: true } ).fill( '200' );
 t.check( 'timeline fields update the shared block attributes', await page.evaluate( id => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).necoFx.anim[0].timeline.start, fixture.load ), 200 );
 await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).undo() );
 t.check( 'one undo restores a timeline edit', await page.evaluate( id => window.wp.data.select( 'core/block-editor' ).getBlockAttributes( id ).necoFx.anim[0].timeline.start, fixture.load ), 0 );
 await page.getByRole( 'button', { name: 'タイムラインを閉じる' } ).click();

 await page.evaluate( () => window.wp.data.dispatch( 'core/interface' ).enableComplementaryArea( 'core', 'neco-studio/neco-settings-search' ) );
 await page.getByRole( 'button', { name: 'PC＋スマホ', exact: true } ).click();
 await page.locator( '.neco-dual iframe' ).waitFor();
 t.ok( 'dual preview mounts a phone preview', await page.locator( '.neco-dual' ).isVisible() );
 const preview = page.frameLocator( '.neco-dual iframe' );
 t.check( 'dual preview applies phone-only spacing', await preview.locator( `#block-${ fixture.vertical }` ).evaluate( el => getComputedStyle( el ).paddingTop ), '7px' );
 t.ok( 'dual preview contains unsaved content', ( await preview.locator( 'body' ).textContent() ).includes( '縦書きの本文' ) );
 await page.getByRole( 'button', { name: 'プレビューを閉じる' } ).click();

 await page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
 await page.waitForFunction( () => ! window.wp.data.select( 'core/editor' ).isSavingPost() && ! window.wp.data.select( 'core/editor' ).isEditedPostDirty(), null, { timeout: 20000 } );
 await openEditor( page, `${ BASE }/wp-admin/post.php?post=${ postId }&action=edit` );
 const saved = await page.evaluate( () => {
  const blocks = window.wp.data.select( 'core/block-editor' ).getBlocks();
  const valid = blocks => blocks.every( block => block.isValid && valid( block.innerBlocks || [] ) );
  return { valid: valid( blocks ), names: blocks.map( b => b.name ), vertical: blocks.find( b => b.name === 'core/paragraph' )?.attributes.necoWritingMode };
 } );
 t.ok( 'saved M2 blocks remain valid after reopening', saved.valid );
 for ( const name of fixture.names ) t.ok( `saved ${ name } is restored`, saved.names.includes( `neco/${ name }` ) );
 t.check( 'vertical setting survives save and reload', saved.vertical, 'vertical-rl' );

 const visitor = await browser.newContext( { viewport: { width: 1280, height: 900 } } );
 const publicPage = await visitor.newPage();
 await publicPage.goto( `${ BASE }/?page_id=${ postId }`, { waitUntil: 'load' } );
 t.check( 'public paragraph retains vertical layout', await publicPage.locator( 'main .neco-vertical' ).first().evaluate( el => getComputedStyle( el ).writingMode ), 'vertical-rl' );
 const opener = publicPage.getByRole( 'button', { name: 'Open M2 dialog' } );
 await opener.focus(); await opener.press( 'Enter' );
 t.ok( 'modal opens from the keyboard', await publicPage.locator( 'dialog[open]' ).isVisible() );
 await publicPage.keyboard.press( 'Escape' );
 t.ok( 'modal closes with Escape', 0 === await publicPage.locator( 'dialog[open]' ).count() );
 t.ok( 'modal returns focus to opener', await opener.evaluate( el => el === document.activeElement ) );
 const range = publicPage.locator( '.neco-ba__range' );
 await range.focus(); const initial = Number( await range.inputValue() ); await range.press( 'ArrowRight' );
 t.check( 'before-after moves with the keyboard', Number( await range.inputValue() ), initial + 1 );
 const hotspot = publicPage.locator( '.neco-hotspot__button' ).first();
 await hotspot.focus(); await hotspot.press( 'Enter' );
 t.check( 'hotspot opens with the keyboard', await hotspot.getAttribute( 'aria-expanded' ), 'true' );
 const flip = publicPage.locator( '.neco-flip-card__front button' );
 await flip.focus(); await flip.press( 'Enter' );
 t.ok( 'flip card exposes its back with the keyboard', await publicPage.locator( '.wp-block-neco-flip-card' ).evaluate( el => el.classList.contains( 'is-flipped' ) ) );
 await publicPage.locator( '.neco-gallery__link' ).first().click();
 t.ok( 'gallery opens a lightbox', await publicPage.locator( 'dialog[open]' ).isVisible() );
 await publicPage.keyboard.press( 'Escape' );
 t.check( 'M2 public desktop has no serious accessibility violations', await accessibility( publicPage ), [] );
 await visitor.close();

 const nojs = await browser.newContext( { javaScriptEnabled: false } );
 const fallback = await nojs.newPage(); await fallback.goto( `${ BASE }/?page_id=${ postId }` );
 t.ok( 'no-JS modal content stays readable', await fallback.getByText( 'Dialog body', { exact: true } ).isVisible() );
 t.ok( 'no-JS hotspot text stays readable', await fallback.getByText( 'First explanation', { exact: true } ).isVisible() );
 t.ok( 'no-JS scene content stays readable', await fallback.getByText( 'Scene body', { exact: true } ).isVisible() );
 await nojs.close();
 const reduced = await browser.newContext( { reducedMotion: 'reduce', viewport: { width: 390, height: 844 } } );
 const reducedPage = await reduced.newPage(); await reducedPage.goto( `${ BASE }/?page_id=${ postId }` );
 t.ok( 'reduced motion leaves scroll scenes static', await reducedPage.locator( '.wp-block-neco-scroll-scene' ).evaluate( el => ! el.classList.contains( 'is-neco-running' ) ) );
 await reducedPage.waitForFunction( () => getComputedStyle( document.querySelector( '.neco-b-m2load01' ) ).opacity === '1', null, { timeout: 3000 } );
 t.ok( 'reduced motion keeps page entrance text visible', await reducedPage.locator( '.neco-b-m2load01' ).evaluate( el => getComputedStyle( el ).opacity === '1' ) );
 await reducedPage.emulateMedia( { reducedMotion: 'no-preference' } );
 await reducedPage.waitForFunction( () => document.querySelector( '.wp-block-neco-scroll-scene' ).classList.contains( 'is-neco-running' ) );
 await reducedPage.emulateMedia( { reducedMotion: 'reduce' } );
 await reducedPage.waitForFunction( () => ! document.querySelector( '.wp-block-neco-scroll-scene' ).classList.contains( 'is-neco-running' ) );
 t.ok( 'scene responds when reduced motion changes while viewing', await reducedPage.locator( '.wp-block-neco-scroll-scene' ).evaluate( el => ! el.classList.contains( 'is-neco-running' ) ) );
 t.check( 'M2 public mobile has no serious accessibility violations', await accessibility( reducedPage ), [] );
 await reduced.close();

 // Real REST requests with client cookies and a nonce tied to that session.
 clientId = wp( 'user', 'create', `neco_m2_client_e2e_${ Date.now() }`, 'm2-client@example.test', '--role=neco_client_editor', '--porcelain' );
 const clientPage = wp( 'post', 'create', '--post_type=page', '--post_status=publish', '--post_title=Client fixture', '--porcelain' );
 cleanup.push( clientPage );
 wpEval( `wp_update_post(array('ID'=>${ clientPage },'post_content'=>'<!-- wp:paragraph --><p>Original</p><!-- /wp:paragraph -->'));update_post_meta(${ clientPage },'_neco_client_editable',true);` );
 const session = JSON.parse( wpEval( `$id=${ clientId };$exp=time()+3600;$token=WP_Session_Tokens::get_instance($id)->create($exp);$cookie=wp_generate_auth_cookie($id,$exp,'logged_in',$token);$_COOKIE[LOGGED_IN_COOKIE]=$cookie;wp_set_current_user($id);echo wp_json_encode(array('cookies'=>array(array('name'=>LOGGED_IN_COOKIE,'value'=>$cookie,'path'=>'/'),array('name'=>AUTH_COOKIE,'value'=>wp_generate_auth_cookie($id,$exp,'auth',$token),'path'=>ADMIN_COOKIE_PATH)),'nonce'=>wp_create_nonce('wp_rest')));` ) );
 const client = await browser.newContext();
 await client.addCookies( session.cookies.map( cookie => ( { ...cookie, domain: new URL( BASE ).hostname } ) ) );
 const update = data => client.request.post( `${ BASE }/wp-json/wp/v2/pages/${ clientPage }`, { headers: { 'X-WP-Nonce': session.nonce }, data } );
 const good = await update( { content: '<!-- wp:paragraph --><p>Edited text</p><!-- /wp:paragraph -->', meta: { _neco_client_editable: true, _neco_page_css_history: [] } } );
 t.check( 'client can save text with unchanged protected metadata', good.status(), 200 );
 const bad = await update( { content: '<!-- wp:paragraph --><p><span style="color:red">Edited text</span></p><!-- /wp:paragraph -->' } );
 t.check( 'client REST save rejects style changes', bad.status(), 403 );
 const flag = await update( { meta: { _neco_client_editable: false } } );
 t.check( 'client REST save cannot change its permission', flag.status(), 403 );
 t.ok( 'refused client save preserves the text', wpEval( `echo get_post(${ clientPage })->post_content;` ).includes( '<p>Edited text</p>' ) );
 const clientEditor = await client.newPage();
 await openEditor( clientEditor, `${ BASE }/wp-admin/post.php?post=${ clientPage }&action=edit` );
 t.check( 'client editor starts with easy UI mode', await clientEditor.evaluate( () => window.necoEditor.defaultUiMode ), 'easy' );
 await clientEditor.waitForFunction( () => document.body.classList.contains( 'neco-ui-easy' ) );
 t.ok( 'client easy UI class is applied on opening', true );
 t.check( 'client editor is content-only', await clientEditor.evaluate( () => window.wp.data.select( 'core/block-editor' ).getSettings().templateLock ), 'contentOnly' );
 const clientInput = clientEditor.frameLocator( 'iframe[name="editor-canvas"]' ).locator( 'p[contenteditable="true"]' ).first();
 await clientInput.fill( 'Saved through the client editor' );
 await clientEditor.waitForFunction( () => window.wp.data.select( 'core/editor' ).getEditedPostContent().includes( 'Saved through the client editor' ) );
 await clientEditor.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );
 await clientEditor.waitForFunction( () => ! window.wp.data.select( 'core/editor' ).isSavingPost() && ! window.wp.data.select( 'core/editor' ).isEditedPostDirty(), null, { timeout: 20000 } );
 t.ok( 'client can save through the content-only editor', wpEval( `echo get_post(${ clientPage })->post_content;` ).includes( 'Saved through the client editor' ) );
 await client.close();
 t.check( 'M2 editor has no JavaScript errors', errors, [] );
 await context.close();
} catch ( error ) {
 t.ok( `suite completed: ${ error.message }`, false );
 throw error;
} finally {
 for ( const id of cleanup ) { try { wp( 'post', 'delete', id, '--force' ); } catch {} }
 if ( clientId ) { try { wp( 'user', 'delete', clientId, '--yes' ); } catch {} }
 await browser.close();
 wpEval(`$state=unserialize(base64_decode('${modulesBefore}'));if($state===null)delete_option('neco_modules');else update_option('neco_modules',$state);`);
 t.done();
}
