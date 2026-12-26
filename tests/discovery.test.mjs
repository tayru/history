import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import regions from '../data/empire/index.json' with { type: 'json' };
import { routes, makeWalk } from '../src/journeys.mjs';
import { mapLink, readRoute } from '../src/mapRoute.mjs';

test('Региональные слои не зависят от координат отдельных памятников', () => {
  const shapes = new Set();
  for (const [id] of regions) {
    const packed = readFileSync('data/region-maps/' + id + '.gz');
    assert.deepEqual(readFileSync('dist/web/regions/' + id + '/map.gz'), packed);
    const [[l, t, r, b], mask, water, streams, roads, places] = JSON.parse(gunzipSync(packed));
    assert.ok(l < r && t < b && mask.startsWith('M') && mask.endsWith('Z'), id);
    for (const path of [mask, water, streams, roads])
      assert.doesNotMatch(path, /undefined|NaN|Infinity/);
    assert.ok(places.every(([x, y, name]) => l <= x && x <= r && t <= y && y <= b && name));
    shapes.add(mask);
  }
  assert.equal(shapes.size, regions.length);
});
test('Каждая остановка принадлежит своему региону и открывается по ссылке', () => {
  for (const route of routes) {
    const data = JSON.parse(gunzipSync(readFileSync('dist/web/empire/' + route.region + '.gz'))).map(
      ([reg, , , , pt]) => ({ reg, pos: pt.length ? pt : null })
    );
    const lookup = new Map(data.map((o) => [o.reg, o]));
    const hash = mapLink({ id: route.region, view: 'walks', tour: route.id, step: 2 });
    const result = makeWalk(data, lookup, readRoute(hash));
    assert.equal(result?.id, route.id);
    assert.equal(result.points.length, route.stops.length);
    assert.equal(readRoute(hash).step, 2);
  }
  const route = readRoute('#region=78&names=1&map=1');
  assert.equal(route.names, true);
  assert.deepEqual(readRoute(mapLink(route)), route);
});
async function open(t, width = 1280) {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  p.setDefaultTimeout(11000);
  const errors = [],
    requests = [];
  p.on('pageerror', (e) => errors.push(e.message));
  let failOnce = '';
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.origin !== 'https://map.test') return r.abort();
    const file = u.pathname === '/' ? 'index.html' : u.pathname.slice(1);
    if (file === failOnce) {
      failOnce = '';
      return r.fulfill({ status: 503, body: 'retry' });
    }
    requests.push(file);
    return r.fulfill({ path: 'dist/web/' + file });
  });
  const go = (hash) =>
    p.goto('https://map.test/?test=' + requests.length + hash, { waitUntil: 'domcontentloaded' });
  return {
    p,
    errors,
    requests,
    go,
    fail: (file) => {
      failOnce = file;
    },
  };
}
test('Переходы по России не требуют базы Воронежа. Сбой карты и архива можно повторить', async (t) => {
  const { p, go, errors, requests, fail } = await open(t);
  for (const hash of ['#rights', '#about']) {
    await go(hash);
    await p.waitForSelector('.article.about h2');
    assert.equal(requests.includes('voronezh.gz'), false);
  }
  fail('regions/78/map.gz');
  await go('#region=78');
  await p.click('.noResults button');
  await p.waitForSelector('#rgScene[data-layer=region] canvas');
  await p.waitForSelector('.placeDetails');
  await p.click('.discoveryTools button');
  await p.waitForURL('**/*#region=78&names=1');
  await p.waitForSelector('.oldAddress');
  await p.click('.resultBar button');
  await p.click('#rgZoomIn');
  await p.click('#placesHere');
  await p.waitForSelector('.resultBar button');
  await p.click('.atlasScope button:first-child');
  await p.waitForSelector('#rgScene[data-layer=country]');
  await p.selectOption('#rgArea', '36');
  await p.waitForSelector('#rgScene[data-layer=region] .atlasBar');
  await p.waitForSelector('.placeDetails');
  assert.equal(requests.includes('voronezh.gz'), false);
  fail('voronezh.gz');
  await p.click('.toPilot');
  await p.click('.pilotLoading button:first-child');
  await p.waitForSelector('#cityOnly');
  assert.equal(requests.filter((f) => f === 'voronezh.gz').length, 1);
  assert.deepEqual(errors, []);
});
test('Мобильная прогулка и сравнение, возврат к выделенному объекту', async (t) => {
  const { p, go, errors, requests } = await open(t, 375);
  await go('#region=all&view=walks');
  await p.waitForSelector('.walkIndex article');
  assert.equal(await p.locator('.walkIndex article').count(), routes.length);
  const search = p.getByRole('searchbox', { name: 'Поиск по прогулкам' });
  await search.fill('Чехов Таганрог');
  assert.equal(await p.locator('.walkIndex article').count(), 1);
  assert.ok(await p.locator('.walkIndex a[href*="tour=taganrog-station"]').isVisible());
  await search.fill('');
  assert.equal(await p.locator('.walkIndex article').count(), routes.length);
  assert.equal(requests.includes('empire/all.gz'), false);
  await p.locator('.walkIndex a[href*="tour=voronezh-guests"]').click();
  await p.waitForSelector('.journeyText .walkStop');
  assert.ok(await p.locator('.journeyText').evaluate((n) => n.clientHeight > 200));
  await p.locator('.walkMove button').last().click();
  await p.waitForURL('**/*&step=2');
  await p.waitForFunction(
    () =>
      document.querySelector('.journeyText article h3')?.getBoundingClientRect().bottom <
      innerHeight - 60
  );
  assert.equal(await p.locator('.walkStop[aria-current=step] span').innerText(), '2');
  await p.click('.stopOpen');
  await p.waitForSelector('.recordSheet');
  await p.click('#dialog [data-showpoint]');
  await p.waitForSelector('.placePin[aria-pressed=true]');
  const offset = requests.length;
  await go('#region=78&view=compare&pair=petersburg-1');
  await p.waitForSelector('.tlCredits');
  assert.equal(await p.locator('.tlCredit').count(), 2);
  assert.ok(!requests.slice(offset).includes('empire/78.gz'));
  await p.locator('.pairTop a[href*="pin="]').click();
  await p.waitForSelector('.placeRow:first-child .placePin[aria-pressed=true]');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 375);
  assert.equal(requests.includes('voronezh.gz'), false);
  assert.deepEqual(errors, []);
});

