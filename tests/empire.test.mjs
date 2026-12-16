import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const read = (file) => readFileSync(new URL('../data/empire/' + file, import.meta.url));
test('Imperial records, coordinates and photo credits', () => {
  const ids = new Set();
  for (const [id, , count] of JSON.parse(read('index.json'))) {
    assert.match(id, /^\d+$/);
    const data = JSON.parse(gunzipSync(read(id + '.gz')));
    assert.equal(data.length, count);
    for (const [reg, name, date, , pt] of data) {
      assert.match(reg, /^\d{15}$/);
      assert.ok(!ids.has(reg) && name && date);
      ids.add(reg);
      assert.ok(!pt.length || (pt.length === 2 && Math.abs(pt[0]) <= 180 && Math.abs(pt[1]) < 85));
    }
  }
  for (const [reg, [url, author, license, terms]] of Object.entries(JSON.parse(read('links.json')))) {
    assert.ok(ids.has(reg) && author && license, reg);
    assert.ok(url.startsWith('https://commons.wikimedia.org/wiki/File:'));
    assert.match(terms, /^https:\/\/(creativecommons\.org|artlibre\.org)\//);
  }
});
import { empireMedia } from '../empire-media.mjs';
test('Имперские фото требуют автора, лицензии и отсутствия запрета', () => {
  const url = 'https://commons.wikimedia.org/wiki/File:Alexander_column.jpg';
  const photo = [url, 'Anders98en', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'];
  assert.match(empireMedia({ a: photo }, {}, {}).a.remote, /thumb\/5\/56\/Alexander_column.jpg\/960px-/);
  assert.deepEqual(empireMedia({ a: photo }, {}, { a: { url } }), {});
  assert.deepEqual(
    empireMedia(
      { a: [url, '', ...photo.slice(2)], b: [...photo.slice(0, 3), 'https://example.org'] },
      {},
      {}
    ),
    {}
  );
});
import { additionalMedia } from '../empire-import.mjs';
test('Новые снимки проверяются по идентификатору, хешу и условиям лицензии', () => {
  const id = '771420967610006',
    second = '781520368460006';
  const photo = [
    'Example.jpg',
    'Фотограф',
    'CC BY-SA 4.0',
    'https://creativecommons.org/licenses/by-sa/4.0',
    'a'.repeat(40),
    '2026-12-16',
    'Культурное наследие России/Москва',
  ];
  const records = { [id]: photo };
  assert.equal(additionalMedia(records, {}, {}).get(id)[0], 'Example.jpg');
  assert.throws(() =>
    additionalMedia(records, { x: { url: 'https://commons.wikimedia.org/wiki/File:Example.jpg' } }, {})
  );
  assert.throws(() =>
    additionalMedia({ ...records, [second]: ['Another.jpg', ...photo.slice(1)] }, {}, {})
  );
  assert.throws(() => additionalMedia({ [id]: [...photo.slice(0, 6), 'javascript:bad'] }, {}, {}));
  assert.throws(() => additionalMedia(records, {}, records));
});
import { attachDetails, describe, coordinateSource } from '../src/empireDetails.mjs';
test('Справки и координаты имеют проверяемые источники', () => {
  const detail = JSON.parse(gunzipSync(read('details.json.gz')));
  let mapped = 0,
    approximate = 0,
    items = 0;
  for (const [id] of JSON.parse(read('index.json'))) {
    for (const row of JSON.parse(gunzipSync(read(id + '.gz')))) {
      const d = detail[row[0]],
        r = attachDetails(row, id, null, d);
      const text = describe(r);
      assert.ok(text.length > 30 && !/undefined|null|\[object Object\]/.test(text));
      if (d.source === 'wd') assert.match(d.qid, /^Q\d+$/);
      if (d.source === 'voyage' || d.source === 'approx' || d.via || d.alternate)
        assert.match(d.rev, /^\d+$/);
      if (d.approx) {
        approximate++;
        assert.ok(r[4].length);
      }
      if (row[4].length) assert.deepEqual(row[4], r[4]);
      if (r[4].length) {
        mapped++;
        const [x, y] = r[4];
        assert.ok(y > 40 && y < 83 && ((x > 18 && x <= 180) || (x >= -180 && x < -165)));
        assert.ok(coordinateSource(d));
      }
      items++;
    }
  }
  assert.deepEqual([items, mapped, approximate], [39884, 34432, 887]);
});
