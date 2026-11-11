'use strict';
const { chromium } = require('@playwright/test');
const JSZip = require('jszip');
const fs = require('node:fs/promises');
(async () => {
    const zip = await JSZip.loadAsync(await fs.readFile('dist/tablexcel-1.0.0.zip'));
    const sources = { model: await zip.file('tablexcel/assets/model.js').async('string'), editor: await zip.file('tablexcel/assets/editor.js').async('string') };
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
        const page = await browser.newPage();
        await page.goto('http://127.0.0.1:9400/wp-admin/post-new.php', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.wp && wp.blocks.getBlockType('tablexcel/table'));
        const fixture = await page.evaluate(({ model, editor }) => {
            const legacyGlobal = {};
            new Function('globalThis', model)(legacyGlobal);
            const M = legacyGlobal.TablexcelModel;
            let settings;
            const legacyWindow = { wp: { ...wp, blocks: { ...wp.blocks, registerBlockType: (name, value) => { settings = { ...value, name }; } } }, TablexcelModel: M };
            new Function('window', editor)(legacyWindow);
            let data = M.create(3, 3);
            data = M.patch(data, { r0: 0, c0: 0, r1: 0, c1: 2 }, { text: '1.0.0で作成した見出し', bold: true, bg: '#087f70', color: '#ffffff', align: 'center' });
            data = M.merge(data, { r0: 1, c0: 0, r1: 2, c1: 1 });
            data = M.patch(data, { r0: 1, c0: 0, r1: 1, c1: 0 }, { text: '結合セル\n既存の内容', bg: '#d7f1e8' });
            const attributes = { data, headerRow: true, caption: '旧版との互換性テスト' };
            const html = wp.blocks.getSaveContent(settings, attributes);
            return '<!-- wp:tablexcel/table ' + JSON.stringify(attributes) + ' -->\n' + html + '\n<!-- /wp:tablexcel/table -->';
        }, sources);
        await fs.mkdir('tests/fixtures', { recursive: true });
        await fs.writeFile('tests/fixtures/tablexcel-1.0.0.html', fixture);
        console.log('Wrote original 1.0.0 block fixture, ' + Buffer.byteLength(fixture) + ' bytes');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
