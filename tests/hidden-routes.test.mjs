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
  await page.click('.viewSheet');
  await page.selectOption('.archiveNav select', '0');
  await page.waitForSelector('.sketchLinks');
  assert.deepEqual(
    await page.locator('.sketchLinks a').evaluateAll((links) => links.map((link) => link.hash)),
    ['#place=3610010000']
  );
  assert.deepEqual(errors, []);
});

test('Изваяния открываются в музее, старые ссылки на эпохи ведут к общей выдаче', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 800 } });
  page.setDefaultTimeout(10000);
  const base = new URL('../dist/Voronezh.html', import.meta.url).href;
  await page.goto(base + '#place=3640055000');
  await page.waitForURL(base + '#place=3600335000');
  assert.match(await page.innerText('#recordIntro h2'), /Здание школы слепых/);
  assert.match(await page.innerText('.recordEra'), /1901–1902/);
  const exhibit = page.locator('.museumExhibit');
  assert.match(await exhibit.innerText(), /XII–XIII вв. · Средневековье/);
  assert.match(await exhibit.innerText(), /CC BY-SA 4.0/);
  await exhibit.locator('img').evaluate((img) => img.decode());
  await exhibit.getByRole('button', { name: /Увеличить фото/ }).click();
  await page.waitForSelector('#photoViewer[open]');
  assert.match(await page.innerText('#photoViewer'), /Половецкие каменные бабы/);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#photoViewer', { state: 'detached' });
  await page.click('.recordNav [data-section=photos]');
  assert.equal(await page.locator('#recordMedia img[alt="Половецкие каменные бабы"]').count(), 1);
  await page.click('dialog .close');
  await page.fill('#rgQuery', 'Половецкие каменные бабы');
  assert.equal(await page.innerText('#placeCount'), '1');
  assert.match(await page.innerText('[data-rid="3600335000"]'), /Краеведческий музей/);
  await page.fill('#rgQuery', 'Елизавета Милицына');
  await page.waitForSelector('[data-rid="3600528000"]');
  await page.goto(base + '#place=3610015000');
  await page.waitForURL(base + '#place=3600528000');
  await page.waitForSelector('.burialNote summary');
  const graves = page.locator('.burialNote');
  assert.equal(await graves.count(), 3);
  const nikitin = graves.filter({ hasText: 'Иван Никитин' });
  await nikitin.locator('summary').click();
  assert.match(await nikitin.innerText(), /1863 году.*установили/);
  await nikitin.locator('img').evaluate(img => img.decode());
  await nikitin.getByRole('button', { name: /Увеличить фото/ }).click();
  await page.waitForSelector('#photoViewer[open]');
  assert.match(await page.innerText('#photoViewer'), /Никитина/);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#photoViewer', { state: 'detached' });
  await page.click('dialog .close');
  // Keep the first map link a cold start, then follow bookmarks in the same offline document.
  const map = base + '?check=bookmarks';
  for (const before of ['Царство', 'Имперский']) {
    await page.goto(map + '#vrn=51.66,39.2,15&era=' + encodeURIComponent(before));
    assert.equal(await page.getAttribute('.epochPicker button[aria-pressed=true]', 'value'), 'Дореволюционный');
    assert.equal(await page.innerText('#placeCount'), '803');
  }
  await page.goto(map + '#vrn=51.66,39.2,15&era=' + encodeURIComponent('Революция'));
  assert.equal(await page.getAttribute('.epochPicker button[aria-pressed=true]', 'value'), 'С 1917 года');
  assert.equal(await page.innerText('#placeCount'), '151');
  await page.goto(map + '#vrn=50.86,39.07,15&era=' + encodeURIComponent('Революция') +
    '&focus=3600217000');
  assert.equal(await page.getAttribute('.epochPicker button[aria-pressed=true]', 'value'), 'Дореволюционный');
  await page.goto(map + '#place=3600217000');
  await page.waitForSelector('.recordEra .eraBadge');
  assert.equal(await page.locator('.recordEra .eraBadge').count(), 1);
  assert.match(await page.innerText('.recordEra'), /1913.*Провозглашение советской власти.*1917/s);
  for (const [id, filter] of [['3630029001', 'Дореволюционный'], ['3630258000', 'С 1917 года']]) {
    await page.goto(map + '#vrn=51.66,39.2,15&era=' + encodeURIComponent('Современный') +
      '&focus=' + id);
    assert.equal(await page.getAttribute('.epochPicker button[aria-pressed=true]', 'value'), filter);
    await page.waitForSelector('.selectedTitle');
  }
  await page.goto(map + '#vrn=51.66,39.2,15&era=' + encodeURIComponent('Революция') +
    '&focus=3600078000');
  assert.equal(await page.getAttribute('.epochPicker button[aria-pressed=true]', 'value'), 'Дореволюционный');
  assert.match(await page.innerText('.selectedTitle'), /Увечный воин/);
  await page.goto(map + '#place=3600078000');
  await page.waitForSelector('.recordEra .eraBadge');
  assert.equal(await page.locator('.recordEra .eraBadge').count(), 1);
  assert.match(await page.innerText('.recordEra .datedEra'), /Российская Империя.*1915–1917/s);
  assert.match(await page.innerText('.recordEra small'), /1918 году здесь открыли кинематограф/);
  await page.goto(map + '#place=3610029002');
  await page.waitForSelector('.recordEra .eraBadge');
  assert.equal(await page.locator('.recordEra .eraBadge').count(), 1);
  assert.match(await page.innerText('.recordEra'), /1712–1720.*Строительство каменного храма.*1749–1755.*колокольни/s);
  await page.goto(map + '#place=3630211000');
  await page.waitForSelector('#recordIntro h2:has-text("Вантит")');
  assert.match(await page.innerText('#recordIntro .etop'), /Археология/iu);
  assert.match(await page.innerText('.recordSheet figcaption'), /Dr Jorgen.*CC0.*Лысая гора.*курганы не различимы/s);
});

test('Маленькие фото не заменяют оригинал в карточке, недоступная миниатюра восстанавливается', async t => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 375, height: 740 }, isMobile: true });
  page.setDefaultTimeout(7500);
  let rejected, failed = 0;
  await page.route('**/*', route => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== 'https://atlas.test') return route.abort();
    if (pathname.startsWith('/previews/')) rejected ??= pathname;
    if (pathname === rejected) {
      failed++;
      return route.abort();
    }
    return route.fulfill({ path: 'dist/voronezh/' + (pathname.slice(1) || 'index.html') });
  });
  await page.goto('https://atlas.test/');
  const thumb = page.locator('.placeDetails img[src^="previews/"]').first();
  await thumb.waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('.placeDetails img')].some(img =>
    img.dataset.preview?.startsWith('previews/') && img.getAttribute('src') === img.dataset.preview.slice(9) && img.naturalWidth
  ));
  assert.equal(failed, 1);
  await thumb.evaluate(img => img.decode());
  assert.ok(await thumb.evaluate(img => Math.max(img.naturalWidth, img.naturalHeight) <= 256));
  await thumb.click();
  await page.waitForFunction(() => document.querySelector('.recordCover img')?.naturalWidth > 256);
  assert.ok(!(await page.locator('.recordCover img').first().getAttribute('src')).startsWith('previews/'));
});
