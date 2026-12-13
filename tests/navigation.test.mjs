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
    assert.equal(await count(), all);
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
    await page.click('#atlasAll');
    assert.equal(await count(), all);
  }
  await page.fill('#rgQuery', '3610013002');
  assert.equal(await count(), 1);
  await page.click('.placePin');
  assert.equal(await count(), all);
  await page.click('#atlasAll');
  assert.equal(await page.inputValue('#rgQuery'), '');
  assert.equal(await selected.count(), 0);
  assert.equal(await count(), all);
  // Locate a real cluster via its tooltip, independent of the current desktop size.
  await page.click('#cityOnly');
  const canvas = page.locator('#rgCanvas');
  const group = await canvas.evaluate(async (cv) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const box = cv.getBoundingClientRect();
    for (let y = 120; y < box.height - 70; y += 12)
      for (let x = 45; x < box.width - 70; x += 12) {
        cv.dispatchEvent(
          new PointerEvent('pointermove', { clientX: box.left + x, clientY: box.top + y })
        );
        if (cv.title.startsWith('Всего ')) return { x, y, size: Number(cv.title.split(' ')[1]) };
      }
  });
  assert.ok(group?.size > 1);
  await canvas.click({ position: { x: group.x, y: group.y } });
  await page.waitForSelector('.selectionRow');
  assert.equal(await count(), all);
  assert.ok((await page.innerText('.selectionRow')).endsWith(String(group.size)));
  await page.click('#atlasAll');
  assert.equal(await page.locator('.selectionRow').count(), 0);
  assert.equal(await count(), all);
});
test('Переходы между разделами, карточками и история браузера', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, viewport: { width: 1280, height: 540 } });
  page.setDefaultTimeout(7500);
  const url = new URL('../dist/Voronezh.html', import.meta.url).href;
  await page.goto(url);
  await page.fill('#rgQuery', '3610013002');
  await page.click('.placePin');
  await page.click('nav [data-nav=region]');
  await page.click('[data-rg=events]');
  await page.click('nav [data-nav=atlas]');
  await page.click('#atlasBack');
  assert.equal(await page.inputValue('#rgQuery'), '3610013002');
  await page.click('#atlasAll');
  await page.locator('.placePin').first().click();
  await page.click('#atlasOptions');
  assert.ok(await page.locator('#rgRows').evaluate((el) => el.clientHeight >= 120));
  await page.click('#atlasOptions');
  await page.click('#atlasAll');
  await page.locator('.placeDetails').first().click();
  const title = page.locator('#recordIntro h2');
  await title.waitFor();
  assert.match(page.url(), /#place=3600047000$/);
  await page.click('dialog [data-read]');
  await page.waitForSelector('.storyPage');
  await page.goBack();
  await title.waitFor();
  assert.equal(await title.innerText(), 'Каменный мост');
  await page.click('.linked:last-of-type summary');
  const related = page.locator('.linked [data-openobj]').first();
  await related.scrollIntoViewIfNeeded();
  const y = await page.locator('.recordScroll').evaluate((el) => el.scrollTop);
  await related.click();
  await page.waitForURL((u) => u.hash !== '#place=3600047000');
  await page.click('dialog .close');
  await page.waitForURL((u) => u.hash === '#place=3600047000');
  await related.waitFor();
  assert.ok(Math.abs((await page.locator('.recordScroll').evaluate((el) => el.scrollTop)) - y) < 3);
  await page.goBack();
  await page.waitForSelector('.recordSheet', { state: 'detached' });
  await page.goForward();
  await title.waitFor();
  await page.reload();
  assert.equal(await title.innerText(), 'Каменный мост');
});
