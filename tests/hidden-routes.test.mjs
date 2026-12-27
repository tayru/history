import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

test('Устаревшая ссылка не открывает скрытую карточку и не мешает вернуться к опубликованной', async (t) => {
  const root = 'dist/voronezh/';
  const hidden = '3631313000'; // The fortress site on the 1694 drawing lacks precise dating and location.
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://atlas.test') return route.abort();
    return route.fulfill({ path: root + (url.pathname.slice(1) || 'index.html') });
  });
  const base = 'https://atlas.test/?from=archive';
  const stale = base + '#place=' + hidden;
  await page.goto(stale);
  await page.waitForSelector('.placeDetails');
  await page.waitForURL(base);
  assert.equal(await page.locator('dialog').count(), 0);
  const first = page.locator('.placeDetails').first();
  const id = await first.getAttribute('data-rid');
  await first.click();
  await page.waitForSelector('.recordSheet');
  await page.goto(stale);
  await page.waitForURL(base);
  await page.locator('.recordSheet').waitFor({ state: 'detached' });
  await page.goBack();
  await page.waitForSelector('.recordSheet');
  assert.equal(page.url(), base + '#place=' + id);
  await page.goto(base + '#vrn=51.66,39.2,15&focus=' + hidden);
  await page.waitForSelector('.placeDetails');
  assert.equal(await page.locator('.selectedTitle, .recordSheet').count(), 0);
  await page.goto('https://atlas.test/?plans=all');
  await page.locator('.archiveSheets [data-sheet="1694"]:visible').first().click();
  await page.waitForSelector('.sketchLinks');
  assert.deepEqual(
    await page.locator('.sketchLinks a').evaluateAll((links) => links.map((link) => link.hash)),
    ['#place=3610010000']
  );
  assert.deepEqual(errors, []);
});
