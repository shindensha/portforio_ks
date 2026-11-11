'use strict';
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const JSZip = require('jszip');

const resultDir = 'test-results/scroll';
const css = fs.readFileSync('tablexcel/assets/style.css', 'utf8');
const pluginVersion = JSON.parse(fs.readFileSync('tablexcel/block.json', 'utf8')).version;
const results = [];

function figure(widths = [320, 320, 320]) {
    const width = widths.reduce((sum, value) => sum + value, 0);
    const rows = Array.from({ length: 4 }, (_, r) => '<tr style="height:64px">' + widths.map((_, c) =>
        '<td>' + (c === 0 ? '左端' : c === widths.length - 1 ? '右端' : '中央') + ' ' + (r + 1) + '</td>').join('') + '</tr>').join('');
    return '<figure class="wp-block-tablexcel-table tx-table-block"><div class="tx-table-scroll" role="region" tabindex="0" aria-label="表">' +
        '<table class="tx-table" style="width:' + width + 'px;min-width:' + width + 'px"><colgroup>' +
        widths.map(w => '<col style="width:' + w + 'px">').join('') + '</colgroup><tbody>' + rows + '</tbody></table></div></figure>';
}
const contexts = {
    block: markup => markup,
    flex: markup => '<div style="display:flex"><div>' + markup + '</div></div>',
    grid: markup => '<div style="display:grid;grid-template-columns:1fr"><div>' + markup + '</div></div>',
    hiddenFlex: markup => '<div style="overflow:hidden;display:flex"><div>' + markup + '</div></div>',
    hiddenGrid: markup => '<div style="overflow:hidden;display:grid;grid-template-columns:1fr"><div>' + markup + '</div></div>',
    nested: markup => '<div style="overflow:hidden;display:grid;grid-template-columns:1fr"><div style="display:flex"><div>' + markup + '</div></div></div>',
    themeTable: markup => '<style>figure{overflow:hidden}table{display:block;max-width:100%}</style>' + markup
};
async function fixture(page, stylesheet, markup) {
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>' +
        'body{margin:0;padding:16px}*{box-sizing:border-box}' + stylesheet + '</style>' + markup);
}
async function layout(scroll, end) {
    return scroll.evaluate((el, position) => {
        if (position !== null) el.scrollLeft = position === 'end' ? el.scrollWidth : 0;
        const area = el.getBoundingClientRect(), table = el.querySelector('table').getBoundingClientRect();
        const row = el.querySelector('tr'), first = row.firstElementChild.getBoundingClientRect(), last = row.lastElementChild.getBoundingClientRect();
        return { viewport: innerWidth, page: document.documentElement.scrollWidth, pageX: scrollX,
            figureWidth: el.parentElement.getBoundingClientRect().width, tableWidth: table.width,
            client: el.clientWidth, total: el.scrollWidth, left: el.scrollLeft,
            areaLeft: area.left, areaRight: area.right, firstLeft: first.left, lastRight: last.right };
    }, end ?? null);
}
function contained(value) {
    assert.ok(value.page <= value.viewport + 1, JSON.stringify(value));
    assert.equal(value.pageX, 0);
    assert.ok(value.areaLeft >= -1 && value.areaRight <= value.viewport + 1, JSON.stringify(value));
}
async function checkEdges(scroll) {
    const start = await layout(scroll, 'start');
    contained(start);
    assert.ok(start.total > start.client + 1, JSON.stringify(start));
    assert.ok(start.firstLeft >= start.areaLeft - 1, JSON.stringify(start));
    const end = await layout(scroll, 'end');
    contained(end);
    assert.ok(Math.abs(end.left - (end.total - end.client)) <= 1, JSON.stringify(end));
    assert.ok(end.lastRight <= end.areaRight + 1, JSON.stringify(end));
    return end;
}
async function swipe(page, cdp, scroll, direction) {
    await scroll.scrollIntoViewIfNeeded();
    const area = await scroll.boundingBox();
    const left = area.x + 24, right = area.x + Math.min(area.width - 24, 300);
    const from = direction === 'right' ? right : left, to = direction === 'right' ? left : right;
    const y = area.y + Math.min(area.height / 2, 90);
    const point = x => [{ x, y, id: 1, radiusX: 3, radiusY: 3 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) });
    for (let step = 1; step <= 10; step++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(from + (to - from) * step / 10) });
        await page.waitForTimeout(20);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // Allow the browser's native touch scrolling and momentum to finish.
    await page.waitForTimeout(180);
}
async function checkTouch(page, scroll) {
    await layout(scroll, 'start');
    const cdp = await page.context().newCDPSession(page);
    try {
        await swipe(page, cdp, scroll, 'right');
        await expect.poll(() => scroll.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
        for (let attempt = 0; attempt < 10; attempt++) {
            const value = await layout(scroll);
            if (value.left >= value.total - value.client - 1) break;
            await swipe(page, cdp, scroll, 'right');
        }
        const end = await layout(scroll);
        contained(end);
        assert.ok(end.left >= end.total - end.client - 1, JSON.stringify(end));
        assert.ok(end.lastRight <= end.areaRight + 1, JSON.stringify(end));
        await swipe(page, cdp, scroll, 'left');
        await expect.poll(() => scroll.evaluate(el => el.scrollLeft)).toBeLessThan(end.left);
        contained(await layout(scroll));
        return end;
    } finally { await cdp.detach(); }
}

(async () => {
    fs.mkdirSync(resultDir, { recursive: true });
    const browser = await chromium.launch({ channel: process.env.TABLEXCEL_BROWSER || 'chrome', headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
        const previous = await JSZip.loadAsync(fs.readFileSync('dist/tablexcel-1.2.0.zip'));
        await fixture(page, await previous.file('tablexcel/assets/style.css').async('string'), contexts.hiddenGrid(figure()));
        const before = await layout(page.locator('.tx-table-scroll'), 'end');
        assert.ok(before.page <= before.viewport + 1, JSON.stringify(before));
        assert.equal(before.left, 0);
        assert.ok(before.areaRight > before.viewport && before.lastRight > before.viewport, JSON.stringify(before));
        await page.screenshot({ path: resultDir + '/before-mobile.png' });
        results.push({ test: '1.2.0 clipped table reproduced in hidden grid', ...before });
        console.log('PASS reproduced 1.2.0: page stays narrow, right side clipped, no scroll range');

        for (const width of [320, 390, 768]) {
            await page.setViewportSize({ width, height: 844 });
            for (const [name, wrap] of Object.entries(contexts)) {
                await fixture(page, css, wrap(figure()));
                const value = await checkEdges(page.locator('.tx-table-scroll'));
                results.push({ test: width + '/' + name, ...value });
                await fixture(page, css, wrap(figure([80, 100])));
                const small = await layout(page.locator('.tx-table-scroll'));
                contained(small);
                assert.ok(Math.abs(small.figureWidth - small.tableWidth - 2) < 2, JSON.stringify(small));
                assert.ok(small.total <= small.client + 1, JSON.stringify(small));
            }
        }
        console.log('PASS 21 large-table layouts: no page overflow and both edges reachable; 21 small-table layouts retain fitted width');
        await page.setViewportSize({ width: 390, height: 844 });
        await fixture(page, css, contexts.nested(figure()));
        results.push({ test: 'native touch in nested flex/grid', ...await checkTouch(page, page.locator('.tx-table-scroll')) });
        await layout(page.locator('.tx-table-scroll'), 'end');
        await page.screenshot({ path: resultDir + '/after-mobile.png' });
        console.log('PASS native touch swipes in both directions, right edge reached without moving page horizontally');

        await fixture(page, css, '<div class="unrelated" style="display:grid"><div>Unrelated content</div></div>' +
            '<style>.intentional{min-width:250px}</style><div class="intentional">' + figure([80, 100]) + '</div>');
        assert.equal(await page.locator('.unrelated > div').evaluate(el => getComputedStyle(el).minWidth), 'auto');
        assert.equal(await page.locator('.intentional').evaluate(el => getComputedStyle(el).minWidth), '250px');
        console.log('PASS unrelated elements and explicit theme minimum widths unchanged');

        // Optional integration: use actual block registration, saved HTML and enqueued CSS.
        if (process.env.TABLEXCEL_URL) {
            const base = process.env.TABLEXCEL_URL;
            const port = new URL(base).port;
            const editor = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
            await editor.goto(base + '/wp-admin/post-new.php', { waitUntil: 'domcontentloaded', timeout: 60000 });
            await editor.waitForFunction(() => window.wp && wp.blocks.getBlockType('tablexcel/table'));
            const post = await editor.evaluate(async () => {
                const large = TablexcelModel.create(4, 5), small = TablexcelModel.create(2, 2);
                large.widths = [240, 240, 240, 240, 240]; large.heights = [64, 64, 64, 64]; small.widths = [80, 100];
                large.cells.forEach((row, r) => row.forEach((cell, c) => { cell.text = c === 4 ? '右端 ' + (r + 1) : '列 ' + (c + 1); }));
                const shell = wp.blocks.createBlock('core/group', { className: 'tx-scroll-regression' }, [
                    wp.blocks.createBlock('core/group', {}, [wp.blocks.createBlock('tablexcel/table', { data: large })])
                ]);
                wp.data.dispatch('core/block-editor').resetBlocks([
                    wp.blocks.createBlock('core/html', { content: '<style>.tx-scroll-regression{display:grid;grid-template-columns:1fr;overflow:hidden}</style>' }),
                    shell, wp.blocks.createBlock('tablexcel/table', { data: small })
                ]);
                wp.data.dispatch('core/editor').editPost({ title: '横スクロールの回帰確認', status: 'publish' });
                await wp.data.dispatch('core/editor').savePost();
                const selector = wp.data.select('core/editor');
                if (selector.didPostSaveRequestFail()) throw new Error('WordPress rejected save');
                return { id: selector.getCurrentPostId(), link: selector.getPermalink() };
            });
            await page.goto(post.link, { waitUntil: 'domcontentloaded', timeout: 60000 });
            await expect(page.locator('.tx-table-scroll')).toHaveCount(2);
            const large = page.locator('.tx-table-scroll').first(), small = page.locator('.tx-table-scroll').last();
            results.push({ test: 'WordPress ' + port + ' edges', ...await checkEdges(large) });
            results.push({ test: 'WordPress ' + port + ' native touch', ...await checkTouch(page, large) });
            const fitted = await layout(small);
            contained(fitted);
            assert.ok(Math.abs(fitted.figureWidth - fitted.tableWidth - 2) < 2, JSON.stringify(fitted));
            await layout(large, 'end');
            await large.scrollIntoViewIfNeeded();
            await page.screenshot({ path: resultDir + '/wordpress-' + port + '-mobile.png', fullPage: true });
            const version = await page.locator('meta[name="generator"]').first().getAttribute('content');
            results.push({ test: 'WordPress ' + port, version, post, small: fitted });
            await editor.close();
            console.log('PASS actual WordPress saved blocks, loaded CSS, right edge, native touch and fitted small table:', version);
        }
        fs.writeFileSync(resultDir + '/result' + (process.env.TABLEXCEL_URL ? '-' + new URL(process.env.TABLEXCEL_URL).port : '') + '.json', JSON.stringify({ pluginVersion, results }, null, 2));
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
