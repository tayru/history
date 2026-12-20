import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import regions from '../data/empire/index.json' with { type: 'json' };
import { mapLink, readRoute, regionName, dating } from '../src/mapRoute.mjs';

test('Адрес карты сохраняет фильтры, запрос, режим и карточку', () => {
  const route = readRoute('#region=07&view=timeline&map=1&photo=1&century=19&object=123456789012345');
  route.q = 'улица Мира № 1 & 2';
  assert.deepEqual(readRoute(mapLink(route)), route);
  assert.equal(readRoute('#region=..%2Fimages&object=xxx').id, 'all');
  assert.equal(readRoute('#region=90&object=Q2044007').object, 'Q2044007');
  assert.equal(readRoute('#region=36&view=other').view, 'map');
  assert.equal(dating('1800 г.').century, '18');
  assert.equal(dating('конец XVIII в., 1910 г.').marker, 'XVIII в.');
  assert.equal(dating('первая половина XIX века, 1856 год').marker, 'XIX в.');
  assert.equal(dating('X–XI вв.').marker, 'X–XI');
  assert.equal(dating('1801 г.').century, '19');
  assert.equal(dating('1897-1903 гг.').century, 'other');
  assert.equal(dating('нач. ХХ в.').century, '20');
});
async function openAtlas(t, hash) {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const archives = [],
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(14000);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://map.test') return route.abort();
    const relative = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (relative.endsWith('.gz')) archives.push(relative);
    return route.fulfill({ path: 'dist/web/' + relative });
  });
  await page.goto('https://map.test/' + hash, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.national .placeDetails');
  return { page, archives, errors };
}
test('Все региональные карты открывают свои архивы, включая объекты без фото', async (t) => {
  const { page, archives, errors } = await openAtlas(t, mapLink({ id: regions[0][0] }));
  for (const [id, , count] of regions) {
    if (id !== regions[0][0]) await page.selectOption('#rgArea', id);
    await page.waitForFunction(
      (key) =>
        document.querySelector('#rgArea')?.value === key &&
        document.querySelector('#rgRows[aria-busy=false] .placeRow') &&
        document.querySelector('#rgCanvas').width > 300,
      id
    );
    assert.equal(await page.innerText('.scopeTitle h2'), regionName(id));
    assert.equal(Number((await page.innerText('#placeCount')).replace(/\s/g, '')), count, id);
    assert.equal(new URL(page.url()).hash, mapLink({ id }));
    assert.ok(archives.includes('empire/' + id + '.gz'));
    assert.ok(archives.includes('regions/' + id + '/map.gz'));
    await page.waitForSelector('#rgScene[data-layer=region]');
  }
  assert.ok(!archives.includes('empire/all.gz'));
  assert.deepEqual(errors, []);
});
test('Связь карты, фотографий, хронологии и истории браузера', async (t) => {
  const { page, archives, errors } = await openAtlas(t, '#region=78');
  await page.locator('.placeDetails').first().click();
  await page.locator('#recordIntro h2').waitFor();
  const address = page.url(),
    title = await page.innerText('#recordIntro h2');
  assert.match(address, /#region=78&object=\d{15}$/);
  await page.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await page.innerText('#recordIntro h2'), title);
  await page.click('#dialog .close');
  await page.waitForURL('**/#region=78');
  await page.goForward();
  assert.equal(await page.innerText('#recordIntro h2'), title);
  await page.goBack();
  await page.fill('#rgQuery', 'спас на крови');
  await page.waitForFunction(() => document.querySelectorAll('.placeRow').length === 1);
  await page.click('nav [data-nav=photos]');
  await page.locator('.galleryTile button[data-rid]').first().click();
  await page.click('#dialog [data-showpoint]');
  await page.waitForSelector('.placePin[aria-pressed=true]');
  assert.equal(await page.inputValue('#rgQuery'), 'спас на крови');
  await page.click('nav [data-nav=timeline]');
  await page.waitForSelector('.dateMarker');
  // Строительство в 1883–1907 гг. пересекает границу веков.
  assert.ok(await page.locator('.timeBands button:has-text("XIX век")').isDisabled());
  await page.click('.timeBands button:has-text("Прочие")');
  assert.match(page.url(), /century=other/);
  assert.equal(await page.locator('.timeBands [aria-pressed=true]').count(), 1);
  assert.ok(page.url().includes('view=timeline'));
  await page.click('#regionPicker');
  await page.fill('#regionDirectory input', 'Магадан');
  await page.press('#regionDirectory input', 'Enter');
  await page.waitForURL('**/#region=49');
  await page.waitForSelector('.placeDetails');
  await page.setViewportSize({ width: 360, height: 740 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  assert.ok(!archives.includes('empire/all.gz'));
  assert.deepEqual(errors, []);
});
