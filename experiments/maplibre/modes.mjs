import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const width of [1070, 390]) {
    const p = await b.newPage({ viewport: { width, height: 840 } });
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 75)));
    await p.goto('http://127.0.0.1:5186/');
    await p.fill('#rgQuery', 'Сопины');
    await p.waitForFunction(() => document.querySelector('#rgRows').innerText.includes('Сопины'));
    for (const mode of ['ya', 'gl', 'osm']) {
      await p.selectOption('.baseChoice', mode);
      if (mode !== 'osm')
        await p.waitForSelector(mode === 'ya' ? '.yaBase' : 'canvas.maplibregl-canvas', {
          timeout: 14000,
        });

      await p.waitForTimeout(2000);
      assert.equal(await p.inputValue('.baseChoice'), mode);
      console.log(
        width,
        mode,
        await p.inputValue('.baseChoice'),
        await p.locator('.tileStatus').innerText(),
        errors
      );
      await p.locator('#rgScene').screenshot({ path: 'dist/mode' + mode + width + '.png' });
      if (mode === 'ya') {
        await p.click('#rgZoomIn');
        await p.waitForTimeout(800);
        await p.locator('#rgScene').screenshot({ path: 'dist/zoomya' + width + '.png' });
      }
    }
    assert.equal(await p.inputValue('#rgQuery'), 'Сопины');
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await b.close();
}
