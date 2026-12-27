import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import index from '../data/image-index.json' with { type: 'json' };
import blocked from '../data/links-only.json' with { type: 'json' };
import legacy from '../data/empire/links.json' with { type: 'json' };
import reviewed from '../data/empire/rights-review.json' with { type: 'json' };
import { approvedCredit, regionalMedia } from '../regional-media.mjs';

const archive = JSON.parse(
  gunzipSync(readFileSync(new URL('../data/empire/commons.json.gz', import.meta.url)))
);
const { records, summary } = reviewed;
const { main, extra, links, withheld, municipal } = regionalMedia(index, blocked);
const filename = (url) => decodeURIComponent(url.split('/wiki/File:')[1]).replaceAll(' ', '_');

test('Локальные снимки из отдельного реестра принадлежат именно своим карточкам', () => {
  const entries = JSON.parse(
    readFileSync(new URL('../data/empire/municipal-photos.json', import.meta.url))
  );
  assert.equal(municipal.size, Object.keys(entries).length);
  for (const [id, record] of Object.entries(entries)) {
    assert.equal(municipal.get(id), 'municipal/' + id + '.jpg');
    assert.equal(main[id].image, municipal.get(id));
    assert.equal(main[id].credit[0], record.source);
    assert.equal(main[id].credit[2], record.license);
    assert.equal(main[id].credit[3], record.licenseUrl);
    if (record.source.startsWith('https://domophoto.ru/')) {
      assert.match(record.photoPageSha256, /^[0-9a-f]{64}$/);
      assert.match(record.buildingPageSha256, /^[0-9a-f]{64}$/);
      assert.notEqual(record.photoPageSha256, record.buildingPageSha256);
    }
    assert.ok(!withheld.has(id));
  }
});

test('Сверка охватывает исходные привязки и FAL, все уточнения попадают в подписи', () => {
  const targets = new Set([
    ...Object.keys(legacy),
    ...Object.keys(archive).filter((id) => archive[id][2] === 'FAL'),
  ]);
  assert.deepEqual(new Set(Object.keys(records)), targets);
  let fal = 0,
    changed = 0,
    verified = 0;
  for (const id of targets) {
    const r = records[id];
    const row = legacy[id] ? [filename(legacy[id][0]), ...legacy[id].slice(1)] : archive[id];
    assert.equal(
      r.source,
      legacy[id]?.[0] ?? 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(row[0]),
      id
    );
    assert.deepEqual(row.slice(0, 4), [r.file, r.author, r.license, r.terms], id);
    if (archive[id]) assert.equal(r.originalSha1, archive[id][4], id);
    assert.match(r.responseSha256, /^[0-9a-f]{64}$/);
    if (r.status === 'link-only') {
      assert.equal(approvedCredit(r, row), null, id);
      continue;
    }
    assert.equal(r.status, 'verified', id);
    assert.deepEqual(r.reasons, [], id);
    assert.equal(approvedCredit(r, row), r.credit, id);
    assert.equal(withheld.has(id), false, id);
    const actual = legacy[id] ? main[id].credit : extra.get(id);
    assert.deepEqual(actual.slice(1, 4), [r.credit, r.license, r.terms], id);
    assert.equal(legacy[id] ? main[id].checked : actual[5], r.checked.slice(0, 10), id);
    if (r.author === 'A.Savin') assert.equal(actual[1], 'A.Savin, Wikipedia', id);
    if (r.author === 'Godot13') assert.equal(actual[1], 'Andrew Shiva', id);
    if (r.license === 'FAL') {
      assert.match(actual[3], /^https:\/\/artlibre\.org\/licence\/lal\/en\/?$/);
      fal++;
    }
    if (r.author !== actual[1]) changed++;
    verified++;
  }
  assert.equal(fal, 247);
  assert.equal(changed, 249);
  assert.equal(fal, summary.fal);
  assert.equal(changed, summary.creditChanged);
  assert.equal(verified, summary.verified);
});

test('Спорные снимки недоступны через обе галереи, но исходная ссылка сохранена', () => {
  const held = Object.entries(records).filter(([, r]) => r.status === 'link-only');
  assert.equal(held.length, 13);
  const school = records['361610519800005'];
  assert.equal(school.status, 'link-only');
  assert.equal(school.originalSha1, blocked['images/3631656000.jpg'].originalSha1);
  assert.deepEqual(school.reasons, ['local-original-on-hold']);
  assert.equal(held.length, summary.withheld);
  const published = new Set([
    ...Object.values(main).map((m) => filename(m.credit[0])),
    ...Array.from(extra.values(), (row) => row[0]),
  ]);
  for (const [id, r] of held) {
    assert.ok(r.reasons.length, id);
    assert.equal(main[id], undefined, id);
    assert.equal(links[id], undefined, id);
    assert.equal(extra.has(id), false, id);
    assert.equal(published.has(r.file), false, id);
    assert.equal(withheld.get(id), r.source, id);
    assert.equal(filename(withheld.get(id)), r.file, id);
  }
});

test('Решение о публикации не переносится на другой источник, файл, автора или лицензию', () => {
  const [id, other] = Object.keys(archive).filter((id) => archive[id][2] === 'FAL');
  const r = records[id],
    row = archive[id];
  assert.equal(approvedCredit(r, row), r.credit);
  assert.equal(approvedCredit(undefined, row), null);
  assert.equal(approvedCredit(records[other], row), null);
  for (const [position, value] of [
    'Other.jpg',
    'Иной автор',
    'CC0',
    'https://creativecommons.org/publicdomain/zero/1.0',
    '0'.repeat(40),
  ].entries()) {
    const changed = row.slice();
    changed[position] = value;
    assert.equal(approvedCredit(r, changed), null, String(position));
  }
  for (const patch of [
    { source: records[other].source },
    { source: 'https://example.org/wiki/File:' + encodeURIComponent(r.file) },
    { source: 'https://commons.wikimedia.org/wiki/File:%ZZ' },
    { status: 'link-only' },
    { originalSha1: '' },
    { revision: '' },
    { checked: 'unknown' },
    { credit: '  ' },
    { credit: '<i>Автор</i>' },
  ])
    assert.equal(approvedCredit({ ...r, ...patch }, row), null, JSON.stringify(patch));
});
