import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const v of ['', 'maplibre.html']) {
    const p = await b.newPage({ viewport: { width: 1070, height: 940 } });
    p.setDefaultTimeout(15000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    let active = new Set();
    p.on('request', (r) => {
      if (/tile.openstreetmap.org|tiles.openfreemap.org|\.pmtiles/.test(r.url())) active.add(r);
    });
    for (const e of ['requestfailed', 'requestfinished']) p.on(e, (r) => active.delete(r));
    await p.goto('http://127.0.0.1:5186/' + v);
    await p.fill('#rgQuery', 'Сопины');
    await p.waitForFunction(() => document.querySelector('#rgRows').innerText.includes('Сопины'));
    console.log(
      v,
      await p.locator('#rgRows .placeDetails').count(),
      (await p.locator('#rgRows').innerText()).slice(0, 200)
    );
    const cv = p.locator('#rgCanvas');
    const shot = async (n) => {
      await new Promise((r) => setTimeout(r, 500));
      await p.waitForLoadState('networkidle', { timeout: 9000 }).catch(() => {});
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      for (let i = 0; i < 60 && active.size; i++) await new Promise((r) => setTimeout(r, 150));
      console.log(
        n,
        active.size,
        await p.isVisible('#tileBusy'),
        await p.locator('.maplibregl-canvas').count(),
        errors
      );
      await p.locator('#rgScene').screenshot({ path: 'dist/sop' + (v ? 'gl' : '') + n + '.png' });
    };
    await shot('base');
    await p.route(/^https:\/\/(tile.openstreetmap.org|tiles.openfreemap.org)\//, async (route) => {
      await new Promise((r) => setTimeout(r, 400));
      await route.continue().catch(() => {});
    });
    const box = await cv.boundingBox();
    await cv.click({ position: { x: box.width / 2, y: box.height / 2 + 18 } });
    await p
      .waitForFunction(() => document.querySelector('#rgZoomIn').disabled, null, { timeout: 1600 })
      .catch(() => {});
    await p.waitForTimeout(100);
    console.log('snapshot', await p.locator('#rgCanvas + canvas').count());
    await p.locator('#rgScene').screenshot({ path: 'dist/sop' + (v ? 'gl' : '') + 'jump.png' });
    await shot('high');
    await p.close();
  }
} finally {
  await b.close();
}
