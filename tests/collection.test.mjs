import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { recordPhotos } from '../src/sharedHouses.mjs';
const data = (k) => JSON.parse(readFileSync(new URL('../data/' + k + '.json', import.meta.url)));
test('Для второго объекта берётся только конкретный проверенный ракурс с исходной лицензией', () => {
  const collection = data('collection');
  const park = recordPhotos(collection, '3630238004').find((v) => v.file === '43871428');
  assert.equal(park.context, true);
  for (const [target, origin, file] of [
    ['3630797000', '3600160000', '138220912'],
    ['3600334000', '3600334002', '43771674'],
    ['3630327000', '3600038000', '43772418'],
    ['3640054000', '3640054001', '99800339'],
    ['3640008003', '3630018000', '43818336'],
    ['3640016001', '3640016000', '63808872'],
    ['3640018001', '3610028000', '21703260'],
    ['3610053003', '3610052000', '28631107'],
  ]) {
    const source = collection[origin].find((item) => item.file === file);
    const other = { ...source, file: 'another' };
    assert.deepEqual(recordPhotos({ [origin]: [other] }, target), []);
    assert.deepEqual(recordPhotos({ [origin]: [{ ...source, context: true }] }, target), []);
    const views = recordPhotos({ [origin]: [source, other] }, target);
    assert.equal(views.length, 1);
    assert.deepEqual(views[0], { ...source, title: views[0].title, part: origin });
    assert.equal(recordPhotos({ [origin]: [source], [target]: [source] }, target).length, 1);
  }
});
test('Интерьеры усадьбы Веневитиновых остаются иллюстрациями только для главного дома', () => {
  const collection = data('collection');
  const house = recordPhotos(collection, '3610053002');
  const park = recordPhotos(collection, '3610053003');
  for (const file of ['28631105', '28631106', '28631196', '95080574']) {
    const source = collection['3610052000'].find(v => v.file === file);
    const images = house.filter(v => v.file === file);
    assert.equal(images.length, 1);
    assert.deepEqual(images[0], { ...source, title: images[0].title, context: true, part: '3610052000' });
    assert.ok(!park.some(v => v.file === file));
  }
  assert.ok(house.some(v => v.file === '28631097' && !v.context));
});
test('Дополнительные фотографии и архивные ссылки', () => {
  const keys = new Set([...data('history').catalog, ...data('region').catalog].map((x) => x.id));
  const files = new Set();
  const linked = data('links-only');
  for (const [key, items] of Object.entries(data('collection'))) {
    assert.ok(keys.has(key));
    for (const item of items) {
      assert.match(item.url, /^https:\/\/commons\.wikimedia\.org\//);
      assert.ok(item.author && item.license);
      assert.ok(!files.has(item.file));
      files.add(item.file);
      const path = 'collection/' + item.file + '.jpg';
      const file = new URL('../data/' + path, import.meta.url);
      if (linked[path]) {
        assert.equal(linked[path].url, item.url);
        assert.equal(existsSync(file), false);
        continue;
      }
      const photo = readFileSync(file);
      assert.equal(photo.readUInt16BE(), 0xffd8);
      assert.equal(photo.readUInt16BE(photo.length - 2), 0xffd9);
    }
  }
  const { frames, nearby } = data('nearby');
  for (const [key, ref] of Object.entries(data('past-matches'))) {
    assert.ok(keys.has(key) && frames[ref]?.[0]);
  }
  for (const [key, list] of Object.entries(nearby)) {
    assert.ok(keys.has(key));
    for (const [ref, m] of list) assert.ok(frames[ref] && m >= 0 && m <= 100);
  }
});
test('Ссылки на областной каталог и дополнительные кадры PastVu привязаны к существующим местам', () => {
  const keys = new Set([...data('history').catalog, ...data('region').catalog].map((x) => x.id));
  const articles = new Set(),
    pictures = new Set();
  for (const [key, record] of Object.entries(data('heritage'))) {
    assert.ok(keys.has(key));
    assert.ok(Number.isInteger(record.id) && !articles.has(record.id));
    assert.ok(['address', 'reg', 'manual'].includes(record.match));
    assert.ok(record.images.length);
    articles.add(record.id);
    for (const [id, date] of record.images) {
      assert.match(id, new RegExp('^' + record.id + '-[0-9]+$'));
      assert.match(date, /^(?:18\d\d|19\d\d|20\d\d)?$/);
      assert.ok(!pictures.has(id));
      pictures.add(id);
    }
  }
  assert.equal(articles.size, 908);
  assert.equal(pictures.size, 2931);
  const first = data('past-matches'),
    { frames } = data('nearby');
  const ids = new Set(Object.values(first));
  for (const [key, refs] of Object.entries(data('past-extra'))) {
    assert.ok(keys.has(key) && first[key]);
    for (const id of refs) {
      assert.ok(Number.isInteger(id) && frames[id]?.[0] && !ids.has(id));
      ids.add(id);
    }
  }
  assert.equal(ids.size, 277);
});
test('Общедоступная сборка не подключает локальные копии снимков', () => {
  const html = readFileSync(new URL('../dist/Voronezh.html', import.meta.url));
  assert.ok(html.includes('data-section="images"') && html.includes('data-section="collection"'));
  assert.equal(html.includes('atlas-files/'), false);
  assert.equal(html.includes('"personal":{}'), true);
  assert.equal(html.includes('"copies":['), false);
});

test('У исторических справок есть карточка и ссылка на источник', () => {
  const keys = new Set([...data('history').catalog, ...data('region').catalog].map((x) => x.id));
  const stories = data('stories');
  assert.ok(Object.keys(stories).length >= 57);
  for (const [id, story] of Object.entries(stories)) {
    assert.ok(keys.has(id), id);
    assert.ok(story.text.trim() && story.source.trim(), id);
    assert.equal(new URL(story.url).protocol, 'https:', id);
  }
});
