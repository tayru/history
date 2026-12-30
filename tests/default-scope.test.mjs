import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
test('Россия открывается первой, Воронеж доступен вторым, прямые ссылки сохраняют контекст', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const url = new URL('../dist/Voronezh.html', import.meta.url).href;
  const page = await browser.newPage({ offline: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(url);
    await page.waitForSelector('#region.national .placeDetails');
    assert.deepEqual(await page.locator('.atlasScope button').allTextContents(), [
      'Россия',
      'Выбрать регион',
    ]);
    assert.equal(await page.locator('.atlasScope button').first().getAttribute('aria-pressed'), 'true');
    await page.click('#regionPicker');
    await page.click('#openVoronezh');
    assert.deepEqual(await page.locator('.atlasScope button').allTextContents(), [
      'Россия',
      'Только Воронеж',
      'Вся область',
    ]);
    assert.equal((await page.innerText('#placeCount')).replace(/\s/g, ''), '980');
    await page.locator('.atlasScope button').first().click();
    await page.waitForSelector('#region.national #rgCanvas');
  }
  await page.goto(url + '?from=link#place=3630190000');
  await page.waitForSelector('.recordSheet');
  assert.equal(await page.locator('#cityOnly').count(), 1);
  assert.deepEqual(errors, []);
});
