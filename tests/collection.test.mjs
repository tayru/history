import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const data = (k) => JSON.parse(readFileSync(new URL('../data/' + k + '.json', import.meta.url)));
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
  const html = readFileSync(new URL('../dist/Voronezh.html', import.meta.url), 'utf8');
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