test('Обзор России в высоком окне помещается над двумя столбцами списка', async (t) => {
  const { p, go, errors, requests } = await open(t, 927);
  await p.setViewportSize({ width: 927, height: 901 });
  await go('#region=all');
  await p.waitForSelector('#rgRows .placeDetails');
  await p.waitForSelector('#rgScene[data-layer=country]');
  const size = await p.evaluate(() => {
    const box = (n) => document.querySelector(n).getBoundingClientRect();
    const scene = box('#rgScene'),
      first = box('#rgRows .placeRow'),
      next = box('#rgRows .placeRow:nth-child(2)');
    return [
      scene.width,
      scene.height,
      first.top - scene.bottom,
      next.left - first.left,
      document.documentElement.scrollWidth,
    ];
  });
  assert.equal(size[4], 927);
  assert.ok(
    size[0] > 900 && size[1] > 400 && size[1] < 500 && size[2] > 0 && size[3] > 350,
    size.join(', ')
  );
  assert.equal(await p.isDisabled('#rgZoomOut'), true);
  assert.equal(
    requests.some((f) => f.startsWith('regions/') || f === 'voronezh.gz'),
    false
  );
  await p.selectOption('#rgArea', '78');
  await p.waitForSelector('#rgScene[data-layer=region]');
  await p.waitForSelector('.placeDetails');
  assert.equal(await p.locator('.countryView').count(), 0);
  assert.deepEqual(errors, []);
});

test('У исключённого снимка остаётся источник, а новые локальные пары загружаются без архива', async (t) => {
  const { p, go, errors, requests } = await open(t, 390);
  await go('#region=36&object=361811364160006');
  await p.waitForSelector('#recordRefs summary');
  await p.click('#recordRefs summary');
  const external = p.locator('#recordRefs a').filter({ hasText: 'Фотография на Викискладе' });
  assert.equal(
    await external.getAttribute('href'),
    'https://commons.wikimedia.org/wiki/File:Nikitin_mon.in_voronezh.JPG'
  );
  assert.equal(await p.locator('.recordCover').count(), 0);
  await go('#region=36&view=compare&pair=vrn-4');
  await p.waitForSelector('.tlCredits');
  assert.match(await p.locator('.tlCredit').first().getByText('Версия описания').getAttribute('href'),
    /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/);
  for (const image of await p.locator('.tlStage img').all()) await image.evaluate((el) => el.decode());
  assert.equal(await p.locator('.tlStage img').count(), 2);
  assert.equal(await p.locator('.tlCredit').count(), 2);
  assert.ok(requests.includes('collection/196708326.jpg'));
  assert.ok(!requests.includes('voronezh.gz'));
  assert.deepEqual(errors, []);
});

