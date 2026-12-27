import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

test('Карта не теряет подписи после перерисовки и открывает соседние места с одинаковыми координатами', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 1680, height: 950 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(10000);
  const errors = [],
    tiles = new Set();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://atlas.test') return route.abort();
    if (url.pathname.startsWith('/tiles/')) tiles.add(url.pathname);
    return route.fulfill({ path: 'dist/web/' + (url.pathname.slice(1) || 'index.html') });
  });

  // At z13.2 the central viewport is covered by the built-in overview.
  const canvas = page.locator('#rgCanvas');
  await page.goto('https://atlas.test/#vrn=51.672,39.190,13.2');
  await page.waitForFunction(() => document.getElementById('rgCanvas')?.width > 800);
  const before = tiles.size;
  assert.ok(before <= 2, 'Обзор не должен загружать десятки детальных кварталов');
  await page.click('#rgZoomIn');
  await page.waitForFunction(
    (initial) =>
      performance.getEntriesByType('resource').filter((entry) => entry.name.includes('/tiles/')).length >
      initial,
    before
  );
  assert.ok(tiles.size > before, 'При приближении нужны подробные тайлы');

  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto('https://atlas.test/#voronezh');
  await canvas.waitFor();
  await page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const fillText = proto.fillText;
    window.landmarks = [];
    proto.fillText = function (text, ...args) {
      if (this.font.includes('Georgia') && this.font.includes('PT Serif')) window.landmarks.push(text);
      return fillText.call(this, text, ...args);
    };
  });
  // Repaint identical clusters twice without historical street labels.
  for (let i = 0; i < 3; i++) {
    await page.evaluate(async () => {
      window.landmarks = [];
      document.getElementById('streetNames').click();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    if (i !== 1) assert.ok(await page.evaluate(() => window.landmarks.length > 0));
  }
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 820 });
    await page.goto('https://atlas.test/#vrn=51.6755092,39.2117339,17&focus=3630605000');
    await page.waitForSelector('.selectedTitle');
    const { width: w, height: h } = await canvas.boundingBox();
    // The fence keeps its true position. The memorial is linked by a leader.
    for (const [offset, title] of [
      [-50, 'Мемориал'],
      [0, 'Ограда Первомайского сада'],
    ]) {
      await canvas.click({ position: { x: w / 2 + offset, y: h / 2 } });
      assert.ok((await page.innerText('#recordIntro h2')).startsWith(title));
      await page.click('dialog .close');
    }
  }
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const draw = proto.drawImage;
    proto.drawImage = function (image, ...args) {
      if (this.canvas.id === 'canvas' && image.src?.endsWith('/1871.jpg')) {
        const { a, b, c, d, e, f } = this.getTransform();
        window.planTransform = [a, b, c, d, e, f];
      }
      return draw.call(this, image, ...args);
    };
  });
  await page.goto('https://atlas.test/?plans=1871', { waitUntil: 'networkidle' });
  await page.waitForSelector('#home:enabled');
  const plan = page.locator('#canvas');
  const sample = () => page.evaluate(() => window.planTransform);
  await page.waitForFunction(() => window.planTransform);
  const fit = await sample();
  await plan.press('+');
  await page.waitForFunction((scale) => window.planTransform[0] > scale, fit[0]);
  await plan.press('Home');
  await page.waitForFunction((scale) => window.planTransform[0] === scale, fit[0]);
  assert.deepEqual(await sample(), fit);
  assert.deepEqual(errors, []);
});
