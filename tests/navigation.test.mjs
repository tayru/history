import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

test('Возврат с карты сохраняет позицию списка и границы поиска', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, hasTouch: true });
  page.setDefaultTimeout(6000);
  await page.goto(new URL('../dist/Voronezh.html', import.meta.url).href);
  const position = () =>
    page.evaluate(() => ['rgRows', 'region'].map((id) => document.getElementById(id).scrollTop));
  const count = async () => Number((await page.innerText('#placeCount')).replace(/\s/g, ''));
  const all = await count();
  const selected = page.locator('.placePin[aria-pressed=true]');
  for (const width of [1366, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.click('#cityOnly');
    const city = await count();
    assert.ok(city > 0 && city < all);
    const pin = page.locator('.placePin').nth(8);
    await pin.scrollIntoViewIfNeeded();
    const id = await pin.getAttribute('data-showpoint');
    const before = await position();
    assert.ok(before.some((offset) => offset > 0));
    await pin.click();
    await page.locator('#atlasBack').waitFor();
    assert.equal(await selected.getAttribute('data-showpoint'), id);
    await page.click('.selectedTitle');
    await page.click('dialog .close');
    assert.equal(await selected.getAttribute('data-showpoint'), id);
    if (width === 360) await page.click('#atlasBack');
    else await page.keyboard.press('Escape');
    await page.locator('#atlasBack').waitFor({ state: 'hidden' });
    assert.deepEqual(await position(), before);
    assert.equal(await selected.count(), 0);
    assert.equal(await count(), city);
    await page.click('#whole');
    assert.equal(await count(), all);
  }
});
