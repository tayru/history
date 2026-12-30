import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const data = (k) => JSON.parse(readFileSync(new URL('../data/' + k + '.json', import.meta.url)));

test('Уточнения храмов сохраняют обе версии дат и отдельно учитывают поздние работы', () => {
  const { reviewedYears: years, laterDates } = data('research');
  assert.equal(years['3631064006'].year, 'сер. XIX в.');
  assert.equal(years['3631064006'].catalogYear, '1903 г.');
  assert.equal(years['3631838000'].year, 'XIX в.');
  assert.match(years['3631838000'].note, /1892.*1844/);
  assert.equal(years['3600083000'].year, '1903–1911 гг.');
  assert.equal(years['3630107002'].year, '1832–1835 гг.');
  assert.equal(years['3600000488'].year.split(', ')[1], laterDates['3600000488'].date);
});

test('Новохопёрск — снимки площади Коммунаров привязаны к могиле № 215', () => {
  const items = data('region').catalog;
  const at = (id) => items.find((o) => o.id === id);
  const collection = data('collection');
  assert.match(at('3630281000').image, /Советская ул/);
  assert.match(at('3600000419').image, /чехословацкой/);
  assert.ok(!at('3600000421').image);
  assert.deepEqual(collection['3630281000'].map((v) => v.file).sort(), ['94765807', '94765808']);
  assert.ok(!collection['3600000419']?.length);
  const { coordinates, reviewedCoordinates } = data('research');
  const first = reviewedCoordinates['3600000419'], second = coordinates['3600000421'];
  assert.ok(first.lon < second.lon);
  assert.ok(Math.abs(first.lon - reviewedCoordinates['3630281000'].lon) > 0.01);
});
test('Три храма Павловска находятся на разных участках', () => {
  const places = new Map(data('region').catalog.map((o) => [o.id, o]));
  for (const [id, lat, lon] of [
    ['3600243000', 50.461224, 40.097068],
    ['3600254000', 50.459488, 40.100223],
    ['3600244000', 50.458177, 40.094250],
  ]) {
    const o = places.get(id);
    assert.ok(Math.hypot((o.lat - lat) * 111000, (o.lon - lon) * 71000) < 25, id);
    assert.equal(o.locationSource.lat, o.lat);
    assert.equal(o.locationSource.lon, o.lon);
  }
});
test('Исправления дат сверены с исходным значением и не дублируют другие датировки', () => {
  const { years, reviewedYears } = data('research');
  const records = new Map([...data('history').catalog, ...data('region').catalog].map((x) => [x.id, x]));
  const multiple = data('multi-dates');
  const stories = data('stories');
  for (const [id, item] of Object.entries(reviewedYears)) {
    assert.ok(item.catalogYear && item.year && item.note && item.url.startsWith('https://'), id);
    assert.equal(item.catalogYear, records.get(id).year, id);
    assert.notEqual(item.year, item.catalogYear, id);
    assert.ok(!years[id] && !multiple[id] && !stories[id]?.construction, id);
  }
  assert.equal(reviewedYears['3600296000'].year, '1942 г.');
  assert.equal(reviewedYears['3630378000'].year, '1918 г.');
  assert.deepEqual(multiple['3632649000'].dates, ['1919 г.', '1942–1943 гг.']);
});
test('Уточнения с источниками не перезаписывают координаты и даты каталога', () => {
  const { years, coordinates, landmarks, ensembles } = data('research');
  const records = new Map([...data('history').catalog, ...data('region').catalog].map((x) => [x.id, x]));
  for (const [id, item] of Object.entries(years)) {
    assert.equal(!!records.get(id).year, false);
    assert.ok(item.note && item.year && item.url.startsWith('https://'));
  }
  for (const [id, item] of Object.entries({ ...coordinates, ...landmarks })) {
    assert.equal(Number.isFinite(records.get(id).lat), false);
    assert.ok(item.note && item.url.startsWith('https://'));
    assert.ok(item.lat > 48 && item.lat < 53 && item.lon > 37 && item.lon < 44);
    if (landmarks[id]) assert.ok(!coordinates[id] && item.precise === 'no');
  }
  const { addresses, historyNotes } = data('research');
  const registry = data('registry');
  for (const reg of Object.keys({ ...addresses, ...historyNotes })) {
    const matches = [...records.values()].filter((o) => o.reg === reg);
    assert.ok(registry[reg]);
    assert.equal(matches.length, 1);
    if (addresses[reg]) assert.ok(!matches[0].address);
  }
  const meta = data('supplement').meta;
  for (const [id, parts] of Object.entries(ensembles)) {
    assert.ok(records.has(id));
    for (const part of parts) assert.ok(part.title && meta[records.get(part.id).image]);
  }
});

