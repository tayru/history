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
  page.setDefaultNavigationTimeout(30000);
  await page.goto(new URL('../dist/Voronezh.html', import.meta.url).href);
  await page.click('#regionPicker');
  await page.click('#openVoronezh');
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
  page.setDefaultNavigationTimeout(30000);
  const url = new URL('../dist/Voronezh.html', import.meta.url).href;
  await page.goto(url);
  await page.click('#regionPicker');
  await page.click('#openVoronezh');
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
  assert.equal(await page.locator('dialog [data-read], #histMap, #recordIntro .streetLink').count(), 0);
  const cover = page.locator('.recordCover img');
  const firstSrc = await cover.getAttribute('src');
  await page.click('.coverNext');
  assert.notEqual(await cover.getAttribute('src'), firstSrc);
  await page.keyboard.press('ArrowLeft');
  assert.ok(await cover.getAttribute('src') === firstSrc);
  assert.equal(await title.innerText(), 'Каменный мост');
  // The bridge's only related place is incomplete. It must not leave an empty group.
  assert.equal(await page.locator('.linked [data-openobj]').count(), 0);
  assert.equal(await page.getByText('Связанные объекты', { exact: false }).count(), 0);
  await page.goBack();
  await page.waitForSelector('.recordSheet', { state: 'detached' });
  await page.goForward();
  await title.waitFor();
  await page.reload();
  assert.equal(await title.innerText(), 'Каменный мост');

  await page.goto(url + '#place=3640015000');
  await page.waitForSelector('#recordIntro [data-showpoint="3640015000"]');
  assert.equal(await page.locator('.recordSheet .linked, #histMap').count(), 0);
  assert.doesNotMatch(await page.innerText('.recordSheet'), /снимки поблизости|Карта OSM/);
  await page.goto(url + '#place=3640015001');
  await page.waitForSelector('.recordSheet', { state: 'detached' });
  assert.equal(new URL(page.url()).hash, '#voronezh');
  await page.waitForSelector('#cityOnly');
});

test('Два места в группе и доступ к общей записи', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  for (const [lon, lat, ids, joint] of [
    [40.5615925, 49.9340175, ['3630583000', '3630583001'], null],
    [39.2001924, 51.6690419, ['3630120001', '3630120002'], '3630120000'],
  ])
    for (const width of [1366, 360]) {
      const page = await browser.newPage({
        offline: true,
        viewport: { width, height: 800 },
        hasTouch: true,
      });
      page.setDefaultTimeout(4000);
      page.setDefaultNavigationTimeout(30000);
      await page.addInitScript(
        ([lng, latitude]) => {
          const X = (((lng + 180) / 360) * 256 - 155) * 4096;
          const Y = ((1 - Math.asinh(Math.tan((latitude * Math.PI) / 180)) / Math.PI) * 128 - 83) * 4096;
          sessionStorage.setItem('atlas-view-v1', JSON.stringify({ X, Y, S: 36 }));
        },
        [lon, lat]
      );
      await page.goto(new URL('../dist/Voronezh.html', import.meta.url).href);
      await page.click('#regionPicker');
      await page.click('#openVoronezh');
      const canvas = page.locator('#rgCanvas');
      await canvas.hover();
      await page.waitForFunction(() => document.querySelector('#rgCanvas').width > 300);
      if (width === 360) await canvas.tap();
      else await canvas.click();
      await page.waitForSelector('.mapStack');
      assert.equal(await page.locator('[data-stack-id]').count(), 2);
      if (joint) {
        await page.click('.overviewLink:has-text("Оба дома")');
        await page.waitForSelector('dialog[open]');
        assert.equal(await page.evaluate(() => location.hash), '#place=' + joint);
        await page.click('dialog .close');
      } else assert.equal(await page.locator('.overviewLink').count(), 0);
      for (const id of ids) {
        await page.click('[data-stack-id="' + id + '"]');
        await page.waitForSelector('dialog[open]');
        assert.equal(await page.evaluate(() => location.hash), '#place=' + id);
        await page.click('dialog .close');
      }
      await page.click('.stackTitle button[aria-label="Скрыть список группы"]');
      await page.waitForSelector('.mapStack', { state: 'detached' });
      const box = await canvas.boundingBox();
      await canvas.click({ position: { x: box.width / 2, y: box.height / 2 + 18 } });
      await page.waitForSelector('.mapStack');
      await page.click('#atlasBack');
      await page.waitForSelector('.mapStack', { state: 'detached' });
      await page.close();
    }
});

