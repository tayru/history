import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const width of [1280, 390]) {
    const p = await b.newPage({ viewport: { width, height: 800 } });
    p.on('pageerror', (e) => console.log(e.message.slice(0, 130)));
    p.on('console', (e) => {
      if (['warning', 'error'].includes(e.type())) console.log(e.text().slice(0, 90));
    });
    const statuses = [];
    p.on('response', (r) => {
      if (r.url().endsWith('.pmtiles')) statuses.push(r.status());
    });
    await p.goto('http://127.0.0.1:5186/lab.html');
    await p.waitForFunction(() => ready && map.loaded(), null, { timeout: 10000 });
    console.log(
      width,
      await p.locator('#info').innerText(),
      await p.evaluate(() => map.queryRenderedFeatures({ layers: ['clusters'] }).length)
    );
    await p.screenshot({ path: 'dist/ru' + width + '.png' });
    await p.click('#reset');
    await p.waitForFunction(() => map.getZoom() > 14 && !map.isMoving() && map.loaded(), null, {
      timeout: 8000,
    });
    console.log(
      await p.evaluate(() =>
        ['layer9', 'places', 'clusters'].map((id) => map.queryRenderedFeatures({ layers: [id] }).length)
      )
    );
    await p.waitForFunction(() => map.queryRenderedFeatures({ layers: ['layer9'] }).length > 0, null, {
      timeout: 2500,
    });
    await p.screenshot({ path: 'dist/city' + width + '.png' });
    await p.click('#mode');
    await p.waitForFunction(() => map.queryRenderedFeatures({ layers: ['layer10'] }).length > 0);
    for (const y of ['1760', '1773', '1774', '1866', '1871', '1910', '1989']) {
      await p.selectOption('#plan', y);
      await p.waitForFunction(() => map.getLayer('sheet') != null && map.isSourceLoaded('sheet'), null, {
        timeout: 6000,
      });
    }
    await p.selectOption('#plan', 'transport');
    await p.waitForFunction(() => map.getLayer('stops') != null);
    await p.fill('#search', 'Симбирск');
    await p.locator('#list button').first().click();
    await p.waitForSelector('.maplibregl-popup-content img', { state: 'attached' });
    assert.ok(statuses.length && statuses.every((x) => x === 206));
    console.log('passed', statuses.length);
    await p.close();
  }
} finally {
  await b.close();
}
