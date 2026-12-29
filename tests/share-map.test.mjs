import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

test('Ссылка на карту после сдвига и зума открывает тот же участок на телефоне', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const file = new URL('../dist/Voronezh.html', import.meta.url).href;
  const page = await browser.newPage({ offline: true, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (url) => {
          window.copied = url;
        },
      },
    });
    sessionStorage.setItem('atlas-view-v1', JSON.stringify({ X: 8000, Y: 8800, S: 1 }));
  });
  const share = async () => {
    await page.evaluate(() => (window.copied = null));
    await page.click('header .shareLink');
    return page.evaluate(() => window.copied);
  };
  const start = file + '#vrn=51.6672,39.2072,15&names=0&collection=gardeniny';
  await page.goto(start);
  await page.waitForSelector('#rgCanvas');
  assert.equal(await share(), start.replace('&names=0', ''));
  assert.equal(await page.locator('#streetNames').count(), 0);
  await page.click('#rgZoomIn');
  const box = await page.locator('#rgCanvas').boundingBox();
  await page.mouse.move(box.x + 250, box.y + 250);
  await page.mouse.down();
  await page.mouse.move(box.x + 318, box.y + 310, { steps: 4 });
  await page.mouse.up();
  const moved = await share();
  const [lat, lon, zoom] = new URLSearchParams(new URL(moved).hash.slice(1))
    .get('vrn')
    .split(',')
    .map(Number);
  assert.ok(lat > 51.6672 && lon < 39.2072 && zoom > 15);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(moved);
  await page.reload();
  await page.waitForSelector('#rgCanvas');
  assert.equal(await share(), moved);
  const street =
    file +
    '#vrn=51.6672,39.2072,15&old=1&street=' +
    encodeURIComponent('большая-дворянская--проспект-революции') +
    '&only=1';
  await page.goto(street);
  await page.waitForFunction(() => document.getElementById('rgQuery')?.value === 'Большая Дворянская');
  assert.equal(await share(), street);
  await page.goBack();
  await page.waitForSelector('#atlasPlans');
  assert.equal(await share(), moved);
  await page.goto(file + '#voronezh');
  await page.waitForSelector('#atlasPlans');
  const total = await page.innerText('#placeCount');
  await page.goto(start);
  await page.waitForFunction(n => document.getElementById('placeCount').innerText !== n, total);
  await page.goBack();
  await page.waitForFunction(n => document.getElementById('placeCount').innerText === n, total);
  await page.goForward();
  await page.click('nav [data-nav=photos]');
  await page.click('#info');
  await page.keyboard.press('Escape');
  await page.waitForURL(start);
  assert.ok(await page.isVisible('#gallery'));
  assert.deepEqual(errors, []);
});
