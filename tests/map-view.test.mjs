import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

// The gesture preview is an affine copy of the previous vector drawing.
// Measure labels on the canvas finally presented to the reader.
function observeLabels(mode) {
  const proto = CanvasRenderingContext2D.prototype;
  const { fillRect, fillText, drawImage } = proto;
  const bySurface = new WeakMap();
  window[mode] = {};
  proto.fillRect = function (x, y, w, h) {
    if (x <= 0 && y <= 0 && w > 300) bySurface.set(this.canvas, {});
    return fillRect.call(this, x, y, w, h);
  };
  proto.fillText = function (label, x, y, ...args) {
    const relevant =
      mode === 'pair' ? ['2-я Девицкая', 'ул. Свободы'].includes(label) : this.font.includes('Georgia');
    if (relevant) {
      const m = this.getTransform();
      const p = mode === 'pair' ? { x: m.e, y: m.f } : m.transformPoint({ x, y });
      const labels = bySurface.get(this.canvas) || {};
      labels[label] = [p.x, p.y];
      bySurface.set(this.canvas, labels);
      if (this.canvas.id === 'rgCanvas') window[mode] = labels;
    }
    return fillText.call(this, label, x, y, ...args);
  };
  proto.drawImage = function (image, x, y, w, h, ...rest) {
    if (this.canvas.id === 'rgCanvas' && bySurface.has(image)) {
      const current = {};
      for (const [name, [a, b]] of Object.entries(bySurface.get(image))) {
        const cx = x + (a * w) / image.width,
          cy = y + (b * h) / image.height;
        if (cx >= 0 && cy >= 0 && cx < this.canvas.width && cy < this.canvas.height)
          current[name] = [cx, cy];
      }
      window[mode] = current;
    }
    return drawImage.call(this, image, ...Array.prototype.slice.call(arguments, 1));
  };
}

test('Приближение к 2-й Девицкой сохраняет обе строки у курсора', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  for (const width of [1600, 375]) {
    const page = await browser.newPage({
      offline: true,
      viewport: { width, height: width > 600 ? 810 : 760 },
    });
    await page.addInitScript(() => {
      sessionStorage.setItem(
        'atlas-view-v1',
        JSON.stringify({ X: 3584 - 1570 / 64, Y: 7936 + 3480 / 64, S: 23 })
      );
    });
    await page.addInitScript(observeLabels, 'pair');
    await page.goto(new URL('../dist/Voronezh.html', import.meta.url).href);
    await page.click('#regionPicker');
    await page.click('#openVoronezh');
    await page.waitForFunction(() => Object.keys(window.pair).length === 2);
    await page.evaluate(async () => {
      const c = document.querySelector('#rgCanvas'),
        b = c.getBoundingClientRect();
      const [x, y] = window.pair['2-я Девицкая'];
      for (let i = 0; i < 5; i++) {
        c.dispatchEvent(
          new WheelEvent('wheel', { clientX: b.x + x, clientY: b.y + y, deltaY: -36, cancelable: true })
        );
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        for (const label of ['2-я Девицкая', 'ул. Свободы']) {
          const at = window.pair[label];
          if (!at || Math.hypot(at[0] - x, at[1] - y) > 3) throw new Error(label + ' · шаг ' + i);
        }
      }
    });
    await page.close();
  }
});

