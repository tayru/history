import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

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
      const proto = CanvasRenderingContext2D.prototype,
        text = proto.fillText,
        fill = proto.fillRect;
      window.pair = {};
      proto.fillRect = function (x, y, w, h) {
        if (this.canvas.id === 'rgCanvas' && x === 0 && y === 0 && w > 300) window.pair = {};
        return fill.call(this, x, y, w, h);
      };
      proto.fillText = function (label, ...args) {
        if (this.canvas.id === 'rgCanvas' && ['2-я Девицкая', 'ул. Свободы'].includes(label)) {
          const m = this.getTransform();
          window.pair[label] = [m.e, m.f];
        }
        return text.call(this, label, ...args);
      };
    });
    await page.goto(new URL('../dist/Voronezh.html', import.meta.url).href);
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
    await page.evaluate(() => {
      const proto = CanvasRenderingContext2D.prototype,
        text = proto.fillText,
        fill = proto.fillRect;
      window.labels = {};
      proto.fillRect = function (x, y, w, h) {
        if (this.canvas.id === 'rgCanvas' && x === 0 && y === 0 && w > 300) window.labels = {};
        return fill.call(this, x, y, w, h);
      };
      proto.fillText = function (label, x, y, ...rest) {
        if (this.canvas.id === 'rgCanvas' && this.font.includes('Georgia')) {
          const point = this.getTransform().transformPoint({ x, y });
          window.labels[label] = [point.x, point.y];
        }
        return text.call(this, label, x, y, ...rest);
      };
    });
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
        assert.ok(Math.hypot(a - prev[name][0] - 8, b - prev[name][1] - 3) < 1, name + ' ' + width);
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
      if (this.canvas.id === 'rgCanvas') window.drawn.push(text);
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