test('Свайп обложки, увеличение и возврат к выбранному кадру', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 }, offline: true, isMobile: true, hasTouch: true,
  });
  await page.goto(new URL('../dist/Voronezh.html#place=3610022000', import.meta.url).href);
  const cover = page.locator('.recordCover img');
  await cover.evaluate((img) => img.decode());
  const { x, y, width, height } = await cover.boundingBox();
  const client = await page.context().newCDPSession(page);
  for (const [type, offset] of [['touchStart', .8], ['touchMove', .5], ['touchMove', .2], ['touchEnd', 0]]) {
    await client.send('Input.dispatchTouchEvent', {
      type, touchPoints: offset ? [{ x: x + width * offset, y: y + height / 2 }] : [],
    });
  }
  await page.waitForSelector('.coverCount:text-matches("^2 из")');
  assert.equal(await page.locator('#photoViewer').count(), 0);
  await page.tap('.recordCover');
  await page.waitForSelector('#photoViewer[open]');
  assert.match(await page.innerText('.viewerBar'), /^2 из/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#photoViewer', { state: 'detached' });
  assert.match(await page.innerText('.coverCount'), /^3 из/);
  assert.equal(await page.locator('.recordSheet .streetLink, .recordSheet [data-read]').count(), 0);
});

test('Листание мышью и перетаскивание увеличенной фотографии работают раздельно', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 }, offline: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('../dist/Voronezh.html#place=3600047000', import.meta.url).href);
  const drag = async (target, dx, dy = 0) => {
    const rect = await page.locator(target).boundingBox();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.mouse.up();
  };
  await page.waitForSelector('.recordCover img');
  await drag('.recordCover', -120);
  assert.match(await page.innerText('.coverCount'), /^2 из /);
  assert.equal(await page.locator('#photoViewer').count(), 0);
  await page.click('.recordCover');
  await page.waitForSelector('.viewerZoom:enabled');
  const zoom = page.locator('.viewerZoom');
  const stage = page.locator('.viewerStage');
  await stage.click({ position: { x: 4, y: 4 } });
  assert.equal(await zoom.getAttribute('aria-pressed'), 'false');
  assert.notEqual(await page.locator('.viewerImage img').evaluate(el => getComputedStyle(el).cursor), 'zoom-in');
  await drag('.viewerStage', 100);
  assert.match(await page.innerText('.viewerPosition'), /^1 из /);
  await page.waitForSelector('.viewerZoom:enabled');
  await page.keyboard.press('+');
  assert.equal(await zoom.getAttribute('aria-pressed'), 'true');
  const scroll = () => stage.evaluate(el => [el.scrollLeft, el.scrollTop]);
  const start = await scroll();
  await drag('.viewerStage', -80, -45);
  const moved = await scroll();
  assert.ok(moved[0] > start[0] && moved[1] > start[1]);
  assert.match(await page.innerText('.viewerPosition'), /^1 из /);
  await page.keyboard.press('0');
  assert.deepEqual(await scroll(), [0, 0]);
  await page.click('.viewerPrev');
  const [last, count] = (await page.innerText('.viewerPosition')).split(' из ');
  assert.equal(last, count);
  await page.click('.viewerNext');
  assert.match(await page.innerText('.viewerPosition'), /^1 из /);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#photoViewer', { state: 'detached' });
  assert.deepEqual(errors, []);
});
