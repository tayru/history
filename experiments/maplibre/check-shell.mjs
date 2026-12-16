import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const version of ['', 'maplibre.html'])
    for (const width of [1280, 390]) {
      const p = await b.newPage({ viewport: { width, height: 840 } });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.setDefaultTimeout(7500);
      p.on('response', (r) => {
        if (r.status() === 404) console.log(r.url().slice(0, 120));
      });
      p.on('console', (e) => {
        if (e.type() === 'error') console.log(e.text().slice(0, 100));
      });
      await p.goto('http://127.0.0.1:5186/' + version);
      if (version) await p.waitForSelector('#rgScene .maplibregl-canvas');
      await p.waitForFunction(() => document.querySelector('#rgRows')?.innerText.length > 60);
      if (!version) assert.equal(await p.locator('.maplibregl-canvas').count(), 0);
      if (version)
        await p.waitForFunction(() =>
          performance.getEntriesByType('resource').some((x) => x.name.endsWith('earth.pmtiles'))
        );
      await p.screenshot({ path: 'dist/home' + version + width + '.png' });
      await p.fill('#rgQuery', 'Софийскому полку');
      await p
        .getByText(/Памятник Софийскому полку/)
        .first()
        .click();
      await p.waitForSelector('.recordSheet');
      const w = (await p.locator('.recordSheet').boundingBox()).width;
      console.log(width, w, errors);
      assert.ok(w > width * 0.76);
      assert.match(await p.locator('.recordSheet').innerText(), /1912/);
      await p.keyboard.press('Escape');
      await p.click('#openVoronezh');
      await p.waitForSelector('#rgScene .maplibregl-canvas', { state: 'detached' });
      assert.deepEqual(errors, []);
      await p.close();
    }
} finally {
  await b.close();
}