test('Поиск по России переживает смену региона во время построения индекса', async (t) => {
  const { p, go, requests, errors } = await open(t);
  await go('#region=all');
  await p.waitForSelector('#rgRows .placeDetails');
  await p.selectOption('#rgArea', '78');
  await p.waitForSelector('#rgScene[data-layer=region] canvas');
  await p.evaluate(() => {
    location.hash = '#region=all&q=' + encodeURIComponent('Машек Точиский');
  });
  await p.waitForSelector('#rgRows [data-rid="ru-691410187410005"]');
  assert.equal(await p.locator('#rgRows .placeDetails').count(), 1);
  await p.fill('#rgQuery', 'Горняк');
  await p.fill('#rgQuery', 'Крафт 1907');
  await p.waitForSelector('#rgRows [data-rid="ru-141710844570005"]');
  await p.fill('#rgQuery', '');
  await p.waitForFunction(() => document.querySelectorAll('#rgRows .placeDetails').length > 5);
  assert.equal(requests.filter((f) => f === 'empire/all.gz').length, 1);
  assert.deepEqual(errors, []);
});
test('Сравнение ведёт на нужную остановку, оттуда можно вернуться к тем же снимкам', async (t) => {
  const { p, go, requests, errors } = await open(t, 390);
  await go('#region=78&view=compare&pair=petersburg-1');
  await p.waitForSelector('.tlCredit .cardNote');
  assert.match(await p.locator('.tlCredit .cardNote').first().textContent(), /LC-DIG-ppmsca-37959/);
  await p.click('.pairTop a[href*="tour="]');
  await p.waitForURL('**/*tour=petersburg-nevsky&step=4');
  await p.waitForSelector('.walkStop[aria-current=step]');
  assert.equal(await p.locator('.walkStop[aria-current=step] span').innerText(), '4');
  await p.click('.walkPair');
  await p.waitForURL('**/*pair=petersburg-1');
  await go('#region=77&view=compare&pair=moscow-1');
  await p.waitForSelector('.pairTop a[href*="tour=moscow-square&step=2"]');
  assert.ok(!requests.includes('voronezh.gz'));
  assert.deepEqual(errors, []);
});

test('Подборка региона и прежние названия сохраняются в ссылке, список сворачивается к карте', async (t) => {
  const { p, go, errors } = await open(t, 360);
  await go('#region=36');
  await p.waitForSelector('.placeRow');
  await p.click('.panelHandle');
  await p.waitForSelector('.panelHandle[aria-expanded=true]');
  await p.selectOption('.placeSet select', 'first');
  assert.equal(await p.locator('.placeRow').count(), 6);
  assert.equal(readRoute(new URL(p.url()).hash).collection, 'first');
  await p.selectOption('.placeSet select', '');
  await p.click('.discoveryTools button');
  await p.check('.earlyFilter input');
  await p.waitForURL('**/*names=1917');
  assert.ok(await p.locator('.oldAddress').count());
  await p.reload();
  await p.waitForSelector('.earlyFilter input:checked');
  await p.click('.panelHandle');
  await p.waitForSelector('.panelHandle[aria-expanded=true]');
  await p.click('.panelHandle');
  await p.waitForSelector('.panelHandle[aria-expanded=false]');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 360);
  assert.deepEqual(errors, []);
});
test('Поиск поблизости запрашивает координаты только по выбору пользователя и не записывает их в ссылку', async (t) => {
  const { p, go, errors } = await open(t);
  await p.addInitScript(() => {
    window.gpsCount = 0;
    Object.defineProperty(navigator, 'geolocation', {
      value: {
        getCurrentPosition(ok, fail) {
          if (++window.gpsCount === 1) fail();
          else ok({ coords: { longitude: 30.324, latitude: 59.934, accuracy: 25 } });
        },
      },
    });
  });
  await go('#region=78');
  await p.waitForSelector('.placeRow');
  assert.equal(await p.evaluate(() => window.gpsCount), 0);
  await p.selectOption('.placeSet select', 'gps');
  await p.waitForSelector('.locationHint button');
  await p.selectOption('.placeSet select', 'gps');
  await p.waitForSelector('.placeDate b');
  const metres = await p
    .locator('.placeDate b')
    .evaluateAll((nodes) => nodes.map((el) => parseInt(el.textContent)));
  assert.ok(metres.length > 2 && metres.every((v, i) => v <= 1000 && (!i || v >= metres[i - 1])));
  assert.equal(new URL(p.url()).hash, '#region=78');
  await p.click('.resultBar button');
  await p.waitForSelector('.placeSet select');
  await p.selectOption('.placeSet select', 'first');
  await p.locator('.placeDetails').first().hover();
  await p.waitForSelector('.rgHighlight:not([hidden])');
  await p.mouse.move(2, 2);
  await p.waitForSelector('.rgHighlight[hidden]', { state: 'attached' });
  assert.deepEqual(errors, []);
});