test('Уточнения геометок сохраняют проверенные исходные точки и номера ЕГРОКН', () => {
  const { coordinates, reviewedCoordinates } = data('research');
  const records = new Map([...data('history').catalog, ...data('region').catalog].map((x) => [x.id, x]));
  for (const [id, fix] of Object.entries(reviewedCoordinates)) {
    const record = records.get(id);
    const point = Number.isFinite(record.lat) ? record : coordinates[id] ?? record;
    assert.equal(fix.reg, record.reg, id);
    assert.deepEqual(fix.previous, { lat: point.lat, lon: point.lon, precise: point.precise }, id);
    if (fix.correctsPoint) {
      assert.equal(point.precise, 'yes', id);
      const address = record.address || data('research').addresses[record.reg];
      assert.ok(address && record.title, id);
      assert.equal(fix.address, address, id);
      assert.equal(fix.catalogTitle, record.title, id);
      assert.notDeepEqual([fix.lat, fix.lon], [point.lat, point.lon], id);
    } else {
      assert.ok(record.reg, id);
      assert.ok(point.precise === 'no' || point.precise === '', id);
    }
    assert.ok(fix.note.trim() && fix.url.startsWith('https://'), id);
    assert.ok(fix.lat > 48 && fix.lat < 53 && fix.lon > 37 && fix.lon < 44, id);
  }
});

test('Публичные записи ЕГРОКН и ссылки на храмы однозначно связаны с каталогом', () => {
  const cat = [...data('history').catalog, ...data('region').catalog];
  for (const [reg, fields] of Object.entries(data('registry'))) {
    assert.equal(cat.filter((o) => o.reg === reg).length, 1);
    assert.ok(fields.length === 2 && fields.every(Boolean));
  }
  for (const [id, article] of Object.entries(data('galleries'))) {
    assert.ok(cat.some((o) => o.id === id));
    assert.match(article, /^\d{5}$/);
  }
  const modern = data('collection')['3600379000'];
  assert.ok(modern.length && modern.every((v) => v.context && v.title.includes('2016')));
});

test('Для отдельных построек используем точку из записи ЕГРОКН той же постройки', () => {
  const { coordinates, landmarks } = data('research');
  const catalog = [...data('history').catalog, ...data('region').catalog];
  for (const [id, lat, lon] of [
    ['3630006003', 51.6708579, 39.202689],
    ['3630736000', 51.363986, 42.085694],
    ['3600523000', 51.358401, 42.089431],
  ]) {
    const record = catalog.find((o) => o.id === id);
    const point = coordinates[id];
    assert.equal(landmarks[id], undefined);
    assert.deepEqual([point.lat, point.lon, point.precise], [lat, lon, 'no']);
    assert.match(record.reg, /^\d{15}$/);
    assert.ok(point.note.includes(record.reg));
  }
});

test('Ольховатка и Староникольское — утраченные церкви и ссылки на архивные кадры', () => {
  const { coordinates, landmarks, years } = data('research');
  const catalog = data('region').catalog;
  const links = data('temple-links');
  const stories = data('stories');
  for (const [id, article, photo] of [
    ['3600381000', '49571', '384306'],
    ['3600506000', '62743', '560881'],
  ]) {
    assert.equal(catalog.find((o) => o.id === id).lost, true);
    assert.equal(stories[id].url, 'https://sobory.ru/article/?object=' + article);
    assert.equal(links[id][0].url, 'https://sobory.ru/photo/' + photo);
  }
  assert.equal(years['3600381000'].year, '1894 г.');
  assert.equal(coordinates['3600381000'], undefined);
  assert.equal(landmarks['3600381000'].precise, 'no');
  assert.equal(links['3600149002'][0].url, 'https://sobory.ru/photo/440429');
  assert.equal(years['3600149002'], undefined);
});

