'use strict';
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.TABLEXCEL_URL || 'http://127.0.0.1:9400';

(async () => {
    const directory = 'test-results/' + new URL(base).port;
    fs.mkdirSync(directory, { recursive: true });
    const browser = await chromium.launch({ channel: process.env.TABLEXCEL_BROWSER || 'chrome', headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 1150 } });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
        await page.goto(base + '/wp-admin/post-new.php', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => window.wp && wp.blocks.getBlockType('tablexcel/table'));
        await page.evaluate(() => {
            wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false);
            wp.data.dispatch('core/edit-post').closeGeneralSidebar();
            wp.data.dispatch('core/editor').editPost({ title: 'Tablexcel 入力・サイズ確認' });
            wp.data.dispatch('core/block-editor').resetBlocks([wp.blocks.createBlock('tablexcel/table')]);
        });
        const canvas = page.frameLocator('iframe[name="editor-canvas"]');
        const editor = canvas.locator('.tx-editor');
        const input = canvas.locator('.tx-cell-input');
        const grid = canvas.locator('.tx-grid-scroll');
        const cell = (r, c) => canvas.locator('[data-tx-cell][data-row="' + r + '"][data-col="' + c + '"]');
        const data = () => page.evaluate(() => wp.data.select('core/block-editor').getBlocks()[0].attributes.data);
        const address = () => editor.locator('.tx-address').textContent();
        await expect(editor).toBeVisible();
        await page.evaluate(() => {
            wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false);
            wp.data.dispatch('core/edit-post').closeGeneralSidebar();
        });
        await cell(0, 0).click();
        await expect(input).toBeFocused();
        const cdp = await page.context().newCDPSession(page);
        await input.evaluate(el => {
            const doc = el.ownerDocument;
            doc.defaultView.txInputIdentity = el; doc.defaultView.txImeEvents = [];
            for (const type of ['compositionstart', 'compositionupdate', 'compositionend', 'blur']) el.addEventListener(type, e => doc.defaultView.txImeEvents.push({ type, data: e.data }));
        });
        for (const text of ['に', 'にほん', '日本']) {
            await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
            await expect(input).toHaveValue(text);
            assert.ok(await input.evaluate(el => el === el.ownerDocument.defaultView.txInputIdentity && el === el.ownerDocument.activeElement));
            assert.equal(await input.evaluate(el => el.ownerDocument.defaultView.txImeEvents.filter(e => e.type === 'compositionend' || e.type === 'blur').length), 0);
            assert.equal((await data()).cells?.[0]?.[0]?.text || '', '');
        }
        await page.keyboard.press('ArrowDown');
        assert.equal(await address(), 'A1');
        await cdp.send('Input.insertText', { text: '日本' });
        assert.equal((await data()).cells[0][0].text, '日本');
        assert.equal(await input.evaluate(el => el.ownerDocument.defaultView.txImeEvents.filter(e => e.type === 'compositionend').length), 1);
        console.log('PASS first-character native IME composition stays focused and uncommitted until conversion ends');

        for (const [key, expected] of [['ArrowRight', 'B1'], ['ArrowDown', 'B2'], ['ArrowLeft', 'A2'], ['ArrowUp', 'A1']]) {
            await page.keyboard.press(key); assert.equal(await address(), expected); await expect(input).toBeFocused();
        }
        await page.keyboard.press('ArrowRight');
        await page.keyboard.type('entry'); await page.keyboard.press('ArrowDown');
        assert.equal((await data()).cells[0][1].text, 'entry'); assert.equal(await address(), 'B2');
        await cell(1, 1).dblclick();
        await input.fill('既存文字'); await input.press('Control+ArrowLeft');
        assert.equal(await address(), 'B2');
        assert.ok(await input.evaluate(el => el.selectionStart < el.value.length));
        await input.press('ArrowLeft'); assert.equal(await address(), 'A2');
        assert.equal((await data()).cells[1][1].text, '既存文字');
        console.log('PASS four-way cell movement after direct entry or double-click editing, and Ctrl+arrow text cursor movement');

        await cell(0, 0).click();
        await cdp.send('Input.imeSetComposition', { text: 'けんしょう', selectionStart: 5, selectionEnd: 5 });
        await cell(0, 1).click();
        assert.equal((await data()).cells[0][0].text, 'けんしょう');
        assert.equal((await data()).cells[0][1].text, 'entry');
        assert.equal(await address(), 'B1');
        console.log('PASS leaving an active IME composition commits only the original cell');

        await cell(0, 2).dblclick();
        await input.evaluate(el => { el.ownerDocument.defaultView.txImeEvents = []; });
        for (const text of ['か', 'かんじ', '漢字']) {
            await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
            await expect(input).toHaveValue(text);
            assert.equal(await input.evaluate(el => el.ownerDocument.defaultView.txImeEvents.filter(e => e.type === 'compositionend' || e.type === 'blur').length), 0);
        }
        await cdp.send('Input.insertText', { text: '漢字' });
        await input.press('Tab');
        assert.equal((await data()).cells[0][2].text, '漢字'); assert.equal(await address(), 'D1');
        const formula = editor.getByLabel('アクティブセルの内容', { exact: true });
        await formula.focus();
        await formula.evaluate(el => {
            el.ownerDocument.defaultView.txFormulaEndCount = 0;
            el.addEventListener('compositionend', () => el.ownerDocument.defaultView.txFormulaEndCount++);
        });
        for (const text of ['へ', 'へんかん', '変換']) {
            await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
            await expect(formula).toHaveValue(text);
            assert.equal(await formula.evaluate(el => el.ownerDocument.defaultView.txFormulaEndCount), 0);
        }
        await cdp.send('Input.insertText', { text: '変換' }); await formula.press('Enter');
        assert.equal((await data()).cells[0][3].text, '変換'); await expect(input).toBeFocused();
        await cell(1, 3).dblclick();
        await input.fill('行1'); await input.press('Alt+Enter'); await page.keyboard.type('line2');
        await input.press('Tab');
        assert.equal((await data()).cells[1][3].text, '行1\nline2');
        console.log('PASS Japanese conversion after double-click and in formula field, and Alt+Enter line breaks');

        await page.evaluate(() => {
            let value = TablexcelModel.create(3, 3);
            value = TablexcelModel.merge(value, { r0: 0, c0: 0, r1: 1, c1: 1 });
            wp.data.dispatch('core/block-editor').resetBlocks([wp.blocks.createBlock('tablexcel/table', { data: value })]);
        });
        await cell(0, 0).click();
        for (const [key, expected] of [['ArrowRight', 'C1'], ['ArrowDown', 'C2'], ['ArrowLeft', 'A1:B2'], ['ArrowDown', 'A3'], ['ArrowRight', 'B3'], ['ArrowUp', 'A1:B2'], ['ArrowLeft', 'A1:B2'], ['ArrowUp', 'A1:B2']]) {
            await page.keyboard.press(key); assert.equal(await address(), expected);
        }
        await page.keyboard.press('Tab'); assert.equal(await address(), 'C1');
        await page.keyboard.press('Shift+Tab'); assert.equal(await address(), 'A1:B2');
        console.log('PASS arrow and Tab movement around merged cells and table edges');

        await page.evaluate(() => {
            const value = TablexcelModel.create(2, 2); value.widths = [70, 90];
            value.cells[0][0].text = '小さい表'; value.cells[0][1].text = '2列';
            wp.data.dispatch('core/block-editor').resetBlocks([wp.blocks.createBlock('tablexcel/table', { data: value })]);
        });
        const editorWidth = await editor.evaluate(el => ({ block: el.getBoundingClientRect().width, table: el.querySelector('table').getBoundingClientRect().width }));
        assert.ok(Math.abs(editorWidth.block - editorWidth.table - 2) <= 1, JSON.stringify(editorWidth));
        const handle = canvas.locator('.tx-resize-col').first();
        let rect = await handle.boundingBox();
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2); await page.mouse.down();
        const feedback = canvas.locator('.tx-resize-feedback');
        await expect(feedback).toHaveText('A列の幅: 70 px');
        await page.mouse.move(rect.x + rect.width / 2 + 25, rect.y + rect.height / 2, { steps: 8 });
        await expect(feedback).toHaveText('A列の幅: 95 px');
        assert.equal((await data()).widths[0], 70);
        await page.mouse.up();
        assert.equal((await data()).widths[0], 95); await expect(feedback).toHaveCount(0);
        rect = await canvas.locator('.tx-resize-row').first().boundingBox();
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2); await page.mouse.down();
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2 + 31, { steps: 8 });
        await expect(feedback).toHaveText('1行目の高さ: 75 px');
        await page.mouse.up();
        assert.equal((await data()).heights[0], 75); await expect(feedback).toHaveCount(0);
        await page.screenshot({ path: directory + '/small-editor.png', fullPage: true });
        console.log('PASS small editor width and live pixel feedback during column/row drag');

        const post = await page.evaluate(async () => {
            const small = wp.data.select('core/block-editor').getBlocks()[0];
            const largeData = TablexcelModel.create(2, 2); largeData.widths = [400, 400]; largeData.cells[0][0].text = '横スクロール確認';
            wp.data.dispatch('core/block-editor').resetBlocks([small, wp.blocks.createBlock('tablexcel/table', { data: largeData })]);
            wp.data.dispatch('core/editor').editPost({ status: 'publish' });
            await wp.data.dispatch('core/editor').savePost();
            if (wp.data.select('core/editor').didPostSaveRequestFail()) throw new Error('Save failed');
            return { id: wp.data.select('core/editor').getCurrentPostId(), link: wp.data.select('core/editor').getPermalink() };
        });
        const front = await browser.newPage({ viewport: { width: 1200, height: 1000 } });
        await front.goto(post.link, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await expect(front.locator('.tx-table-block')).toHaveCount(2);
        const small = await front.locator('.tx-table-block').first().evaluate(el => ({ block: el.getBoundingClientRect().width, scroll: el.querySelector('.tx-table-scroll').clientWidth, table: el.querySelector('table').getBoundingClientRect().width, parent: el.parentElement.clientWidth }));
        assert.ok(small.block < small.parent - 50, JSON.stringify(small));
        assert.ok(Math.abs(small.block - small.table - 2) <= 1, JSON.stringify(small));
        assert.ok(Math.abs(small.scroll - small.table) <= 1, JSON.stringify(small));
        await front.setViewportSize({ width: 390, height: 844 });
        const mobile = await front.evaluate(() => {
            const wrapper = document.querySelectorAll('.tx-table-scroll')[1]; wrapper.scrollLeft = 100;
            return { page: document.documentElement.scrollWidth, viewport: innerWidth, wrapper: wrapper.clientWidth, table: wrapper.scrollWidth, moved: wrapper.scrollLeft };
        });
        assert.ok(mobile.page <= mobile.viewport + 1, JSON.stringify(mobile));
        assert.ok(mobile.table > mobile.wrapper && mobile.moved > 0, JSON.stringify(mobile));
        await front.screenshot({ path: directory + '/small-and-large-mobile.png', fullPage: true });
        assert.deepEqual(errors, []);
        const pluginVersion = JSON.parse(fs.readFileSync('tablexcel/block.json', 'utf8')).version;
        fs.writeFileSync(directory + '/interaction-result.json', JSON.stringify({ pluginVersion, editorWidth, small, mobile, errors }, null, 2));
        console.log('PASS small public table fits its block and large mobile table scrolls without widening the page');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
