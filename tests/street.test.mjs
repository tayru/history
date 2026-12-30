import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { prepareCatalogue } from '../src/catalogue.mjs';
import { publicationGaps } from '../src/catalogVisibility.mjs';
import { addressIndex, oldNamesIndex } from '../src/address.mjs';
import { recordDates } from '../src/period.mjs';
import { streetLines, streetView } from '../src/streetLines.mjs';
import { streetRecords } from '../src/street.mjs';
import { collectionViews, oldViews } from '../src/oldViews.mjs';
import { hasPhotoSource } from '../src/photoSources.mjs';
import { placesNear, geographicPoint } from '../src/nearby.mjs';

const data = (key) => JSON.parse(readFileSync('data/' + key + '.json', 'utf8'));
const regional = process.env.ATLAS_TEST_REGION === '1';
const webRoot = regional ? 'dist/voronezh/' : 'dist/web/';
const hiddenPlaces = new Map([
  ['3600000390', ['photo']],
  ['3630171000', ['photo']],
  ['3630712000', ['coordinates', 'photo']],
  ['3630315000', ['approximate', 'photo']],
]);
test('Скрытые карточки сохраняют датировки, описания и ссылки в архиве', () => {
  const html = readFileSync(webRoot + 'index.html', 'utf8');
  const { images } = JSON.parse(html.split('id="data">')[1].split('</script>')[0]);
  const archive = JSON.parse(gunzipSync(readFileSync(webRoot + 'voronezh.gz')));
  const { fullCatalog, cat } = prepareCatalogue(archive, images);
  const entries = new Map(fullCatalog.map((o) => [o.id, o]));
  for (const [id, gaps] of hiddenPlaces) {
    assert.ok(entries.has(id), id);
    assert.deepEqual(publicationGaps(entries.get(id)), gaps, id);
    assert.ok(!cat.some((o) => o.id === id), id);
  }
  const school = entries.get('vrn-shkolny');
  assert.ok(cat.includes(school));
  assert.equal(school.preview.src, 'collection/79014835.jpg');
  assert.equal(school.preview.credit[0], 'Kemal KOZBAEV');
  assert.equal(school.preview.credit[1], 'CC BY-SA 4.0');
  assert.match(archive.descriptions[school.id], /информационный стенд/);
  assert.match(school.year, /2005/);
  assert.equal(new URL(school.story.url).hostname, 'vestivrn.ru');
  const grave = entries.get('3600000390');
  assert.equal(grave.precise, 'yes');
  assert.equal(grave.locationSource.reg, grave.reg);
  assert.equal(grave.story.url, grave.regionUrl);
  assert.match(grave.story.url, /q=4273$/);
  assert.match(grave.story.text, /мае 1919/);
  assert.deepEqual(entries.get('3630171000').dates.map((d) => d.date), ['1919 г.', '1943 г.']);
  const bank = entries.get('3630713000');
  assert.match(bank.year, /1869/);
  assert.match(bank.yearNote, /концу XIX века/);
  assert.match(bank.story.url, /q=4088$/);
  assert.ok(bank.regionArchive);
  assert.ok(cat.includes(bank));
  assert.equal(bank.locationSource.reg, bank.reg);
  assert.equal(bank.preview.src, 'collection/197522836.jpg');
  assert.match(bank.locationSource.url, /way\/700466904$/);
  assert.ok(!entries.get('3630315000').views.length);
});
test('Номер дома учитывает литеры и старые названия, поиск по году остаётся текстовым', () => {
  const city = 'Воронеж';
  const { catalog, events } = data('history');
  const region = data('region');
  for (const o of catalog) o.area = city;
  const search = addressIndex([...catalog, ...region.catalog], region.renames, city);
  const ids = (q) => [...search(q)].map((o) => o.id);
  for (const q of [
    'проспект Революции 18',
    'пр-т Революции, д. 18',
    'Воронеж, Революции 18',
    'Большая Дворянская, 18',
    'Воронежъ, Б. Дворянская ул., 18',
  ]) {
    assert.deepEqual(ids(q), ['3630023000'], q);
  }
  assert.deepEqual(ids('Революции проспект 18E'), ['3610022000']);
  assert.deepEqual(ids('просп. Революции, 18 е'), ['3610022000']);
  assert.deepEqual(ids('проспект Революции 99'), []);
  assert.deepEqual(ids('проспект Революции 42/44'), ['3600075000']);
  // Павловск stores the corner as «проспект Революции, 12 / улица 1 Мая».
  assert.deepEqual(ids('проспект Революции 12').sort(), ['3600000523', '3600022000', '3600022002']);
  assert.deepEqual(ids('Воронеж, проспект Революции 12').sort(), ['3600022000', '3600022002']);
  assert.deepEqual(ids('Павловск, проспект Революции 12'), ['3600000523']);
  for (const q of ['1918', 'проспект Революции 1918', '3630023000', 'Каменный мост'])
    assert.equal(search(q), null);
  assert.equal(streetRecords(catalog).length, 46);
  for (const e of events.filter((e) => e.objectId)) {
    assert.ok(
      catalog.some((o) => o.id === e.objectId),
      e.title
    );
    assert.ok(e.sources.length && e.sources.every((k) => dataSources[k]?.[1]), e.title);
  }
});
const dataSources = data('history').sources;
test('Дореволюционные фото сторонних архивов остаются ссылками на конкретные материалы', () => {
  const guide = 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent('Спутник_пассажира_по_юго-восточным_железным_дорогам._Выпуск_1.pdf') + '?page=';
  const museum = new Map([
    [guide + 93, '3600268000'],
    [guide + 107, '3610008000'],
    [guide + 108, '3610015000'],
    [guide + 121, '3610021000'],
    [guide + 164, '3610035006'],
    [guide + 166, '3610035000'],
    [guide + 185, '3600000532'],
    ['https://museum-vrn.ru/eksponats/eksponat-7970/', '3600047000'],
    ['https://voronezhliter.ru/kollekcii/eksponat-20571/', '3610016000'],
    ['https://www.voronezhliter.ru/files/catalogs/katalog-bunin.pdf#page=64', '3630002000'],
  ]);
  const archive = data('imperial-photos');
  for (const [url, id] of museum) assert.ok(archive[id]?.some((link) => link.url === url));
  const ids = new Set([...data('history').catalog, ...data('region').catalog].map((x) => x.id));
  for (const [id, links] of Object.entries(archive)) {
    assert.ok(ids.has(id));
    assert.equal(new Set(links.map((l) => l.url)).size, links.length);
    for (const { title, url } of links) {
      assert.ok(title);
      if (museum.has(url)) {
        assert.equal(id, museum.get(url));
        continue;
      }
      assert.match(url, /^https:\/\/(?:(?:pastvu\.com\/p|russiainphoto\.ru\/photos)\/\d+\/?|commons\.wikimedia\.org\/\?curid=\d+)$/);
    }
  }
});
test('Обычная ссылка в справке и соседние кадры не считаются фотоисточниками', () => {
  assert.equal(hasPhotoSource({ story: { url: 'https://example.org/' }, hasNearby: true }), false);
  assert.ok(hasPhotoSource({ story: { sourceHasPhoto: true } }));
  assert.ok(hasPhotoSource({ domophotoBuilding: 122215 }));
  assert.ok(hasPhotoSource({ story: { photoReport: { url: 'https://example.org/' } } }));
});
test('Для исторических видов нужны проверенные локальные файлы и подписи', () => {
  const proofs = data('pd-review');
  const approved = Object.values(data('collection')).flat().filter((v) => collectionViews.has(v.file));
  assert.equal(approved.length, 15);
  for (const v of approved) {
    const proof = proofs['collection/' + v.file + '.jpg'];
    assert.equal(proof.source, v.url);
    assert.equal(v.license, 'Public domain');
    assert.match(proof.template, /^PD-/);
    assert.ok(proof.revision && proof.originalSha1 && proof.copySha256 && v.author && v.date);
  }
  const [a, b] = approved;
  const copy = { ...a, src: 'first.jpg' };
  assert.equal(oldViews([], {}, { one: [copy], two: [copy, b] }).length, 1);
  assert.equal(oldViews([], {}, { one: [{ ...copy, file: 'unknown' }] }).length, 0);
});
test('Уличные виды ведут к отдельным кадрам до 1917 года', () => {
  const { frames } = data('nearby');
  const entries = data('old-streets').filter((row) => row.archiveId);
  assert.ok(entries.length >= 10);
  for (const { archiveId } of entries) {
    assert.ok(Number.isSafeInteger(archiveId) && archiveId > 0);
    const [name, first, last] = frames[archiveId];
    assert.ok(name && first > 1800 && first <= last && last < 1917);
  }
});
test('Улицы с привязкой открываются в пределах своего участка, спорные остаются в справочнике', () => {
  const rows = data('old-streets');
  const lines = streetLines(rows, [
    ...data('geo').labels,
    ...data('street-geometry').features.map((f) => f.label),
  ]);
  const former = oldNamesIndex(rows);
  assert.ok(rows.length >= 157);
  assert.equal(new Set(rows.map((r) => r.after + '|' + r.before)).size, rows.length);
  for (const [i, row] of rows.entries()) {
    assert.ok(row.note && new URL(row.url).protocol === 'https:');
    const view = streetView(lines[i]);
    if (row.referenceOnly) {
      assert.equal(view, null);
      continue;
    }
    assert.ok(view, row.after);
    const { lat, lon } = geographicPoint(view.X, view.Y);
    assert.deepEqual(former(row.after, lat, lon), [row], row.after);
  }
  assert.equal(former('ул. Декабристов', 51.66, 39.21)[0].before, 'Крутая');
  assert.equal(former('ул. Декабристов', 51.658, 39.211)[0].before, 'Успенский съезд');
});
test('Прежние названия улицы Карла Маркса зависят от участка, границу без координат не угадываем', () => {
  const former = oldNamesIndex(data('old-streets'));
  const street = (lat) => former('ул. Карла Маркса', lat, 39.2).map((v) => v.before);
  assert.deepEqual(street(51.66), ['Старомосковская']);
  assert.deepEqual(street(51.67), ['Большая Садовая']);
  assert.deepEqual(street(undefined), []);
  const search = addressIndex(
    [51.66, 51.67].map((lat) => ({ area: 'Воронеж', address: 'улица Карла Маркса, 10', lat })),
    data('region').renames,
    'Воронеж',
    former
  );
  assert.deepEqual(
    [...search('Старомосковская 10')].map((o) => o.lat),
    [51.66]
  );
  assert.deepEqual(
    [...search('Большая Садовая 10')].map((o) => o.lat),
    [51.67]
  );
});