test('Геометки различают постройки ансамбля, входы в пещеры и ориентиры у мемориалов', () => {
  const { coordinates, landmarks } = data('research');
  const sites = new Map([...data('history').catalog, ...data('region').catalog].map((o) => [o.id, o]));
  const onMap = new Map();
  for (const [id, site] of sites) {
    const point = coordinates[id] || site;
    if (Number.isFinite(point.lat)) {
      const key = [point.lat, point.lon].join(',');
      onMap.set(key, (onMap.get(key) || []).concat(id));
    }
  }
  for (const [id, source, label, precision] of [
    ['3630274000', 'way/273643464', 'Дзержинского, 7', 'yes'],
    ['3630275000', 'way/764623354', 'Дзержинского, 13', 'yes'],
    ['3630286000', 'way/418280890', 'Ленина, 36', 'yes'],
    ['3630287000', 'way/689003508', 'Ленина, 37, 39', 'no'],
    ['3630309000', 'way/514005497', 'Деревягина, 23', 'no'],
    ['3630346001', 'node/472680171', 'Пещерные ходы', 'no'],
    ['3630544000', 'node/1025473542', 'Больших Дивах', 'no'],
    ['3600000480', 'node/2616495892', 'Калачеевская', 'no'],
    ['3610035001', 'node/1374537916', 'Крепость хазарская', 'no'],
    ['3600000660', 'building/169208/', '1905 года, 36', 'no'],
    ['3600000560', 'building/260283/', 'Банк коммерческий', 'no'],
    ['3600138000', 'building/260284/', 'Дом аптекаря', 'yes'],
    ['3631232000', 'way/129709421', 'Куликовка', 'no'],
    ['3631255000', 'node/1556825092', 'Софиевка', 'no'],
    ['3631256000', 'node/1312764788', 'Талы', 'no'],
  ]) {
    const site = sites.get(id);
    const point = coordinates[id];
    assert.ok([site.title, site.address, site.town].some((text) => text?.includes(label)), id);
    const origin = source.startsWith('building/') ? 'https://domophoto.ru/' : 'https://www.openstreetmap.org/';
    assert.equal(point.url, origin + source, id);
    assert.equal(point.precise, precision, id);
    assert.deepEqual(onMap.get([point.lat, point.lon].join(',')), [id]);
    assert.equal(landmarks[id], undefined);
  }
  assert.equal(landmarks['3630714000'], undefined);
  assert.equal(data('research').reviewedCoordinates['3630714000'].url, coordinates['3600000560'].url);
  assert.equal(coordinates['3630714000'], undefined);
  const house = coordinates['3600000682'];
  assert.equal(house.precise, 'no');
  assert.match(house.url, /mainTemplate\.php\?q=4092$/);
  assert.ok(coordinates['3600000560'].lat > house.lat && house.lat > coordinates['3600138000'].lat);
  assert.deepEqual(onMap.get([house.lat, house.lon].join(',')), ['3600000682']);
  const siteXI = coordinates['3600000245'];
  assert.equal(siteXI.url, 'https://nationalatlas.ru/tom4/359.html');
  assert.match(siteXI.note, /павильон.*Костёнки XI/);
  assert.deepEqual([siteXI.lat, siteXI.lon, siteXI.precise], [51.385748, 39.05157, 'yes']);
  assert.equal(coordinates['3600135000'].precise, 'no');
});

test('Даты дома в Новохопёрске и пещерного храма в Костомарове не сливаются в интервалы', () => {
  const multiple = data('multi-dates');
  const stories = data('stories');
  for (const [id, dates, source] of [
    ['3630274000', ['1870 г.', '1943 г.'], 'www.novohopmuzei.ru'],
    ['3631064001', ['1903 г.', 'начало XXI в.'], 'kostomarovo.ru'],
  ]) {
    assert.deepEqual(multiple[id].dates, dates);
    assert.equal(new URL(multiple[id].url).hostname, source);
    assert.equal(multiple[id].url, stories[id].url);
  }
  assert.match(stories['3631419000'].text, /1785.+1795/);
  assert.equal(data('research').reviewedYears['3631419000'], undefined);
});

test('Одноимённые корпуса Рамони имеют разные адреса и справки', () => {
  const stories = data('stories');
  const catalog = new Map(data('region').catalog.map((o) => [o.id, o]));
  for (const [id, address, host] of [
    ['3630238002', 'улица Калинина, 23', 'vrnency.ru'],
    ['3630239002', 'улица Мосина, 23', 'dvoretsvramoni.ru'],
  ]) {
    assert.equal(catalog.get(id).address, address);
    assert.equal(new URL(stories[id].url).hostname, host);
  }
});

test('Датировка стоянок Костёнок не меняет сведения об одноимённых поселениях', () => {
  const { years } = data('research');
  const sites = new Map(data('region').catalog.map((o) => [o.id, o]));
  assert.match(sites.get('3600000244').title, /Костёнки 10.+Аносовка 1/);
  assert.match(sites.get('3600000245').title, /Костёнки 11.+Аносовка 2/);
  for (let id = 3600000240; id <= 3600000254; id++) {
    assert.match(years[id].year, /палеолит/);
    assert.equal(sites.get(String(id)).town, 'Костёнки');
  }
  for (const id of ['3600000238', '3600000239']) {
    assert.equal(years[id], undefined);
    assert.match(sites.get(id).year, /ранний железный век/);
  }
});

test('События области ведут к объектам своего района с источниками', () => {
  const { catalog, events } = data('region');
  const places = new Map(catalog.map((o) => [o.id, o]));
  const linked = events.filter((e) => e.objectId);
  assert.ok(linked.length >= 25);
  for (const e of linked) {
    const o = places.get(e.objectId);
    assert.ok(o && e.areas.includes(o.district), e.title);
    assert.ok(e.sources.length && e.sources.every(([name, url]) =>
      name && new URL(url).protocol === 'https:'), e.title);
  }
  const gym = linked.find((e) => e.objectId === '3630698000' && e.year === 1914);
  assert.match(gym.text, /статус классической гимназии/);
  assert.ok(linked.some((e) => e.objectId === '3610032000' && e.year === 1776 && e.flag.includes('1775')));
});
