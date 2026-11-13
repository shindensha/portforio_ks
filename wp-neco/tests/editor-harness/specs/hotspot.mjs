// ホットスポット: placing markers by click (placement mode, Alt + click, double-click),
// dragging them, keyboard moves and removal.
import { open, blocks, check, IMAGE } from '../lib.mjs';

const { browser, page, errors } = await open( [ [ 'neco/hotspot', { mediaUrl: IMAGE } ] ] );
const spots = async () => ( await blocks( page ) )[ 0 ].attributes.spots;
const img = page.locator( '.neco-hotspot__image' );
await img.click();
const box = await img.boundingBox();
const at = ( x, y ) => [ box.x + box.width * x, box.y + box.height * y ];
const near = ( a, b ) => Math.abs( a - b ) <= 1.5;

// 1) Placement mode from the block toolbar, then a plain click.
await page.getByRole( 'button', { name: 'マーカーを置く' } ).first().click();
await page.mouse.click( ...at( 0.2, 0.3 ) );
let s = await spots();
check( 'placement mode: click adds a marker where clicked', s.length === 1 && near( s[ 0 ].x, 20 ) && near( s[ 0 ].y, 30 ), JSON.stringify( s ) );
await page.mouse.click( ...at( 0.8, 0.7 ) );
s = await spots();
check( 'placement mode: second click adds marker 2', s.length === 2 && near( s[ 1 ].x, 80 ) && near( s[ 1 ].y, 70 ), JSON.stringify( s ) );
await page.getByRole( 'button', { name: '配置を終える' } ).first().click();
await page.mouse.click( ...at( 0.5, 0.5 ) );
check( 'placement off: a plain click adds nothing', ( await spots() ).length === 2 );

// 2) Alt + click and double-click.
await page.keyboard.down( 'Alt' );
await page.mouse.click( ...at( 0.4, 0.6 ) );
await page.keyboard.up( 'Alt' );
s = await spots();
check( 'Alt + click adds a marker', s.length === 3 && near( s[ 2 ].x, 40 ) && near( s[ 2 ].y, 60 ), JSON.stringify( s ) );
await page.mouse.dblclick( ...at( 0.1, 0.9 ) );
s = await spots();
check( 'double-click adds a marker', s.length >= 4 && near( s[ s.length - 1 ].x, 10 ) && near( s[ s.length - 1 ].y, 90 ), JSON.stringify( s ) );

// 3) Drag marker 1 to a new place (not only the centre).
const handle = page.locator( '.neco-hotspot__handle' ).first();
const hb = await handle.boundingBox();
await page.mouse.move( hb.x + hb.width / 2, hb.y + hb.height / 2 );
await page.mouse.down();
await page.mouse.move( ...at( 0.45, 0.4 ), { steps: 8 } );
await page.mouse.move( ...at( 0.65, 0.25 ), { steps: 8 } );
await page.mouse.up();
s = await spots();
check( 'drag moves marker 1', near( s[ 0 ].x, 65 ) && near( s[ 0 ].y, 25 ), JSON.stringify( s[ 0 ] ) );
check( 'dragging does not add markers', s.length >= 4 && s.length <= 5, String( s.length ) );
const count = s.length;

// 4) Keyboard: arrows move the focused marker, Delete removes it.
await handle.focus();
await page.keyboard.press( 'ArrowRight' );
await page.keyboard.press( 'Shift+ArrowDown' );
s = await spots();
check( 'arrow keys move the marker (1 % / Shift 5 %)', near( s[ 0 ].x, 66 ) && near( s[ 0 ].y, 30 ), JSON.stringify( s[ 0 ] ) );
await handle.focus();
await page.keyboard.press( 'Delete' );
check( 'Delete removes the focused marker', ( await spots() ).length === count - 1 );

// 5) Saved markup carries the positions.
const html = await page.evaluate( () => window.harness.serialize( window.harness.select( 'core/block-editor' ).getBlocks() ) );
const m = /--x:\s*([\d.]+)%;\s*--y:\s*([\d.]+)%/.exec( html.slice( html.indexOf( '<ol' ) ) );
check( 'saved markup has marker positions', m && near( Number( m[ 1 ] ), 80 ) && near( Number( m[ 2 ] ), 70 ), html.slice( html.indexOf( '<ol' ), html.indexOf( '<ol' ) + 200 ) );
check( 'no editor errors', errors.length === 0, errors.join( ' | ' ) );
await browser.close();
