import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { deflateRawSync, gunzipSync } from 'node:zlib';
import { transformSync } from 'esbuild';
import * as fflate from 'fflate';
import { publishedCatalogue } from '../src/catalogue.mjs';
import { inventory } from '../media-inventory.mjs';

test('Ссылки, фотографии и записи согласованы', () => {
  const data = (k) => JSON.parse(readFileSync(new URL('../data/' + k + '.json', import.meta.url)));
  const all = [...data('history').catalog, ...data('region').catalog],
    images = data('image-index'),
    descriptions = data('descriptions');
  assert.equal(all.length, 4334);
  assert.equal(new Set(all.map((x) => x.id)).size, all.length);
  const { coordinates } = data('research');
  const located = (x) => Number.isFinite(x?.lat) && Number.isFinite(x?.lon);
  assert.equal(all.filter(located).length, 1918);
  assert.equal(all.filter(x => located(x) || located(coordinates[x.id])).length, 2277);
  for (const id of ['3600000691', '3610065000', '3600385000', '3600148000']) {
    assert.ok(located(coordinates[id]) && coordinates[id].precise === 'yes', id);
    assert.ok(coordinates[id].url.startsWith('https://'), id);
  }
  assert.equal(all.filter((x) => images[x.image]).length, 860);
  assert.equal(Object.keys(images).length, 853);
  assert.ok(all.every((x) => descriptions[x.id]?.startsWith(x.title + ' — ')));
});
test('Адреса из перечня привязаны к регистрационному номеру, дома 48 и 48а разделены', () => {
  const data = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
  const research = data('research');
  const places = new Map([...data('history').catalog, ...data('region').catalog].map((o) => [o.id, o]));
  // В старом перечне № 360 привязан к Третьякам, а № 170 легко спутать с № 120.
  for (const [id, town, address, lat, lon] of [
    ['3630782000', 'Танцырей', 'улица Колхозоградская, 16Б', 51.3297565, 42.3695635],
    ['3630235000', 'Селявное', 'улица 9 Мая, 19в', 50.987004, 39.3499987],
  ]) {
    const place = places.get(id);
    assert.deepEqual([place.town, place.address], [town, address], id);
    const point = research.coordinates[id];
    assert.ok(Math.hypot(point.lat - lat, point.lon - lon) < 0.001, id);
  }
  assert.equal(new URL(research.governmentSource).hostname, 'www.govvrn.ru');
  for (const [id, source] of Object.entries(research.governmentAddresses)) {
    assert.match(source.reg, /^\d{15}$/);
    assert.equal(source.reg, places.get(id).reg, id);
    assert.ok(source.address && source.page > 0 && source.position > 0);
    assert.ok(!places.get(id).address && !research.addresses[source.reg], id);
  }
  const house = places.get('3630034001');
  const annex = research.coordinates['3630034002'];
  assert.ok(house.lat < annex.lat && house.lon > annex.lon);
  assert.ok(!research.landmarks['3630034002']);
  assert.equal(annex.precise, 'no');
  assert.equal(house.locationSource.lat, house.lat);
  assert.equal(house.locationSource.lon, house.lon);
});
test('Автономный атлас в браузере', async (t) => {
  const load = (k) => JSON.parse(readFileSync(new URL('../' + k + '.json', import.meta.url)));
  const { local, catalog, commons, photos: media } = inventory(load);
  assert.deepEqual([...media.get('images/3630803000.jpg').ids], ['3630804000']);
  assert.ok(local.has('3630804000') && !local.has('3630803000'));
  assert.ok(!local.has('3630139000') && !commons.has('3630139000'));
  assert.ok(commons.has('3600080000'));
  assert.ok(!commons.has('3600037000')); // Context image of the works, not the workshops.
  const points = load('data/research').coordinates;
  const shell = JSON.parse(readFileSync('dist/web/index.html', 'utf8').split('id="data">')[1].split('</script>')[0]);
  const visible = publishedCatalogue({
    ...shell, ...JSON.parse(gunzipSync(readFileSync('dist/web/voronezh.gz'))),
  });
  const mappedIds = new Set(visible.map((o) => o.id));
  assert.equal(mappedIds.size, shell.pilotInfo.count);
  assert.ok(visible.every((o) => local.has(o.id) && o.precise === 'yes' && o.story?.text));
  const countMapped = (ids) => [...ids].filter((id) => mappedIds.has(id)).length;
  const withoutPoint = [...local].filter((id) => !Number.isFinite(catalog.get(id).lat) && !points[id]);
  const city = load('data/history').catalog;
  const mappedCity = countMapped(city.map((o) => o.id));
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
  page.setDefaultNavigationTimeout(30000);
  const click = async (selector) => {
    try {
      await page.locator(selector).first().click();
    } catch (e) {
      throw Error(selector + ' ' + e.message.slice(0, 350));
    }
  };
  const n = async () => Number((await page.innerText('#placeCount')).replace(/\s/g, ''));
  const close = () => click('dialog .close');
  const start = async () => {
    await page.goto(new URL('../dist/Voronezh.html', import.meta.url).href);
    assert.deepEqual(await page.locator('.atlasScope button').allTextContents(), [
      'Россия',
      'Выбрать регион',
    ]);
    await page.click('#regionPicker');
    await page.click('#openVoronezh');
  };
  await start();
  assert.equal(await n(), mappedIds.size);
  await click('#info');
  assert.equal(await page.evaluate(() => location.hash), '#about');
  await page.reload();
  await page.waitForSelector('.about h2 + .byline');
  await close();
  await page.waitForFunction(() => location.hash === '#voronezh');
  await click('#toggleMap');
  assert.equal(await page.isVisible('#rgPanel'), false);
  await click('#listReturn');
  assert.equal(await page.isVisible('#rgPanel'), true);
  await click('#toggleMap');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#rgPanel');
  // Former north edge of the city basemap, Timiryazeva 17.
  await page.fill('#rgQuery', '3610013002');
  await click('[data-showpoint="3610013002"]');
  await click('#rgZoomIn');
  await click('#rgZoomIn');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#rgCanvas');
    const { width: w, height: h } = canvas;
    const pixels = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let built = 0;
    for (let i = 0; i < pixels.length; i += 40)
      if (pixels[i] === 220 && pixels[i + 1] === 211 && pixels[i + 2] === 191) built++;
    return built > (w * h) / 1000;
  });
  await click('#atlasBack');
  await click('#clearCompact');
  assert.equal(await page.locator('#centerView').count(), 0);
  await page.locator('#rgRows').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.locator('.placeRow').nth(40).waitFor({ state: 'attached' });
  await click('#listTop');
  assert.equal(await n(), mappedIds.size);
  await click('#cityOnly');
  assert.equal(await n(), mappedCity);
  assert.equal(await page.locator('#rgState').isVisible(), false);
  await click('#atlasOptions');
  assert.equal(await page.locator('#mapped,#unmapped').count(), 0);
  await click('#rgClear');
  await click('#listMode');
  await click('#pageNext');
  const before = await page.locator('.placePin').first().getAttribute('data-showpoint');
  await click('.placePin');
  assert.equal(await n(), mappedIds.size);
  assert.equal(
    await page.locator('.placePin[aria-pressed=true]').getAttribute('data-showpoint'),
    before
  );
  await page.locator('.placePin').nth(1).click();
  assert.equal(await page.locator('.placePin[aria-pressed=true]').count(), 1);
  await click('#atlasBack');
  assert.equal(await page.inputValue('#placePage'), '40');
  await click('#pageBack');
  await click('#allEvents');
  assert.match(await page.innerText('#rgTotal'), /293/);
  for (const tab of ['library', 'renames', 'events', 'districts', 'local', 'catalog'])
    await click('[data-rg=' + tab + ']');
  await page.fill('#rgQuery', 'Бобров');
  await click('[data-rid]');
  await close();
  assert.equal(await page.locator('nav [data-nav=history], nav [data-nav=walks]').count(), 0);
  assert.equal(await page.locator('.directoryGroup').count(), 2);
  await click('[data-rg=events]');
  await click('#cityChronicle');
  await click('#hMore');
  await click('#rMode');
  await click('#hMore');
  await click('nav [data-nav=atlas]');
  await click('#atlasOptions');
  await page.locator('.pilotShortcuts button').filter({ hasText: 'Архивные фото' }).click();
  assert.equal(await n(), visible.filter((o) => o.archive || o.regionArchive || o.imperialPhotos?.length).length);
  await page.locator('.pilotShortcuts button').filter({ hasText: 'Архивные фото' }).click();
  assert.equal(await page.locator('.mapActions button:visible').count(), 3);
  assert.equal(await page.locator('.layerMenu, #streetNames').count(), 0);
  await click('#atlasOptions');
  await click('#discoverPlaces');
  await click('.randomPlace');
  const firstPlace = page.url();
  await close();
  await click('.randomPlace');
  assert.notEqual(page.url(), firstPlace);
  await close();
  await click('[data-collection="baranov"]');
  assert.equal(await n(), 8);
  await click('#rgClear:visible, #clearCompact:visible');
  await click('#lostPlaces');
  assert.equal(await n(), visible.filter((o) => o.lost).length);
  await page.selectOption('#rgState', 'Несколько изображений');
  assert.equal(await n(), visible.filter((o) => o.lost && o.pictureCount > 1).length);
  await click('#rgClear:visible, #clearCompact:visible');
  await click('#atlasOptions');
  await click('#atlasPlans');
  assert.equal(await page.locator('#plans [data-plan]:visible').count(), 7);
  assert.equal(await page.locator('#plans .planDownload:visible').count(), 7);
  const proof = JSON.parse(readFileSync('data/source-audit.json')).evidence;
  for (const year of [1760, 1773, 1774, 1866, 1871, 1910, 1989]) {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      click('[data-plan="' + year + '"] + .planDownload'),
    ]);
    try {
      const file = readFileSync(await download.path());
      assert.equal(createHash('sha1').update(file).digest('hex'),
        proof.find((item) => item.file === year + '.jpg').originalSha1);
      assert.equal(await page.inputValue('.planBar .planChoices select'), '1871');
      assert.ok(await page.isVisible('#plans'));
    } finally {
      await download.delete();
    }
  }
  assert.equal(await page.locator('#plans [data-retro], .retroViewer iframe').count(), 0);
  await click('.viewSheet');
  await page.selectOption('.archiveNav select', '4');
  assert.equal(await page.locator('.retroViewer iframe').count(), 0);
  assert.match(await page.innerText('.retroViewer'), /нужен интернет/);
  await click('.sheetDialog .close');
  assert.equal(await page.isVisible('#plans'), true);
  await click('.backAtlas');
  await click('nav [data-nav=photos]');
  await click('#storyMap');
  // The offline build adds the dated monastery view to the 25 curated stories.
  assert.equal(await page.locator('.pin').count(), 26);
  assert.equal(await page.locator('.pin[aria-label*="Митрофановский монастырь"]').count(), 1);
  const photoPin = page.locator('.pin:not(.dot):not([aria-pressed=true]) img').first();
  await photoPin.hover();
  const initial = await photoPin.boundingBox();
  const selected = () => page.locator('.pin[aria-pressed=true]').getAttribute('aria-label');
  const name = await selected();
  await page.mouse.down();
  await page.mouse.move(initial.x + initial.width / 2 + 40, initial.y + initial.height / 2 + 30, {
    steps: 6,
  });
  await page.mouse.up();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.equal(await selected(), name);
  const moved = await photoPin.boundingBox();
  assert.ok(Math.abs(moved.x + moved.width / 2 - (initial.x + initial.width / 2) - 40) < 2);
  assert.equal(await page.locator('[data-save]').count(), 0);
  async function checkSupport() {
    const links = page.locator('dialog .supportSocial a');
    assert.deepEqual(await links.evaluateAll((nodes) => nodes.map((a) => a.href)), [
      'https://t.me/Society_Future',
      'https://vk.com/ob.community',
    ]);
  }
  await click('.openStory');
  await checkSupport();
  await click('.pairLink');
  await click('[data-zoom="1"]');
  await close();
  await click('#pairRead');
  await click('[data-action=locate]');
  await click('#layers');
  for (const year of [1760, 1773, 1774, 1866]) {
    await click('[data-plan="' + year + '"]');
    assert.equal(await page.inputValue('.planBar .planChoices select'), String(year));
    assert.equal(await page.locator('.sheetDialog').count(), 0);
    await click('.viewSheet');
    await page.locator('.sheetFull img').evaluate((img) => img.decode());
    await click('#enlargePlan');
    assert.ok(
      await page
        .locator('.sheetFull')
        .evaluate((v) => v.scrollWidth > v.clientWidth || v.scrollHeight > v.clientHeight)
    );
    await close();
  }
  await click('[data-plan="1989"]');
  await click('.viewSheet');
  await click('#schemeZoom');
  await click('.sheetMode button');
  assert.equal(await page.isVisible('#plans'), true);
  await click('#planClose');
  await page.waitForSelector('.transportBy');
  const tram = page.locator('.tramSwitch button').first();
  assert.equal(await tram.getAttribute('aria-pressed'), 'true');
  await click('.tramSwitch button:last-child');
  assert.equal(await tram.getAttribute('aria-pressed'), 'false');
  await tram.click();
  assert.equal(await tram.getAttribute('aria-pressed'), 'true');
  await click('.tramSwitch .trolley');
  assert.equal(await page.getAttribute('.tramSwitch .trolley', 'aria-pressed'), 'true');
  await page.selectOption('.planCompare', 'split');
  await page.fill('#opacity', '55');
  assert.equal(await page.innerText('.fadePlan output'), '55%');
  await click('.todaySwitch');
  assert.equal(await page.isVisible('.curtain'), false);
  await click('.restorePlan');
  assert.equal(await page.inputValue('.planCompare'), 'split');
  assert.equal(await page.inputValue('#opacity'), '55');
  assert.equal(await page.inputValue('.planChoices select'), '1989');
  await page.selectOption('.planCompare', 'ink');
  await click('.viewSheet');
  await page.waitForSelector('#schemeZoom');
  await close();
  await page.selectOption('.planCompare', 'fade');
  await click('#layers');
  await click('[data-plan="1910"]');
  for (let i = 0; i < 6; i++) await click('#minus');
  assert.ok(await page.isEnabled('#minus'));
  await click('#plus');
  assert.equal(await page.isVisible('#plans'), true);
  await click('#hidePins');
  await click('#hidePins');
  await click('#planClose');
  await click('.leavePlan');
  await click('#walk');
  await click('dialog [data-stop="0"]');
  await click('#layers');
  await click('[data-plan="1871"]');
  assert.equal(await page.isVisible('#plans'), true);
  await click('[data-plan="1910"]');
  assert.equal(await page.getAttribute('[data-plan="1910"]', 'aria-pressed'), 'true');
  await click('[data-plan="1871"]');
  await click('#planClose');
  assert.equal(await page.isVisible('#pins'), false);
  assert.equal(await page.isVisible('#walkBar'), false);
  for (const year of [1760, 1773, 1774, 1866, 1871, 1910]) {
    await page.selectOption('.planBar .planChoices select', String(year));
    assert.equal(await page.isVisible('.earlyPlan'), year <= 1774);
  }
  await page.fill('#opacity', '40');
  assert.equal(await page.innerText('.fadePlan output'), '40%');
  await click('.leavePlan');
  assert.ok(await page.isVisible('#walkBar'));
  for (let i = 0; i < 8; i++) await click('#walkBar .primary');
  await click('dialog [data-action=endwalk]');
  await click('.backAtlas');
  await click('nav [data-nav=photos]');
  assert.equal(await page.locator('.tile').count(), 71);
  assert.equal(await page.locator('#external a[href^="https://commons.wikimedia.org/"]').count(), 21);
  await click('#rail [data-period="6"]');
  assert.ok((await page.locator('#external a[href^="https://commons.wikimedia.org/"]').count()) > 0);
  await click('#all');
  await click('[data-extra="0"]');
  await click('dialog [data-openobj]');
  await close();
  await click('[data-catalog=places]');
  assert.equal(await page.locator('.tile').count(), 26);
  await click('#wikiTab');
  await click('#paired');
  assert.match(await page.innerText('#matchCount'), new RegExp('15 из ' + mappedIds.size + '$'));
  await click('#wikiRows .withImage');
  assert.equal(await page.getAttribute('.recordScroll', 'data-section'), 'photos');
  assert.ok(await page.isVisible('#recordMedia .thenNow'));
  await close();
  await click('#paired');
  for (const id of ['3610016000', '3600252000']) {
    await page.fill('#query', id);
    const card = page.locator('#wikiRows [data-openobj="' + id + '"]');
    await card.locator('img').evaluate((img) => img.decode());
    await click('#wikiRows .photoTerms button');
    assert.ok(await page.locator('#wikiRows .photoDisclosure a').count());
    await click('#wikiReset');
  }
  await click('#wikiNext');
  await click('#wikiRows button');
  await close();
  await page.selectOption('#wikiArea', 'city');
  assert.match(await page.innerText('#matchCount'), new RegExp('\\b' + mappedCity + '\\b'));
  await start();
  assert.equal(await page.locator('[data-nav=saved], [data-save]').count(), 0);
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
  assert.equal(await page.locator('dialog a[href*="map-voronezh_sputnik-1964"], dialog a[href*="mlat="], #histMap').count(), 0);
  await click('dialog [data-showpoint]');
  assert.equal(await page.inputValue('#rgQuery'), '');
  assert.equal(await n(), mappedIds.size);
  await click('.selectedTitle');
  await close();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.selectedTitle').count(), 0);
  assert.equal(await page.inputValue('#rgQuery'), 'проспект Революции');
  await click('#clearCompact');
  assert.deepEqual(await page.locator('.epochPicker button').allTextContents(), [
    'Все эпохи 980', 'До 1917 года 803', 'С 1917 года 151',
  ]);
  for (const [value, total, period] of [
    ['Дореволюционный', 803, 'Имперский'],
    ['С 1917 года', 151, 'Советский'],
    ['', mappedIds.size],
  ]) {
    await page.click('.epochPicker button[value="' + value + '"]');
    assert.equal(await n(), total);
    if (!value) continue;
    const valid = period === 'Имперский' ? ['Древность', 'Средневековье', 'Царство', 'Имперский'] : ['Советский', 'Современный'];
    const markers = await page.locator('.placeRow').evaluateAll(rows =>
      rows.map(r => [r.dataset.era, r.querySelector('.placeDetails').dataset.rid]));
    assert.ok(markers.length && markers.every(([era, id]) => valid.includes(era) ||
      (period === 'Имперский' && era === '' && ['3600352000', '3600352002'].includes(id))));
    await click('.placeRow[data-era="' + period + '"] .placeDetails');
    assert.equal(await page.locator('.recordSheet').getAttribute('data-period'), period);
    await checkSupport();
    const badge = page.locator('.recordDialog .recordEra [data-era="' + period + '"] .eraSymbol').first();
    assert.equal(await badge.getAttribute('viewBox'), '0 0 64 64');
    assert.equal(await badge.locator(period === 'Имперский' ? 'image' : 'g path').count(), 1);
    const arms = page.locator('.recordArms img');
    assert.equal(await arms.count(), 1);
    assert.match(await arms.getAttribute('alt'), period === 'Имперский' ? /Российской империи/ : /СССР/);
    await arms.evaluate((img) => img.decode());
    await close();
    if (period === 'Советский') {
      await page.fill('#rgQuery', '3630256000');
      assert.equal(await n(), 1);
      await click('.placeRow[data-era="Современный"] .placeDetails');
      const flag = page.locator('.recordDialog .recordEra [data-era="Современный"] .eraSymbol');
      assert.deepEqual(
        await flag.locator('rect[fill]:not([fill="none"])').evaluateAll((rows) => rows.map((r) => r.getAttribute('fill'))),
        ['#fff', '#0039a6', '#d52b1e']
      );
      assert.match(await page.innerText('.recordEra'), /2003/);
      await close();
      await page.fill('#rgQuery', '');
    }
  }
  await page.click('.epochPicker button[value="Дореволюционный"]');
  await click('.epochPicker button[value=""]');
  assert.equal(await n(), mappedIds.size);
  assert.equal(await page.locator('.mapActions button:visible').count(), 3);
  assert.equal(await page.locator('.layerMenu, #streetNames').count(), 0);
  await click('#mapKey');
  assert.equal(await page.innerText('dialog .about h2'), 'Как читать карту');
  assert.equal(await page.locator('dialog .keyLine .eraBadge:visible').count(), 6);
  assert.equal(await page.locator('dialog .keyLine [data-era="Революция"]').count(), 0);
  assert.equal(await page.locator('dialog .byline').count(), 0);
  await close();
  await click('#info');
  assert.equal(await page.innerText('dialog .about h2'), 'О проекте');
  assert.ok(await page.isVisible('dialog .about h2 + .byline'));
  const author = page.locator('dialog .about a[href="https://denisbrudanin.ru/"]');
  assert.match(await author.innerText(), /Денис Бруданин/);
  assert.equal(await author.getAttribute('rel'), 'noopener noreferrer');
  assert.equal(await page.locator('dialog .byline a').count(), 1);
  assert.equal(await page.locator('dialog .about a[href="https://zawb.ru/portfolio/"]').count(), 0);
  const support = page.locator('dialog .foot-support');
  assert.equal(await support.getAttribute('href'), 'https://xn----9sbbcmcea7ed5amrb4fk.xn--p1ai/');
  await support.scrollIntoViewIfNeeded();
  assert.equal(
    await support.locator('img').evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth;
    }),
    177
  );
  assert.equal(await page.locator('dialog .keyLine .eraBadge').count(), 6);
  assert.match(await page.innerText('dialog .about'), /опубликовано 980 мест/);
  await close();
  await click('#atlasOptions');
  for (const [label, total] of [
    ['Снимки с 2020 года', visible.filter((o) => o.recent).length],
    ['Несколько изображений', visible.filter((o) => o.pictureCount > 1).length],
    ['Фото до 1990 года и с 2000 года', visible.filter((o) => o.pair).length],
  ]) {
    await page.selectOption('#rgState', label);
    assert.equal(await n(), total);
  }
  await click('[data-rid="3600252000"]');
  assert.equal(await page.locator('dialog a[href*="map-voronezh_sputnik-1964"]').count(), 0);
  assert.equal(await page.locator('#recordMedia').count(), 0);
  assert.equal(await page.isVisible('#recordMedia'), false);
  assert.equal(
    await page.locator('.recordDialog .byline a[href="https://denisbrudanin.ru/"]').count(),
    1
  );
  await click('.recordCover');
  await page.waitForSelector('#photoViewer[open]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#photoViewer', { state: 'detached' });
  await click('.recordNav [data-section=photos]');
  assert.equal(await page.locator('dialog .thenNow img').count(), 2);
  assert.equal(await page.locator('dialog .timeViews img').count(), 3);
  await click('dialog .thenNow button');
  await page.waitForSelector('#photoViewer[open]');
  await page.keyboard.press('ArrowRight');
  assert.match(await page.innerText('.viewerBar'), /^2 из 6/);
  await click('.viewerImage');
  assert.equal(await page.getAttribute('.viewerZoom', 'aria-pressed'), 'false');
  await click('#photoViewer [aria-label="Увеличить вдвое"]');
  assert.equal(await page.getAttribute('.viewerZoom', 'aria-pressed'), 'true');
  await click('#photoViewer [aria-label="Уместить снимок"]');
  assert.equal(await page.getAttribute('.viewerZoom', 'aria-pressed'), 'false');
  await page.goBack();
  await page.waitForSelector('#photoViewer', { state: 'detached' });
  assert.equal(await page.isVisible('.recordDialog'), true);
  await page.goForward();
  await page.waitForSelector('#photoViewer[open]');
  assert.match(await page.innerText('.viewerBar'), /^2 из 6/);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#photoViewer', { state: 'detached' });
  assert.equal(await page.isVisible('.recordDialog'), true);
  await page
    .locator('dialog .thenNow img,dialog .timeViews img')
    .evaluateAll((imgs) => Promise.all(imgs.map((img) => img.decode())));
  await close();
  assert.equal(await page.locator('#rgState option[value="С фото"]').count(), 0);
  await click('#rgClear');
  assert.equal(await n(), mappedIds.size);
  await page.fill('#rgQuery', withoutPoint[0]);
  assert.equal(await n(), 0);
  assert.equal(await page.locator('.searchFullCatalog').count(), 0);
  assert.equal(await page.locator('[data-rid="' + withoutPoint[0] + '"]').count(), 0);
  await click('#rgClear:visible, #clearCompact:visible');
  assert.equal(await page.locator('.mapActions button:visible').count(), 3);
  assert.equal(await page.locator('.layerMenu, #streetNames').count(), 0);
  await click('nav [data-nav=photos]');
  await click('#storyMap');
  // Only periods with photos are selectable. The offline edition has no 1940s previews.
  assert.equal(await page.locator('#rail [data-period="5"]').count(), 0);
  await click('#rail [data-period="1"]');
  assert.equal(await page.locator('.pin').count(), 1);
  await click('#all');
  assert.equal(await page.locator('.pin').count(), 26);
  await click('.backAtlas');
  assert.deepEqual(errors, []);
});
test('Подробная карта покрывает исходные точки и захоронение № 90, областной слой — новые места', () => {
  const read = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
  const tiles = read('metro');
  const points = read('research').coordinates;
  const area = read('area');
  // Only these new records fall outside the z14 extract. Exercise the same
  // offline z11 rendering path as the application, keeping all prior checks.
  const memorials = {
    '3631255000': 'https://www.openstreetmap.org/node/1556825092',
    '3631256000': 'https://www.openstreetmap.org/node/1312764788',
  };
  const regional = new Set([
    ...Object.keys(memorials),
    '3632647000',
    '3630413000',
    '3630924000',
    '3600402001',
    '3630330002',
    '3630330003',
    '3630348001',
    '3631357000',
    '3631822000',
    '3631843000',
    '3631844000',
    '3632283000',
  ]);
  const board = points['3632016000'];
  assert.equal(new URL(board.url).hostname, 'pravo.riavrn.ru');
  assert.equal(new URL(board.url).hash, '#page=36');
  assert.ok(Math.abs(board.lat - 50.59710) < 0.0001 && Math.abs(board.lon - 39.72677) < 0.0001);
  const blocks = {};
  const code = transformSync(readFileSync(new URL('../src/geometry.js', import.meta.url), 'utf8'), {
    format: 'cjs',
  }).code;
  const mod = {};
  class Path {
    lines = 0;
    moveTo() {}
    lineTo() {
      this.lines++;
    }
  }
  const modules = { './data': { geo: { blocks }, onPilot: (fn) => fn() }, fflate };
  new Function('module', 'require', 'Path2D', code)(mod, (key) => modules[key], Path);
  const noop = () => {};
  const ctx = {
    getTransform: () => ({ a: 1 }),
    save: noop,
    restore: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    translate: noop,
    scale: noop,
  };
  for (let i = 18; i <= 24; i++) for (let j = -15; j <= -11; j++) assert.ok(tiles[[i, j]]?.data.length);
  for (const item of [...read('history').catalog, ...read('region').catalog]) {
    const place = points[item.id] || item;
    if (!Number.isFinite(place.lat) || !Number.isFinite(place.lon)) continue;
    const x = Math.floor(((place.lon + 180) / 360) * 16384) - 9976;
    const y =
      Math.floor((1 - Math.asinh(Math.tan((place.lat * Math.PI) / 180)) / Math.PI) * 8192) - 5436;
    const key = 'r' + Math.floor((x + 9976) / 8) + ',' + Math.floor((y + 5436) / 8);
    assert.ok(area[key]?.data.length, item.id);
    if (x >= -2 && x < 3 && y >= -3 && y < 3) continue;
    if (regional.delete(item.id)) {
      if (item.id === '3632647000') {
        assert.equal(place.url, 'https://pravo.riavrn.ru/upload/iblock/8e4/tlf5czzhs7t6gnzwly8gz2fc70gqjfz2.pdf#page=3');
        assert.equal(place.precise, 'yes');
      } else if (item.id === '3630413000') {
        assert.equal(place.url, 'https://pravo.riavrn.ru/upload/iblock/c8c/bu20jeuwjlee5bpkzo15z69xgftb2ctm.pdf#page=3');
        assert.equal(place.precise, 'yes');
      } else if (item.id === '3630924000') {
        assert.equal(place.url, 'https://pravo.riavrn.ru/upload/iblock/2f0/yf1s562jnkm4qcjmnrhctwq0l9u8bgnx.pdf#page=3');
        assert.equal(place.precise, 'yes');
      } else if (memorials[item.id]) {
        assert.equal(place.url, memorials[item.id]);
        assert.equal(place.precise, 'no');
      } else assert.match(place.url, /ru-monuments\.toolforge\.org/);
      blocks[key] = deflateRawSync(JSON.stringify(area[key])).toString('base64');
      const scale = 3 / 64;
      let drawn = false;
      mod.exports.paintTiles(ctx, -x * 4096 * scale, -y * 4096 * scale, scale, 192, 192, (paths) => {
        drawn = paths.some((p) => p.lines > 0);
      });
      assert.ok(drawn, item.id);
    } else assert.ok(tiles[[x, y]]?.data.length, item.title + ' ' + item.address);
  }
  assert.equal(regional.size, 0);
});

