import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(10000);
  let release;
  const blocked = new Promise((r) => (release = r));
  await p.route('https://api-maps.yandex.ru/**', async (route) => {
    await blocked;
    await route.abort().catch(() => {});
  });
  await p.goto('http://127.0.0.1:5186/');
  await p.waitForSelector('#rgRows .placeDetails');
  const choose = (mode) => p.selectOption('.baseChoice', mode);
  await choose('gl');
  await p.waitForSelector('.maplibregl-canvas');
  const req = p.waitForRequest('https://api-maps.yandex.ru/**');
  await choose('ya');
  await req;
  await choose('gl');
  release();
  await p.waitForTimeout(300);
  assert.equal(await p.inputValue('.baseChoice'), 'gl');
  await p.locator('.maplibregl-canvas').dispatchEvent('webglcontextlost');
  await p.waitForFunction(() => document.querySelector('.baseChoice').value === 'osm');
  assert.equal(await p.locator('.maplibregl-canvas').count(), 0);
  await choose('gl');
  await p.waitForSelector('.maplibregl-canvas');
  await choose('osm');
  assert.deepEqual(errors, []);
  console.log('switch cancellation, WebGL recovery and re-entry OK');
} finally {
  await browser.close();
}
