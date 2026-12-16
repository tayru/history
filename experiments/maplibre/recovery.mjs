import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [1280, 390]) {
    const p = await b.newPage({ viewport: { width, height: 800 } });
    p.setDefaultTimeout(10000);
    let missing,
      attempts = 0,
      available = false;
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('https://tile.openstreetmap.org/**', async (route) => {
      const key = route.request().url();
      missing ??= key;
      if (key === missing) {
        attempts++;
        if (!available) return route.abort();
      }
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ddd"/></svg>',
      });
    });
    await p.goto('http://127.0.0.1:5186/');
    await p.waitForSelector('#tileRetry');
    assert.equal(attempts, 1);
    available = true;
    if (width === 390) await p.click('#tileRetry');
    else await p.evaluate(() => window.dispatchEvent(new Event('online')));
    await p.waitForSelector('#tileRetry', { state: 'hidden' });
    await p.waitForLoadState('networkidle');
    assert.equal(attempts, 2);
    assert.equal(await p.isVisible('#tileBusy'), false);
    assert.equal(await p.isVisible('#tileRetry'), false);
    assert.deepEqual(errors, []);
    console.log(width, 'recovered', attempts);
    await p.close();
  }
} finally {
  await b.close();
}