test('Подписи улиц при перетаскивании смещаются вместе с картой', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  for (const width of [1280, 375]) {
    const page = await browser.newPage({
      offline: true,
      viewport: { width, height: 760 },
      hasTouch: width < 600,
    });
    await page.goto(new URL('../dist/Voronezh.html#old-voronezh', import.meta.url).href);
    await page.click('#showOldCity');
    await page.evaluate(observeLabels, 'labels');
    await page.click('#rgZoomIn');
    await page.waitForFunction(() => Object.keys(window.labels).length > 0);
    const box = await page.locator('#rgCanvas').boundingBox();
    const x = Math.floor(box.x + box.width * 0.35),
      y = Math.floor(box.y + box.height * 0.52);
    await page.mouse.move(x, y);
    await page.mouse.down();
    let prev = {},
      count = 0;
    for (let i = 0; i < 24; i++) {
      await page.mouse.move(x + i * 8, y + i * 3);
      const next = await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.labels)))
          )
      );
      for (const [name, [a, b]] of Object.entries(next)) {
        if (!prev[name]) continue;
        count++;
        assert.ok(
          Math.hypot(a - prev[name][0] - 8, b - prev[name][1] - 3) < 1,
          [name, width, i, a, b, ...prev[name]].join(' ')
        );
      }
      prev = next;
    }
    await page.mouse.up();
    assert.ok(count > 10);
    await page.close();
  }
});

test('Возврат из областного каталога сохраняет вид карты без записи геолокации', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, viewport: { width: 1366, height: 800 } });
  page.setDefaultTimeout(7500);
  page.setDefaultNavigationTimeout(30000);
  await page.goto(new URL('../dist/Voronezh.html', import.meta.url).href);
  await page.click('#regionPicker');
  await page.click('#openVoronezh');
  const persist = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'));
      return JSON.parse(sessionStorage.getItem('atlas-view-v1'));
    });
  const offset = () => page.locator('#rgRows').evaluate((rows) => rows.scrollTop);

  await page.click('#cityOnly');
  // This test compares persisted views. Do not snapshot a frame in mid-zoom.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.click('#rgZoomIn');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#rgRows').evaluate((rows) => (rows.scrollTop = 320));
  await page.evaluate(() => new Promise(requestAnimationFrame));
  const before = await persist();
  const scroll = await offset();
  assert.ok(before?.S > 0 && scroll > 0);
  const count = await page.innerText('#rgTotal');
  const names = JSON.parse(readFileSync('data/old-streets.json', 'utf8')).map((row) => row.before);
  await page.click('.layerMenu summary');
  assert.equal(await page.isChecked('#streetNames'), true);
  await page.evaluate(() => {
    window.drawn = [];
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...params) {
      if (this.canvas.id === 'rgCanvas' || !this.canvas.isConnected) window.drawn.push(text);
      return fill.call(this, text, ...params);
    };
  });
  await page.uncheck('#streetNames');
  await page.waitForFunction(() => window.drawn.length > 0);
  assert.equal(
    await page.evaluate((names) => names.some((n) => window.drawn.includes(n)), names),
    false
  );
  await page.evaluate(() => {
    window.drawn = [];
  });
  await page.check('#streetNames');
  await page.waitForFunction((names) => names.some((n) => window.drawn.includes(n)), names);
  await page.click('.layerMenu summary');
  assert.deepEqual(await persist(), before);
  assert.equal(await offset(), scroll);
  assert.equal(await page.innerText('#rgTotal'), count);
  await page.click('nav [data-nav=region]');
  await page.click('[data-rg=catalog]');
  await page.fill('#rgQuery', '3610013002');
  await page.click('[data-rid="3610013002"]');
  await page.click('dialog [data-showpoint="3610013002"]');
  await page.click('#atlasBack');
  assert.deepEqual(await persist(), before);
  assert.equal(await offset(), scroll);

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition: (ok) => ok({ coords: { latitude: 51.6661, longitude: 39.201 } }),
      },
    });
  });
  await page.click('.layerMenu summary');
  await page.click('#locateUser');
  await page.waitForSelector('.layerMenu[open]', { state: 'detached' });
  assert.deepEqual(await persist(), before);
  await page.locator('.placePin').first().click();
  await page.click('#atlasBack');
  assert.deepEqual(await persist(), before);
  await page.click('#atlasAll');
  assert.deepEqual(await persist(), before);
  await page.click('#whole');
  assert.ok((await persist()).overview);
});
