'use strict';
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.TABLEXCEL_URL || 'http://127.0.0.1:9400';

(async () => {
    const resultDir = 'test-results/' + new URL(base).port;
    fs.mkdirSync(resultDir, { recursive: true });
    const browser = await chromium.launch({ channel: process.env.TABLEXCEL_BROWSER || 'chrome', headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 1440, height: 1150 } });
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
        await page.goto(base + '/wp-admin/post-new.php', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => window.wp && wp.data.select('core/editor') && wp.blocks.getBlockType('tablexcel/table'));
        await page.evaluate(() => {
            wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false);
            wp.data.dispatch('core/edit-post').closeGeneralSidebar();
            wp.data.dispatch('core/editor').editPost({ title: 'Tablexcel 動作確認' });
            wp.data.dispatch('core/block-editor').resetBlocks([wp.blocks.createBlock('tablexcel/table')]);
        });
        const canvas = page.frameLocator('iframe[name="editor-canvas"]');
        const editor = canvas.locator('.tx-editor');
        await expect(editor).toBeVisible();
        const legacyFixture = fs.readFileSync('tests/fixtures/tablexcel-1.0.0.html', 'utf8');
        await page.evaluate(fixture => {
            const parsed = wp.blocks.parse(fixture);
            if (!parsed[0].isValid) throw new Error('1.0.0 content no longer validates');
            if (wp.blocks.getSaveContent('tablexcel/table', parsed[0].attributes).trim() !== parsed[0].originalContent.trim()) throw new Error('1.0.0 markup changed');
            wp.data.dispatch('core/block-editor').resetBlocks(parsed);
        }, legacyFixture);
        await expect(editor.locator('[data-row="1"][data-col="0"]')).toHaveAttribute('rowspan', '2');
        const legacyPostId = await page.evaluate(async () => {
            await wp.data.dispatch('core/editor').savePost();
            return wp.data.select('core/editor').getCurrentPostId();
        });
        await page.goto(base + '/wp-admin/post.php?post=' + legacyPostId + '&action=edit', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await expect(editor).toBeVisible();
        await page.evaluate(() => {
            wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false);
            wp.data.dispatch('core/edit-post').closeGeneralSidebar();
        });
        await expect(canvas.locator('.block-editor-warning')).toHaveCount(0);
        console.log('PASS original 1.0.0 saved table opens and saves without migration or validation errors');
        await page.evaluate(() => wp.data.dispatch('core/block-editor').resetBlocks([wp.blocks.createBlock('tablexcel/table')]));
        const grid = canvas.locator('.tx-grid-scroll');
        const cell = (r, c) => canvas.locator('[data-tx-cell][data-row="' + r + '"][data-col="' + c + '"]');
        const attributes = () => page.evaluate(() => wp.data.select('core/block-editor').getBlocks().find(x => x.name === 'tablexcel/table').attributes);
        const drag = async (from, to) => {
            const a = await from.boundingBox(), b = await to.boundingBox();
            assert.ok(a && b);
            await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
            await page.mouse.down();
            await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
            await page.mouse.up();
        };
        const setColor = async (label, color) => {
            await editor.getByLabel(label, { exact: true }).evaluate((input, value) => {
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
            }, color);
        };
        const paste = async text => {
            await grid.focus();
            await grid.evaluate((el, value) => {
                const clipboard = new DataTransfer(); clipboard.setData('text/plain', value);
                el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }));
            }, text);
        };
        await cell(0, 0).click();
        await editor.getByLabel('アクティブセルの内容').fill('機能比較');
        await cell(0, 1).dblclick();
        await expect(canvas.locator('.tx-cell-input')).toBeVisible();
        await canvas.locator('.tx-cell-input').fill('標準プラン');
        await canvas.locator('.tx-cell-input').press('Enter');
        assert.equal((await attributes()).data.cells[0][1].text, '標準プラン');
        console.log('PASS cell editing and double-click');

        await drag(cell(1, 0), cell(2, 2));
        await expect(editor.locator('.tx-cell.is-selected')).toHaveCount(6);
        await setColor('背景色', '#d7f1e8');
        await setColor('文字色', '#124c3c');
        let data = (await attributes()).data;
        assert.equal(data.cells[1][0].bg, '#d7f1e8'); assert.equal(data.cells[2][2].color, '#124c3c');
        assert.equal(data.cells[0][0].bg, '');
        console.log('PASS drag selection and bulk colors');

        const fontSize = editor.getByLabel('フォントサイズ', { exact: true });
        await fontSize.fill(''); await fontSize.pressSequentially('24'); await fontSize.press('Enter');
        await editor.getByRole('button', { name: '斜字', exact: true }).click();
        data = (await attributes()).data;
        for (let r = 1; r <= 2; r++) for (let c = 0; c <= 2; c++) {
            assert.equal(data.cells[r][c].fontSize, 24); assert.equal(data.cells[r][c].italic, true);
        }
        assert.equal(data.cells[0][0].fontSize, 0); assert.equal(data.cells[0][0].italic, false);
        await grid.focus(); await grid.press('Control+i');
        assert.equal((await attributes()).data.cells[2][2].italic, false);
        await grid.press('Control+i');
        await page.evaluate(() => {
            const block = wp.data.select('core/block-editor').getBlocks().find(x => x.name === 'tablexcel/table');
            wp.data.dispatch('core/block-editor').updateBlockAttributes(block.clientId, { data: TablexcelModel.resize(block.attributes.data, 'row', 1, 120) });
        });
        const offsets = [];
        for (const [label, value] of [['上揃え', 'top'], ['上下中央揃え', 'middle'], ['下揃え', 'bottom']]) {
            await editor.getByRole('button', { name: label, exact: true }).click();
            data = (await attributes()).data;
            assert.equal(data.cells[1][0].vAlign, value); assert.equal(data.cells[2][2].vAlign, value);
            await expect(cell(1, 0)).toHaveCSS('vertical-align', value);
            offsets.push(await cell(1, 0).evaluate(td => td.querySelector('.tx-cell-value').getBoundingClientRect().top - td.getBoundingClientRect().top));
        }
        assert.ok(offsets[0] < offsets[1] && offsets[1] < offsets[2], JSON.stringify(offsets));
        console.log('PASS bulk font size, italic, Ctrl+I and all three visible vertical positions');

        await cell(2, 2).click(); await fontSize.fill('18'); await fontSize.press('Enter');
        await cell(1, 0).click(); await cell(2, 2).click({ modifiers: ['Shift'] });
        await expect(fontSize).toHaveValue(''); await expect(fontSize).toHaveAttribute('placeholder', '混在');
        await fontSize.focus(); await grid.focus();
        assert.equal((await attributes()).data.cells[1][0].fontSize, 24);
        assert.equal((await attributes()).data.cells[2][2].fontSize, 18);
        await fontSize.fill('24'); await fontSize.press('Enter');
        await cell(3, 3).click();
        await fontSize.fill('16'); await fontSize.press('Enter');
        await fontSize.fill(''); await fontSize.press('Enter');
        assert.equal((await attributes()).data.cells[3][3].fontSize, 0);
        await cell(1, 0).click(); await cell(2, 2).click({ modifiers: ['Shift'] });
        console.log('PASS mixed font sizes and reset to inherited default');

        await editor.getByRole('button', { name: 'セルを結合', exact: true }).click();
        data = (await attributes()).data;
        assert.equal(data.cells[1][0].rowspan, 2); assert.equal(data.cells[1][0].colspan, 3);
        await expect(cell(1, 0)).toHaveAttribute('rowspan', '2');
        await editor.getByRole('button', { name: '結合を解除', exact: true }).click();
        assert.equal((await attributes()).data.cells[2][2].bg, '#d7f1e8');
        assert.equal((await attributes()).data.cells[2][2].fontSize, 24);
        assert.equal((await attributes()).data.cells[2][2].italic, true);
        assert.equal((await attributes()).data.cells[2][2].vAlign, 'bottom');
        console.log('PASS merge and split');

        await cell(0, 0).click();
        await cell(1, 1).click({ modifiers: ['Shift'] });
        await expect(editor.locator('.tx-cell.is-selected')).toHaveCount(4);
        await grid.press('Shift+ArrowRight');
        await expect(editor.locator('.tx-cell.is-selected')).toHaveCount(6);
        console.log('PASS Shift+click and Shift+arrow');

        await cell(3, 0).click();
        await paste('担当\t進捗\t備考\n日本語\t完了\t"複数行\nテキスト"\n追加行\t確認済み\tOK');
        data = (await attributes()).data;
        assert.equal(data.cells.length, 6); assert.equal(data.cells[4][2].text, '複数行\nテキスト');
        await cell(3, 0).click(); await cell(3, 2).click({ modifiers: ['Shift'] });
        await paste('一括入力');
        assert.equal((await attributes()).data.cells[3][2].text, '一括入力');
        console.log('PASS Excel TSV paste, auto-growth, and range fill');

        const copied = await grid.evaluate(el => {
            const clipboard = new DataTransfer();
            el.dispatchEvent(new ClipboardEvent('copy', { clipboardData: clipboard, bubbles: true, cancelable: true }));
            return clipboard.getData('text/plain');
        });
        assert.equal(copied, '一括入力\t一括入力\t一括入力');
        await cell(4, 3).dblclick();
        await canvas.locator('.tx-cell-input').fill('取り消し対象');
        await canvas.locator('.tx-cell-input').press('Escape');
        assert.equal((await attributes()).data.cells[4][3].text, '');
        console.log('PASS range copy and Escape cancellation');

        const beforeLimit = await attributes();
        await paste(Array(202).fill('x').join('\n'));
        await expect(editor.getByRole('alert')).toBeVisible();
        assert.deepEqual(await attributes(), beforeLimit);
        console.log('PASS oversized paste preserves existing data');

        const colHandle = canvas.locator('.tx-resize-col').first();
        let bb = await colHandle.boundingBox();
        await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
        await page.mouse.move(bb.x + bb.width / 2 + 72, bb.y + bb.height / 2, { steps: 10 }); await page.mouse.up();
        assert.equal((await attributes()).data.widths[0], 232);
        const rowHandle = canvas.locator('.tx-resize-row').first();
        bb = await rowHandle.boundingBox();
        await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down();
        await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 + 32, { steps: 10 }); await page.mouse.up();
        assert.equal((await attributes()).data.heights[0], 76);
        await colHandle.focus(); await colHandle.press('ArrowRight');
        assert.equal((await attributes()).data.widths[0], 240);
        console.log('PASS column and row drag resizing and keyboard resizing');

        await cell(2, 0).click();
        await editor.getByRole('button', { name: '下に行', exact: true }).click();
        assert.equal((await attributes()).data.cells.length, 7);
        await cell(3, 0).click();
        await editor.getByRole('button', { name: '選択行を削除', exact: true }).click();
        assert.equal((await attributes()).data.cells.length, 6);
        console.log('PASS insert and delete rows');

        await cell(0, 0).click(); await cell(0, 3).click({ modifiers: ['Shift'] });
        await setColor('背景色', '#087f70'); await setColor('文字色', '#ffffff');
        await editor.getByRole('button', { name: '太字', exact: true }).click();
        await cell(1, 0).click(); await cell(1, 1).click({ modifiers: ['Shift'] });
        await editor.getByRole('button', { name: 'セルを結合', exact: true }).click();
        await editor.getByLabel('アクティブセルの内容').fill('セルの結合・配色をまとめて編集');
        await cell(5, 3).click();
        await editor.getByLabel('アクティブセルの内容').fill('<img src=x onerror=alert(1)>');
        await editor.getByLabel('キャプション', { exact: true }).fill('Tablexcel — テーブル部分だけ横にスクロールできます');
        await page.screenshot({ path: resultDir + '/editor-desktop.png', fullPage: true });

        const expected = await attributes();
        const post = await page.evaluate(async () => {
            wp.data.dispatch('core/editor').editPost({ status: 'publish' });
            await wp.data.dispatch('core/editor').savePost();
            const selector = wp.data.select('core/editor');
            if (selector.didPostSaveRequestFail()) throw new Error('WordPress rejected save');
            return { id: selector.getCurrentPostId(), link: selector.getPermalink() };
        });
        await page.goto(base + '/wp-admin/post.php?post=' + post.id + '&action=edit', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await expect(canvas.locator('.tx-editor')).toBeVisible();
        await page.evaluate(() => wp.data.dispatch('core/preferences').set('core/edit-post', 'welcomeGuide', false));
        assert.deepEqual(await attributes(), expected);
        await expect(canvas.locator('.block-editor-warning')).toHaveCount(0);
        console.log('PASS WordPress save/reload without block validation errors');

        const imported = await page.evaluate(() => {
            const source = wp.blocks.createBlock('core/table', { head: [{ cells: [{ content: '<strong>見出し</strong>', tag: 'th' }] }],
                body: [{ cells: [{ content: 'A<br>B &amp; C', tag: 'td' }] }], caption: '説明' });
            const result = wp.blocks.switchToBlockType(source, 'tablexcel/table');
            if (!result || !result[0]) throw new Error('Transform missing');
            const serialized = wp.blocks.serialize(result);
            const parsed = wp.blocks.parse(serialized);
            return { attributes: result[0].attributes, valid: parsed[0].isValid };
        });
        assert.equal(imported.attributes.data.cells[0][0].text, '見出し');
        assert.equal(imported.attributes.data.cells[1][0].text, 'A\nB & C');
        assert.equal(imported.attributes.headerRow, true);
        assert.equal(imported.valid, true);
        console.log('PASS standard WordPress table conversion');

        const front = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
        await front.goto(post.link, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await expect(front.locator('.tx-table')).toBeVisible();
        const layout = await front.evaluate(() => {
            const scroll = document.querySelector('.tx-table-scroll');
            scroll.scrollLeft = 100;
            return { viewport: innerWidth, page: document.documentElement.scrollWidth, wrapper: scroll.clientWidth, table: scroll.scrollWidth, moved: scroll.scrollLeft };
        });
        assert.ok(layout.page <= layout.viewport + 1, JSON.stringify(layout));
        assert.ok(layout.table > layout.wrapper, JSON.stringify(layout));
        assert.ok(layout.moved > 0, JSON.stringify(layout));
        await expect(front.locator('.tx-table img')).toHaveCount(0);
        await expect(front.locator('.tx-table td[colspan="2"]')).toHaveCount(1);
        const styledCell = front.locator('.tx-table td[colspan="2"]');
        await expect(styledCell).toHaveCSS('font-size', '24px');
        await expect(styledCell).toHaveCSS('font-style', 'italic');
        await expect(styledCell).toHaveCSS('vertical-align', 'bottom');
        await front.screenshot({ path: resultDir + '/frontend-mobile.png', fullPage: true });
        console.log('PASS mobile table scroll containment and escaped text', JSON.stringify(layout));
        assert.deepEqual(errors, []);
        console.log('PASS no browser errors');
        const version = await front.locator('meta[name="generator"]').first().getAttribute('content');
        const pluginVersion = JSON.parse(fs.readFileSync('tablexcel/block.json', 'utf8')).version;
        fs.writeFileSync(resultDir + '/result.json', JSON.stringify({ pluginVersion, version, post, layout, checks: 17, errors }, null, 2));
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
