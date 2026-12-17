import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [390, 1280]) {
    const p = await b.newPage({ viewport: { width, height: 820 } });
    p.setDefaultTimeout(15000);
    let resolve;
    const gate = new Promise((r) => (resolve = r));
    let requests = 0;
    const keys = [];
    await p.route('**/empire/all.gz', async (r) => {
      requests++;
      await gate;
      await r.continue();
    });
    await p.route('https://tile.openstreetmap.org/**', async (r) => {
      keys.push(r.request().url());
      await r
        .fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
        })
        .catch(() => {});
    });
    await p.addInitScript(() => {
      window.sizes = [];
      const f = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (img, x, y, w, ...a) {
        if (this.canvas.id === 'rgCanvas' && img.src?.includes('tile.openstreetmap.org'))
          window.sizes.push(Math.round(w * 10));
        return f.call(this, img, x, y, w, ...a);
      };
    });
    await p.goto('http://127.0.0.1:5186/', { waitUntil: 'commit' });
    await p.waitForFunction(() => window.sizes.length > 0);
    const canvas = p.locator('#rgCanvas');
    await canvas.hover();
    await p.mouse.wheel(0, -120);
    await p.waitForTimeout(500);
    const steps = await p.evaluate(() => new Set(window.sizes).size);
    assert.ok(steps >= 3, 'intermediate frames');
    const count = keys.length;
    resolve();
    await p.waitForSelector('#rgRows .placeDetails');
    await p.waitForTimeout(350);
    assert.equal(keys.length, count, 'no recentring after markers');
    assert.equal(requests, 1);
    console.log(width, steps, 'scales, single download, stable camera');
    await p.close();
  }
} finally {
  await b.close();
}
