import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const width of [1280, 390]) {
    const p = await b.newPage({ viewport: { width, height: 820 }, hasTouch: true });
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route('https://tile.openstreetmap.org/**', (r) =>
      r.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
      })
    );
    await p.goto('http://127.0.0.1:5186/');
    const cv = p.locator('#rgCanvas');
    await p.waitForSelector('#rgRows .placeDetails');
    await p.fill('#rgQuery', 'купца Морозова А.Г.');
    await p.waitForSelector('[data-rid="ru-231410039480025"]');
    await p.waitForSelector('[data-rid="ru-231410039480015"]');
    if (process.env.ATLAS_BASE) {
      const mode = process.env.ATLAS_BASE;
      await p.selectOption('.baseChoice', mode);
      await p.waitForSelector(mode === 'ya' ? '.yaBase' : 'canvas.maplibregl-canvas', {
        timeout: 14000,
      });
      await p.waitForTimeout(1000);
      assert.equal(await p.inputValue('.baseChoice'), mode);
    }
    // During a jump the previous frame is deliberately not clickable.
    await p.waitForSelector('#rgScene:not([data-transition]) #rgCanvas');
    const box = await cv.boundingBox();
    const pos = { x: box.width / 2, y: box.height / 2 + 18 };
    await cv.tap({ position: pos });
    await p.waitForFunction(() =>
      document.querySelector('.atlasTitle').innerText.includes('Места в группе')
    );
    await p.waitForSelector('#rgZoomIn:disabled');
    await p.click('#toggleMap');
    await p.waitForSelector('.national.mapWide');
    const expanded = await cv.boundingBox();
    await cv.tap({ position: { x: expanded.width / 2, y: expanded.height / 2 + 18 } });
    await p.waitForSelector('.national:not(.mapWide)');
    await p.click('#rgFit');
    await p.waitForFunction(
      () => !document.querySelector('.atlasTitle').innerText.includes('Места в группе')
    );
    assert.equal(await p.inputValue('#rgQuery'), 'купца Морозова А.Г.');
    await p.fill('#rgQuery', 'Воронеж');
    const colors = await p
      .locator('.localAtlas')
      .evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
    assert.notEqual(...colors);
    await p.fill('#rgQuery', '');
    await p.waitForFunction(
      () => document.querySelector('#placeCount').innerText.replace(/\s/g, '') === '22329'
    );
    await cv.focus();
    await p.evaluate(() => {
      for (let i = 0; i < 20; i++)
        document.querySelector('#rgCanvas').dispatchEvent(new KeyboardEvent('keydown', { key: '-' }));
    });
    await p.waitForSelector('#rgZoomOut:disabled');
    await cv.press('Home');
    await p.waitForSelector('#rgZoomOut:enabled');
    await p.click('#openVoronezh');
    await p.click('#whole');
    await p.click('#cityOnly');
    await p.click('.layerMenu summary');
    await p.click('#atlasPlans');
    await p.waitForSelector('#plans');
    assert.deepEqual(errors, []);
    console.log(width, 'passed', colors);
    await p.close();
  }
} finally {
  await b.close();
}