test('Самостоятельные даты и интервалы различаются, ссылки храмов ведут на страницы источников', () => {
  const years = data('multi-dates');
  const list = recordDates('1919 г.', years['3630171000']);
  assert.deepEqual(list, [
    { date: '1919 г.', era: 'Революция' },
    { date: '1943 г.', era: 'Советский' },
  ]);
  assert.deepEqual(recordDates('1919 г., 1943 г.'), list);
  assert.deepEqual(recordDates('1919–1943 гг.'), [{ date: '1919–1943 гг.', era: '' }]);
  const ids = new Set([...data('history').catalog, ...data('region').catalog].map((o) => o.id));
  for (const [id, info] of Object.entries(years)) {
    assert.ok(ids.has(id) && info.note && info.dates.length >= 2, id);
    assert.equal(new URL(info.url).protocol, 'https:');
  }
  for (const [id, links] of Object.entries(data('temple-links'))) {
    assert.ok(ids.has(id), id);
    assert.equal(new Set(links.map((l) => l.url)).size, links.length);
    for (const { title, url } of links) {
      assert.ok(title);
      assert.match(
        url,
        /^https:\/\/(?:sobory\.ru\/(?:article\/\?object=|photo\/)\d+|yandex\.ru\/maps\/org\/[\w-]+\/\d+\/gallery\/)$/
      );
    }
  }
});
test('Радиус поиска ограничен, точки без координат исключены', () => {
  const point = geographicPoint(4096, 4096);
  assert.equal(point.lon, 39.375);
  const shifted = (metres) => ({ ...point, lat: point.lat + metres / 111195 });
  const nearby = placesNear([shifted(310), shifted(250), {}, point, shifted(30)], point);
  assert.deepEqual(
    nearby.map((x) => Math.round(x.distance)),
    [0, 30, 250]
  );
});

