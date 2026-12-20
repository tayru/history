import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const read = (file) => readFileSync(new URL('../data/empire/' + file, import.meta.url));
test('Региональные архивы, координаты и фотографии', () => {
  const ids = new Set();
  const index = JSON.parse(read('index.json'));
  const detail = JSON.parse(gunzipSync(read('details.json.gz')));
  const wikidata = new Set(['Q2044007', 'Q12130602', 'Q4186919']);
  assert.equal(new Set(index.map(([id]) => id)).size, 89);
  assert.equal(index.length, 89);
  for (const [id, , count] of index) {
    assert.match(id, /^\d{2}$/);
    const data = JSON.parse(gunzipSync(read(id + '.gz')));
    assert.equal(data.length, count);
    assert.ok(
      data.some((r) => r[4].length || detail[r[0]]?.pt?.length),
      id
    );
    for (const [reg, name, date, , pt] of data) {
      if (wikidata.delete(reg)) {
        assert.equal(id, '90');
        assert.equal(detail[reg].qid, reg);
        assert.equal(detail[reg].source, 'wd');
        assert.ok(Number.isInteger(detail[reg].wdRevision));
        assert.ok(!detail[reg].ref && !detail[reg].doc);
      } else {
        assert.match(reg, /^\d{15}$/);
        assert.ok(detail[reg]?.ref, reg);
      }
      if (reg === '932611467540006') assert.equal(id, '93');
      assert.ok(!ids.has(reg) && name && date);
      ids.add(reg);
      assert.ok(!pt.length || (pt.length === 2 && Math.abs(pt[0]) <= 180 && Math.abs(pt[1]) < 85));
    }
  }
  assert.equal(wikidata.size, 0);
  assert.equal(ids.size, Object.keys(detail).length);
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
test('Справка сохраняет оговорки и полные факты, не повторяя название', () => {
  const row = ['123456789012345', 'Дом «Маяк»', '', '', [], 'Памятник', 'Регионального значения'];
  const details = {
    ref: '00-000001',
    alternate: '"Дом Маяк."',
    note: 'Координаты из реестра расходятся с адресом. Место на карте уточняется.',
    lostYear: 1975,
    author: 'арх. Иванов',
    tags: ['пилястры', 'наличники', 'деревянная резьба на главном фасаде'],
  };
  const text = describe(attachDetails(row, '36', null, details));
  const [intro, more] = text.split('\n');
  assert.ok(intro.includes(details.note) && intro.includes('1975'));
  assert.ok(!text.includes('Маяк') && text.includes(details.author));
  for (const tag of details.tags) assert.ok(more.includes(tag));
  const doc = 'Приказ № 123';
  const [summary, source] = describe(attachDetails(row, '36', null, { ref: details.ref, doc })).split(
    '\n'
  );
  assert.ok(!summary.includes(doc) && source.includes(doc));
});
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
      if (d.voyageId) {
        assert.match(d.voyageId, /^\d{10}$/);
        assert.match(d.rev, /^\d+$/);
      }
      if (d.article) {
        assert.ok(d.article.trim() && (d.voyageId || d.wdRevision));
        assert.doesNotMatch(d.article, /[{}\[\]<>|:#?%\n]/);
      }
      if (row[0].startsWith('Q')) {
        assert.doesNotMatch(text, /реестр|ЕГР/);
        assert.ok(d.dateInfo?.note && d.dateInfo?.label);
      }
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
  assert.deepEqual([items, mapped, approximate], [39941, 34482, 891]);
});

test('Ошибочные точки не возвращаются из архива или запасной привязки', () => {
  const review = JSON.parse(read('../coordinate-review.json'));
  const detail = JSON.parse(gunzipSync(read('details.json.gz')));
  assert.equal(new Set(review.map((item) => item.reg)).size, 20);
  assert.equal(review.filter((item) => !item.after.length).length, 6);
  for (const { id, reg, before, after, evidence } of review) {
    const raw = JSON.parse(gunzipSync(read(id + '.gz'))).find((row) => row[0] === reg);
    const card = attachDetails(raw, id, null, detail[reg]);
    assert.deepEqual(card[4], after);
    assert.notDeepEqual(card[4], before);
    assert.ok(evidence.every((url) => new URL(url).protocol === 'https:'));
    if (after.length) {
      assert.ok(['wd', 'voyage'].includes(card[9].source));
      assert.ok(evidence.length >= 2);
    } else assert.match(card[9].note, /Координаты/);
  }
});

test('Карточка Викиданных требует собственного идентификатора и источника', () => {
  const row = JSON.parse(gunzipSync(read('90.gz')))[0];
  const detail = JSON.parse(gunzipSync(read('details.json.gz')))[row[0]];
  assert.throws(() => attachDetails(row, '90', null, { ...detail, qid: 'Q42' }));
  assert.throws(() => attachDetails(row, '90', null, { ...detail, ref: '1' }));
  assert.throws(() => attachDetails(row, '90', null, { ...detail, wdRevision: null }));
  assert.throws(() => attachDetails(['123456789012345'], '49', null, detail));
});

test('Три новых места на Камчатке и в Ненецком округе имеют отдельную историю и источник', () => {
  const detail = JSON.parse(gunzipSync(read('details.json.gz')));
  for (const [region, reg] of [
    ['41', '251410017580006'],
    ['83', '831410219080005'],
    ['83', '831510393110005'],
  ]) {
    const row = JSON.parse(gunzipSync(read(region + '.gz'))).find((r) => r[0] === reg);
    assert.equal(row[4].length, 2);
    assert.ok(detail[reg].note && detail[reg].doc);
    assert.match(detail[reg].noteUrl, /^https:\/\//);
  }
});
test('Метки Бородинского поля перенесены из Можайска с сохранением неопределённости', () => {
  const detail = JSON.parse(gunzipSync(read('details.json.gz')));
  for (const reg of [
    '501410390640006',
    '501410390860006',
    '501410390240006',
    '501410391310006',
    '501410408460006',
  ]) {
    const d = detail[reg];
    assert.ok(d.pt[0] < 35.9 && d.pt[0] > 35.7);
    assert.ok(d.voyageId && d.wdRevision && d.rev);
    assert.equal(Boolean(d.approx), ['501410390240006', '501410408460006'].includes(reg));
  }
});

test('Пополнения шести небольших подборок имеют отдельные точки и источники', () => {
  const d = JSON.parse(gunzipSync(read('details.json.gz')));
  const points = new Set();
  for (const [region, ids] of Object.entries({
    '06': ['061520295620005', '061520299770005', '061410094590006', '061410099900006', '061520300160006'],
    '04': ['041410061400005'],
    '07': ['071510205980006', '071510378970005', '071510199130005', '071510201280005', '072411428780005'],
    '51': [
      '511510198260006', '512011345350006', '512111365980005', '512111365970005',
      '511610655060006', '511410181210005', '512111341950005', '512111341980005',
      '512111341970005', '511610529560006', '511520211030005', '511510319070005',
    ],
    '79': ['791510195820005', '791610680660005'],
    '83': ['831410193330005'],
  })) {
    const rows = JSON.parse(gunzipSync(read(region + '.gz')));
    for (const id of ids) {
      const row = rows.find(([key]) => key === id);
      assert.ok(row?.[2] && row[3] && row[4].length === 2, id);
      assert.ok(d[id].ref.startsWith(region + '-') && d[id].doc && d[id].note, id);
      assert.equal(new URL(d[id].noteUrl).protocol, 'https:');
      assert.ok(!d[id].approx && !d[id].pt);
      points.add(row[4].join(','));
    }
  }
  assert.equal(points.size, 26);
});

test('Справки Дагестана уникальны и относятся к объектам региона', () => {
  const notes = JSON.parse(read('dagestan-notes.json'));
  const ids = new Set(JSON.parse(gunzipSync(read('05.gz'))).map(([id]) => id));
  const details = JSON.parse(gunzipSync(read('details.json.gz')));
  const entries = Object.entries(notes);
  assert.ok(entries.length >= 30);
  assert.equal(new Set(entries.map(([, item]) => item.note.trim())).size, entries.length);
  for (const [id, { ref, note, noteUrl }] of entries) {
    assert.ok(ids.has(id), id);
    assert.equal(details[id].ref, ref);
    assert.ok(note.trim().length > 0, id);
    assert.equal(new URL(noteUrl).protocol, 'https:');
  }
});
test('Справки Дагестана связаны с реестром и доступны в региональном и общем архивах', () => {
  const notes = JSON.parse(read('dagestan-notes.json'));
  for (const region of ['05', 'all']) {
    const rows = JSON.parse(gunzipSync(readFileSync('dist/web/empire/' + region + '.gz')));
    const byId = new Map(rows.map(row => [row[0], row]));
    for (const [reg, { ref, note, noteUrl }] of Object.entries(notes)) {
      const row = byId.get(reg);
      assert.equal(row[7], '05');
      assert.equal(row[9].ref, ref);
      assert.equal(row[9].note, note);
      assert.equal(row[9].noteUrl, noteUrl);
      assert.match(noteUrl, /^https:\/\//);
    }
  }
});