test('У кадров фотоисторий и дополнительных фотографий явно указаны автор и условия', () => {
  const data = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
  const { places, credits } = data('photos');
  for (const { frames } of places) {
    for (const [id] of frames) {
      const [author, license] = credits[id] || [];
      assert.ok(author && license, String(id));
    }
  }
  for (const [id, , , , , , author, license, url] of data('supplement').extra) {
    assert.ok(
      author && license && (license === 'Public domain' || url?.startsWith('https://')),
      String(id)
    );
  }
});

test('Карты RetroMap загружаются по одной только после выбора', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 375, height: 760 } });
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(30000);
  await page.route('https://retromap.ru/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: 'map' })
  );
  await page.goto(new URL('../dist/Voronezh.html?plans=all', import.meta.url).href);
  const click = (selector) => page.locator(selector).click();
  assert.equal(await page.locator('iframe').count(), 0);
  assert.equal(await page.locator('#plans [data-plan]').count(), 7);
  await click('.viewSheet');
  for (let i = 0; i < 16; i++) {
    await page.selectOption('.archiveNav select', String(i));
    if (i === 0)
      assert.deepEqual(await page.locator('.sketchLinks a').evaluateAll((a) => a.map((l) => l.hash)), [
        '#place=3610010000',
      ]);
    assert.equal(await page.isVisible('.sheetMode button'), [1, 2, 3, 5, 6, 7, 15].includes(i));
  }
  const codes = [
    '14186023',
    '14191920',
    '14192824',
    '14193712',
    '14194210',
    '141950',
    '1419648',
    '14198217',
  ];
  for (const [i, code] of codes.entries()) {
    await page.selectOption('.archiveNav select', String([4, 8, 9, 10, 11, 12, 13, 14][i]));
    const url = `https://retromap.ru/${code}_51.657968,39.197845`;
    assert.equal(await page.getAttribute('.retroViewer iframe', 'src'), url + '&p=50&h=0');
    assert.equal(await page.getAttribute('.retroViewer a:last-child', 'href'), url + '&w=sm');
  }
  await page.selectOption('.retroPosition select', 'atlas');
  const pos = await page.getAttribute('.retroViewer iframe', 'src');
  assert.match(pos, /14198217_51\.\d{5},39\.\d{5}&p=50/);
  await click('.archiveNav button:first-child');
  assert.equal(
    await page.getAttribute('.retroViewer iframe', 'src'),
    pos.replace('14198217', '1419648')
  );
  await page.selectOption('.retroPosition select', 'city');
  await click('.archiveNav button:last-child');
  await click('.archiveNav button:last-child');
  await page.locator('#schemeZoom').waitFor();
  await click('.archiveNav button:first-child');
  await page.locator('.retroViewer iframe').waitFor();
  await click('.sheetDialog .close');
  assert.equal(await page.locator('.retroViewer iframe').count(), 0);
  assert.equal(await page.locator('#plans [data-plan]:visible').count(), 7);
});

test('Подпись фото и публичный раздел прав на телефоне', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 375, height: 760 } });
  page.setDefaultTimeout(9000);
  page.setDefaultNavigationTimeout(30000);
  await page.goto(new URL('../dist/Voronezh.html#place=3630190000', import.meta.url).href);
  const btn = page.locator('dialog .photoTerms button:visible').first();
  await btn.click();
  const details = page.locator('.photoDisclosure:visible').first();
  assert.ok(await details.locator('a[href*="commons.wikimedia.org"]').count());
  assert.ok(await details.locator('a[href*="creativecommons.org"]').count());
  await btn.click();
  assert.equal(await details.count(), 0);
  await page.goto(new URL('../dist/Voronezh.html#rights', import.meta.url).href);
  await page.reload();
  assert.equal(await page.locator('dialog h2').first().innerText(), 'Источники и права');
  assert.equal(await page.locator('dialog a[href$="transport-1989.geojson"]').count(), 1);
});
