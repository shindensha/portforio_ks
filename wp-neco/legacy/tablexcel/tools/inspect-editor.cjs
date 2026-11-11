const { chromium } = require('@playwright/test');
const fs = require('node:fs');
(async () => {
    fs.mkdirSync('test-results', { recursive: true });
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    page.on('pageerror', e => console.log('PAGE_ERROR', e.message));
    page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE_ERROR', m.text().slice(0, 400)); });
    page.on('requestfailed', r => console.log('REQUEST_FAILED', r.url(), r.failure()));
    await page.goto((process.env.TABLEXCEL_URL || 'http://127.0.0.1:9400') + '/wp-admin/post-new.php', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(e => console.log('NAVIGATION', e.message));
    console.log('URL', page.url());
    console.log((await page.locator('body').innerText()).slice(0, 5000));
    console.log('FRAMES', page.frames().map(f => ({ name: f.name(), url: f.url() })));
    await page.screenshot({ path: 'test-results/editor-initial.png', fullPage: true });
    await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
