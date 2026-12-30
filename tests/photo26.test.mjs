import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inventory, digest, publicCredits } from '../media-inventory.mjs';
import { prepareCatalogue } from '../src/catalogue.mjs';
import { publicationGaps } from '../src/catalogVisibility.mjs';
import { bridgePhotos } from '../src/sharedHouses.mjs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url));
const load = (key) => JSON.parse(read(key + '.json'));
const data = (key) => load('data/' + key);
const house = '3630278000', shop = '3630294000', school = '3630966000';
const approved = {
  [house]: ['88909843'],
  [shop]: ['82470058', '82470059', '116434192'],
  [school]: ['44857455'],
};
const rejected = {
  [house]: ['images/3630278000.jpg', 'collection/82469726.jpg', 'collection/116434002.jpg'],
  [shop]: ['images/3630294000.jpg'],
};

// Use the original disputed covers, even when they are absent from a built archive.
function sample(regional = false, missing = false) {
  const catalog = data('region').catalog.filter(o => Object.hasOwn(approved, o.id));
  const collection = data('collection');
  const heritage = data('heritage');
  const index = data('image-index');
  const images = {};
  for (const { id, image } of catalog) {
    if (image) images[image] = 'images/' + index[image] + '.jpg';
    collection[id] = collection[id]
      .filter(v => !missing || !approved[id].includes(v.file))
      .map(v => ({ ...v, src: 'collection/' + v.file + '.jpg' }));
    if (regional && heritage[id]) {
      heritage[id].copies = heritage[id].images.map(([file, date]) => ['regional-review/' + file + '.jpg', date]);
    }
  }
  const input = {
    history: { catalog: [] }, region: { catalog }, collection, heritage,
    descriptions: data('descriptions'), supplement: data('supplement'),
    nearby: { nearby: {} }, 'past-matches': {}, 'past-extra': {}, personal: {},
    pictures: {}, photos: { places: [], credits: {} },
    research: {
      research: { ...data('research'), museumExhibits: {}, burials: {} },
      stories: data('stories'), 'multi-dates': data('multi-dates'), dates: load('src/dates'),
      galleries: {}, registry: {}, 'temple-links': {}, 'imperial-photos': {}, additions: {},
    },
  };
  return prepareCatalogue(input, images, regional);
}

for (const regional of [false, true]) {
  test('Проверенные обложки и лицензии зданий — ' + (regional ? 'областной просмотр' : 'публичный каталог'), () => {
    const { cat } = sample(regional);
    const objects = new Map(cat.map(o => [o.id, o]));
    assert.equal(objects.size, 3);
    assert.equal(objects.get(house).address, 'улица Карла Маркса, 50');
    assert.equal(objects.get(school).address, 'улица Станиславского, 17а');
    for (const [id, files] of Object.entries(approved)) {
      const o = objects.get(id);
      assert.deepEqual(publicationGaps(o), [], id);
      assert.equal(o.image, undefined, id);
      const views = o.views.filter(v => !v.regional);
      assert.deepEqual(views.map(v => v.file).sort(), [...files].sort(), id);
      assert.equal(o.pictureCount, files.length + (regional ? o.inspection?.length || 0 : 0), id);
      const cover = views.find(v => v.src === o.preview.src);
      assert.ok(cover, id);
      assert.equal(o.preview.url, cover.url);
      assert.deepEqual(o.preview.credit, [cover.author, cover.license, cover.terms]);
    }
  });
}

test('Отклонённые снимки без подтверждённых замен не открывают карточку и не увеличивают покрытие', () => {
  const { cat, fullCatalog } = sample(false, true);
  assert.equal(cat.length, 0);
  const { local, commons } = inventory(key => {
    const source = load(key);
    if (key === 'data/collection') {
      for (const [id, files] of Object.entries(approved))
        source[id] = source[id].filter(v => !files.includes(v.file));
    }
    return source;
  });
  for (const o of fullCatalog) {
    assert.equal(o.pictureCount, 0, o.id);
    assert.deepEqual(publicationGaps(o), ['photo'], o.id);
    assert.ok(!local.has(o.id) && !commons.has(o.id), o.id);
  }
});

test('Связь с реестром не возвращает отвергнутые ракурсы в подборку фотографий', () => {
  const { rejectedPhotoMatches } = data('research');
  const collection = data('collection');
  for (const [id, files] of Object.entries(approved)) {
    const views = bridgePhotos({ id }, collection, {}, rejectedPhotoMatches[id]);
    assert.deepEqual(views.map(v => v.file).sort(), [...files].sort(), id);
  }
});

test('Авторы, версии лицензий и контрольные суммы совпадают с аудитом и публичными подписями', () => {
  const { photos, local, commons } = inventory(load);
  const evidence = data('source-audit').evidence;
  const csv = read('data/CREDITS.csv').toString('utf8').split(/\r?\n/);
  function checkAttribution(path, row) {
    const verified = evidence.find(v => v.file === path);
    assert.deepEqual([row.author, row.license], [verified.artist, verified.license], path);
    const hash = digest(read('data/' + path));
    const line = publicCredits(new Map([[path, { ...row, hash }]])).split('\n')[1];
    assert.ok(line && csv.includes(line), path);
  }
  // The rejected assets still ship with attribution, but cannot count as direct matches.
  for (const [id, paths] of Object.entries(rejected)) {
    for (const path of paths) {
      const row = photos.get(path);
      assert.ok(row?.ids.has(id) && !row.directIds.has(id), path);
      checkAttribution(path, row);
    }
  }
  for (const [id, files] of Object.entries(approved)) {
    assert.ok(local.has(id) && commons.has(id), id);
    for (const file of files) {
      const path = 'collection/' + file + '.jpg';
      const row = photos.get(path);
      assert.ok(row?.directIds.has(id), path);
      const expected = id === school ? ['Андрей Кирнов', 'CC BY-SA 3.0'] : ['GAlexandrova', 'CC BY-SA 4.0'];
      assert.deepEqual([row.author, row.license], expected, path);
      checkAttribution(path, row);
    }
  }
});