test('1913 год и снимки площади открываются с мобильной ссылки', async (t) => {
  const { p, go, requests, errors } = await open(t, 360);
  await go('#region=36&set=1913');
  await p.waitForSelector('.pastLine');
  await p.click('.pastInfo button');
  await p.waitForURL('**/*set=stories1913*');
  await p.locator('.placeDetails').first().click();
  await p.waitForSelector('#recordIntro .pastStory a');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await go('#region=36&view=compare&pair=vrn-university');
  await p.waitForSelector('.tlStage.tlAdjacent img');
  await p.locator('.tlStage img').evaluateAll((imgs) => Promise.all(imgs.map((el) => el.decode())));
  assert.equal(await p.locator('.tlModes button[aria-pressed=true]').innerText(), 'Рядом');
  assert.ok(!requests.includes('voronezh.gz'));
  assert.deepEqual(errors, []);
});

test('Планы открываются по одному без каталога и без спорных изображений', async (t) => {
  const { p, go, requests, errors } = await open(t, 360);
  await go('#region=77&view=plans');
  await p.waitForSelector('.scanZoom');
  assert.deepEqual(
    requests.filter((f) => f.startsWith('plans/')),
    ['plans/77.jpg']
  );
  await p.click('[aria-label="Увеличить план"]');
  assert.ok(await p.locator('.scanSheet').evaluate((n) => n.scrollWidth > n.clientWidth));
  for (const code of ['52', '16', '78', '36', '44']) {
    await p.selectOption('.planReader select', code);
    await p.waitForSelector('.scanZoom');
    assert.ok(await p.locator('.scanSheet img').evaluate((i) => i.naturalWidth > 0));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.ok(!requests.some((f) => f.includes('MapKostromi1907') || f.endsWith('.gz')));
  await p.getByText('Места к 1913 году', { exact: true }).click();
  await p.waitForSelector('.pastInfo');
  assert.equal(new URL(p.url()).hash, '#region=44&set=1913');
  assert.deepEqual(errors, []);
});

test('Привязанные планы, шторка и метки работают в регионах и в прямых ссылках', async (t) => {
  const { p, go, requests, errors } = await open(t, 360);
  for (const id of ['77', '78', '16', '52', '76', '63', '64', '71', '62', '66', '44', '30', '69']) {
    await go('#region=' + id + '&view=plans');
    await p.getByText('Наложить на карту', { exact: true }).click();
    await p.waitForSelector('.ruleGrip');
    await p.waitForSelector('.placeDetails');
    const controls = p.locator('.overlayTools');
    const year = {
      77: 1912,
      78: 1912,
      16: 1904,
      52: 1859,
      76: 1903,
      63: 1903,
      64: 1903,
      71: 1876,
      62: 1909,
      66: 1829,
      44: 1880,
      30: 1903,
      69: 1845,
    }[id];
    assert.equal(await controls.locator('a').innerText(), String(year));
    if (year < 1912) {
      assert.ok(p.url().includes('set=plan'));
      assert.ok((await p.locator('.pastInfo').innerText()).includes(String(year)));
    }
    await controls.getByText('Прозрачность').click();
    await controls.locator('input').fill('37');
    await controls.getByText('Метки').click();
    await p.waitForURL(/sheet=fade&amount=37&marks=0/);
    await p.reload();
    await p.waitForSelector('.overlayTools input');
    assert.equal(await controls.locator('input').inputValue(), '37');
    assert.equal(await controls.getByText('Метки').getAttribute('aria-pressed'), 'false');
    await controls.getByText('Метки').click();
    await controls.getByText('Шторка').click();
    const grip = p.locator('.ruleGrip');
    await grip.press('ArrowRight');
    assert.equal(await controls.locator('input').inputValue(), '52');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.locator('.placeDetails').first().click();
    await p.waitForSelector('#recordIntro h2');
    await p.goBack();
    await p.waitForSelector('.ruleGrip');
    await controls.locator('button').last().click();
    await p.waitForSelector('.overlayTools', { state: 'detached' });
    assert.ok(!p.url().includes('sheet='));
  }
  assert.ok(!requests.some((r) => r === 'empire/all.gz' || r === 'voronezh.gz'));
  assert.deepEqual(errors, []);
});

test('Смена эпохи и города сохраняется в ссылке и открывается на телефоне', async (t) => {
  const { p, go, errors, requests } = await open(t, 360);
  await go('#region=76&set=city1900');
  await p.waitForSelector('.epochYears button');
  await p.locator('.epochYears button').last().click();
  await p.waitForURL(/set=city1913/);
  await p.locator('.epochOptions button').click();
  await p.waitForURL(/set=new1913/);
  await p.reload();
  await p.waitForSelector('.epochOptions button[aria-pressed=true]');
  await p.selectOption('.epochHead select', '63');
  await p.waitForURL(/region=63.*set=new1913/);
  await p.locator('.epochYears button').first().click();
  await p.waitForURL(/set=city1800/);
  await p.waitForSelector('.noResults');
  await p.locator('.epochYears button').nth(2).click();
  await p.waitForSelector('.placeDetails');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(!requests.some((r) => r === 'empire/all.gz' || r === 'voronezh.gz'));
  assert.deepEqual(errors, []);
});
