import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const blocked of [true, false]) {
    const p = await b.newPage({ viewport: { width: 1030, height: 800 } });
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 75)));
    if (blocked) await p.route(/api-maps\.yandex\.ru|maplibre-gl\.js/, (r) => r.abort());
    await p.goto('http://127.0.0.1:5186/');
    await p.waitForSelector('#rgRows .placeDetails');
    for (const mode of ['ya', 'gl', 'osm']) {
      await p.selectOption('.baseChoice', mode);
      if (!blocked && mode !== 'osm')
        await p.waitForSelector(mode === 'ya' ? '.yaBase' : 'canvas.maplibregl-canvas', {
          timeout: 14000,
        });

      await p.waitForTimeout(blocked ? 500 : 2500);
      console.log(
        blocked,
        mode,
        await p.inputValue('.baseChoice'),
        await p.locator('.tileStatus').innerText(),
        errors
      );
      assert.equal(await p.inputValue('.baseChoice'), blocked ? 'osm' : mode);
      if (!blocked) await p.locator('#rgScene').screenshot({ path: 'dist/country' + mode + '.png' });
    }
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await b.close();
}
