import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

test('Ссылки, фотографии и записи согласованы', () => {
  const data = (k) => JSON.parse(readFileSync(new URL('../data/' + k + '.json', import.meta.url)));
  const all = [...data('history').catalog, ...data('region').catalog],
    images = data('image-index'),
    descriptions = data('descriptions');
  assert.equal(all.length, 4217);
  assert.equal(new Set(all.map((x) => x.id)).size, all.length);
  assert.equal(all.filter((x) => x.lat && x.lon).length, 1807);
  assert.equal(all.filter((x) => images[x.image]).length, 860);
  assert.equal(Object.keys(images).length, 853);
  assert.ok(all.every((x) => descriptions[x.id]?.startsWith(x.title + ' — ')));
});
test('Автономный атлас в браузере', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1366, height: 800 },
    hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', (err) => {
    errors.push(err.message);
    console.error(err.message);
  });
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  page.setDefaultTimeout(4500);
  const click = async (selector) => {
    try {
      await page.locator(selector).first().click();
    } catch (e) {
      throw Error(selector + ' ' + e.message.slice(0, 350));
    }
  };
  const n = async () => Number((await page.innerText('#placeCount')).replace(/\s/g, ''));
  const close = () => click('dialog .close');
  const start = () => page.goto(new URL('../dist/Voronezh.html', import.meta.url).href);
  await start();
  assert.equal(await n(), 4217);
  await click('#cityOnly');
  assert.equal(await n(), 687);
  await click('#mapped');
  assert.equal(await n(), 654);
  await click('#unmapped');
  assert.equal(await n(), 33);
  await click('#rgClear');
  await click('#pageNext');
  await click('.placePin');
  assert.equal(await n(), 1);
  await click('#atlasBack');
  assert.equal(await page.inputValue('#placePage'), '40');
  await click('#pageBack');
  await click('#allEvents');
  assert.match(await page.innerText('#rgTotal'), /260/);
  for (const tab of ['library', 'renames', 'events', 'districts', 'local', 'catalog'])
    await click('[data-rg=' + tab + ']');
  await page.fill('#rgQuery', 'Костёнки');
  await click('[data-rid]');
  await close();
  await click('[data-nav=history]');
  await click('#hMore');
  await click('#rMode');
  await click('#hMore');
  await click('nav [data-nav=atlas]');
  await click('#storyMap');
  assert.equal(await page.locator('.pin').count(), 25);
  await click('#card [data-save]');
  await click('.openStory');
  await click('.pairLink');
  await click('[data-zoom="1"]');
  await close();
  await click('#pairRead');
  await click('[data-action=locate]');
  await click('#layers');
  await click('#scheme');
  await click('#schemeZoom');
  await close();
  await click('[data-plan="1910"]');
  await click('#hidePins');
  await click('#hidePins');
  await click('#planClose');
  await click('#walk');
  await click('dialog [data-stop="0"]');
  for (let i = 0; i < 8; i++) await click('#walkBar .primary');
  await click('dialog [data-action=endwalk]');
  await click('.backAtlas');
  await click('nav [data-nav=photos]');
  assert.equal(await page.locator('.tile').count(), 69);
  await click('[data-extra="0"]');
  await click('dialog [data-openobj]');
  await close();
  await click('[data-catalog=places]');
  assert.equal(await page.locator('.tile').count(), 25);
  await click('#wikiTab');
  await click('#wikiNext');
  await click('#wikiRows button');
  await close();
  await page.selectOption('#wikiArea', 'city');
  assert.match(await page.innerText('#matchCount'), /459/);
  await start();
  await click('nav [data-nav=saved]');
  assert.equal(await page.locator('.tile').count(), 1);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.keyboard.press('/');
  await page.fill('#fdQuery', 'Большая Дворянская');
  await page.selectOption('#fdFilters', 'renames');
  await click('.fdRow');
  await click('[data-oldaddr]');
  assert.equal(await page.inputValue('#rgQuery'), 'проспект Революции');
  await click('#findAll');
  await page.fill('#fdQuery', 'Каменный мост');
  await page.selectOption('#fdFilters', 'catalog');
  await click('.fdRow');
  await click('dialog [data-showpoint]');
  assert.equal(await n(), 1);
  await click('#rgClear');
  await click('#atlasOptions');
  for (const [label, total] of [
    ['Имперские объекты', 1360],
    ['Советские объекты', 458],
    ['Без изображений', 3351],
    ['До 1990 и после 1999', 13],
  ]) {
    await page.selectOption('#rgState', label);
    assert.equal(await n(), total);
  }
  await click('[data-rid="3630346000"]');
  assert.equal(await page.locator('dialog .timeViews img').count(), 3);
  await page
    .locator('dialog .timeViews img')
    .evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
  await close();
  await page.selectOption('#rgState', 'Фото в атласе');
  assert.equal(await n(), 866);
  await click('#unmapped');
  assert.equal(await n(), 98);
  await click('.placeDetails');
  await close();
  await click('#rgClear');
  await click('#storyMap');
  await click('[data-period="5"]');
  await click('#all');
  await click('.backAtlas');
  assert.deepEqual(errors, []);
});