test('Подложка обновляется после задержки, план можно повторно загрузить и сравнить шторкой', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 375, height: 760 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(12000);
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let fail = true;
  await page.route('**/*', async (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== 'https://atlas.test') return r.abort();
    const path = url.pathname.slice(1) || 'index.html';
    if (path.startsWith('tiles/')) await gate;
    if (path === '1871.jpg' && fail) return r.abort();
    return r.fulfill({ path: webRoot + path });
  });
  await page.goto('https://atlas.test/?plans=all', { waitUntil: 'domcontentloaded' });
  await page.click('#planClose');
  await page.waitForSelector('#cityRetry');
  fail = false;
  await page.click('#cityRetry');
  await page.waitForSelector('#cityRetry', { state: 'hidden' });
  await page.waitForSelector('#cityBusy');
  // The overview must already be visible even when all detail requests are stalled.
  await page.fill('#opacity', '0');
  await page.waitForFunction(() => {
    const c = document.querySelector('#canvas');
    const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let roads = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] > 248 && pixels[i + 1] > 246 && pixels[i + 2] > 234) roads++;
    return roads > 100;
  });
  await page.fill('#opacity', '72');
  const bitmap = () => page.locator('#canvas').evaluate((canvas) => canvas.toDataURL());
  const before = await bitmap();
  release();
  await page.waitForSelector('#cityBusy', { state: 'hidden' });
  assert.ok(before !== (await bitmap()));
  assert.equal(await page.inputValue('#opacity'), '72');
  await page.selectOption('.planCompare', 'split');
  await page.fill('#opacity', '0');
  await page.waitForFunction(() => document.querySelector('.mapSlider')?.style.getPropertyValue('--cut') === '0%');
  const modern = await bitmap();
  await page.fill('#opacity', '100');
  await page.waitForFunction(() => document.querySelector('.mapSlider')?.style.getPropertyValue('--cut') === '100%');
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  assert.ok(modern !== (await bitmap()));
  await page.selectOption('.planCompare', 'fade');
  assert.equal(await page.inputValue('#opacity'), '72');
  await page.click('.backAtlas');
  await page.click('#findAll');
  await page.fill('#fdQuery', 'проспект Революции 18');
  assert.equal(await page.locator('#fdItems [data-result]').count(), 1);
  await page.fill('#fdQuery', 'Б. Дворянская, 18');
  assert.equal(await page.locator('#fdItems .fdOld').count(), 1);
  await page.fill('#fdQuery', 'Большая Дворянская');
  await page.click('#fdItems .streetLink');
  const hiddenAvenue = new Set([
    '3600097000', '3640049000', '3630262000',
    '3640133000', '3640132000',
  ]);
  const avenue = streetRecords(data('history').catalog).map((o) => o.id);
  const published = avenue.filter((id) => !hiddenAvenue.has(id));
  assert.equal(published.length, 41);
  assert.ok(published.includes('vrn-gymnasium-2'));
  assert.deepEqual(
    await page.locator('.streetRow .placeDetails').evaluateAll((rows) => rows.map((r) => r.dataset.rid)),
    published
  );
  await page.check('#onlyPairs');
  assert.equal(await page.locator('.streetRow').count(), 7);
  assert.equal(await page.locator('.streetRow [data-rid="3600026000"]').count(), 1);
  // Both historic photographs of the railway headquarters now open only at the source.
  assert.equal(await page.locator('.streetRow [data-rid="3630023000"]').count(), 0);
  await page.locator('.streetRow .placeDetails').first().click();
  await page.click('dialog .close');
  await page.waitForSelector('#onlyPairs');
  assert.equal(await page.isChecked('#onlyPairs'), true);
  await page.uncheck('#onlyPairs');
  await page.click('.streetRow [data-rid="3630023000"]');
  assert.doesNotMatch(await page.innerText('#recordIntro .description'), /Датировка по каталогу/);
  await page.click('[data-section="history"]');
  assert.equal(await page.locator('.recordEvent').count(), 2);
  await page.click('dialog .close');
  await page.waitForSelector('#onlyPairs');
  assert.equal(await page.isChecked('#onlyPairs'), false);
  await page.click('.streetTools button');
  assert.equal(await page.locator('#locateUser, #whatHere, #streetNames, .layerMenu').count(), 0);
  assert.equal(await page.locator('#atlasPlans:visible, #mapKey:visible').count(), 2);
  for (const id of [...hiddenPlaces.keys(), '3640132000']) {
    await page.goto('https://atlas.test/#place=' + id);
    await page.waitForURL(regional ? 'https://atlas.test/' : 'https://atlas.test/#voronezh');
    assert.equal(await page.locator('.recordSheet, [data-rid="' + id + '"]').count(), 0, id);
  }
  await page.goto('https://atlas.test/#place=3630200000');
  await page.waitForSelector('#recordIntro .recordEra .datedEra:nth-child(2)');
  const dates = await page.locator('#recordIntro .recordEra .datedEra').allTextContents();
  assert.equal(dates.length, 2);
  assert.match(dates[0], /1942/);
  assert.match(dates[1], /памятник установлен в 2000/);
  await page.goto('https://atlas.test/#place=3600083000');
  const churchSource = page.locator('#recordIntro a[href*="q=3202"]');
  await churchSource.waitFor();
  assert.match(await page.innerText('#recordIntro .recordEra'), /1903–1911/);
  assert.doesNotMatch(await page.innerText('#recordIntro .description'), /Датировка по каталогу/);
  assert.equal(await churchSource.count(), 1);
  assert.match(await churchSource.innerText(), /архивные фото/);
  assert.equal(await page.locator('dialog[open] img[src*="vrn-heritage.ru"]').count(), 0);
  await page.goto('https://atlas.test/#place=3631103000');
  await page.waitForSelector('.templeLinks a[href="https://sobory.ru/photo/152856"]');
  await page.waitForSelector('.templeLinks a[href$="/1291614655/gallery/"]');
  await page.goto('https://atlas.test/#old-voronezh');
  await page.waitForSelector('#showOldCity');
  assert.equal(await page.locator('.historicDirectory article').count(), data('old-streets').length);
  await page.fill('#oldQuery', 'Малая Дворянская');
  await page.locator('.openHistoricStreet').first().click();
  await page.waitForSelector('.historicStreet [data-rid]');
  const link = page.url();
  assert.match(decodeURI(link), /#old-street=малая-дворянская--/);
  await page.locator('.historicStreet [data-rid]').first().click();
  await page.waitForSelector('#recordIntro h2');
  assert.equal(await page.locator('#recordIntro .shareLink, .postcardButton').count(), 0);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.historicStreet');
  assert.equal(page.url(), link);
  await page.click('.historicStreet .historicFilter');
  await page.waitForSelector('#oldQuery');
  await page.fill('#oldQuery', '');
  await page.click('[data-old-tab="views"]');
  // Six old views are now source links only. The image grid must omit them.
  assert.equal(await page.locator('.oldViews figure').count(), 50);
  for (const id of [2, 21, 32, 33, 112, 117])
    assert.equal(await page.locator('.oldViews img[src="' + id + '.jpg"]').count(), 0);
  await page.locator('.oldViews figure > button').first().click();
  await page.keyboard.press('ArrowLeft');
  await page.waitForSelector('.oldReader img[src^="collection/"]');
  assert.equal(await page.innerText('.oldReaderNav span[aria-live]'), '50 из 50');
  await page.click('.oldReader .photoTerms button');
  await page.waitForSelector('.oldReader .photoDisclosure a[href^="https://commons.wikimedia.org/"]');
  await page.click('.oldReader [aria-label="Следующий вид"]');
  assert.equal(await page.innerText('.oldReaderNav span[aria-live]'), '1 из 50');
  assert.equal(await page.locator('.oldReader .photoDisclosure').count(), 0);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.oldViews');
  await page.click('[data-old-tab="events"]');
  assert.equal(await page.locator('.imperialEvent').count(), 68);
  await page.click('[data-old-tab="streets"]');
  await page.fill('#oldQuery', 'Большая Девицкая');
  const directory = page.locator('.historicDirectory');
  await directory.locator('article:has-text("Платонова") a[href="https://pastvu.com/p/172075"]').waitFor();
  await directory.locator('article:has-text("9 Января") a[href="https://pastvu.com/p/182504"]').waitFor();
  await page.click('article:has-text("Платонова") .historicFilter');
  await page.click('#listReturn');
  assert.equal(await page.innerText('#placeCount'), '11');
  await page.click('.epochPicker button[value="Дореволюционный"]');
  assert.equal(await page.innerText('#placeCount'), '11');
  await page.click('#toggleMap');
  await page.click('.oldListButton');
  await page.fill('#oldQuery', 'Декабристов');
  assert.equal(await page.locator('.historicDirectory article').count(), 2);
  await page.fill('#oldQuery', 'Соборная гора');
  await page.click('.historicDirectory article .historicFilter');
  assert.equal(await page.innerText('.oldListButton'), 'Соборная гора');
  await page.click('.oldListButton');
  await page.waitForSelector('#showOldCity');
  await page.evaluate(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...params) {
      if ((this.canvas.id === 'rgCanvas' || !this.canvas.isConnected) && text === 'Большая Дворянская')
        window.oldLabel = true;
      return fillText.call(this, text, ...params);
    };
  });
  await page.click('#showOldCity');
  await page.waitForSelector('.oldListButton');
  await page.waitForFunction(() => window.oldLabel);
  assert.deepEqual(errors, []);
});
