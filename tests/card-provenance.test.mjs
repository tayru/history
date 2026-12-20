import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const records = JSON.parse(read('data/card-provenance.json'));
const local = Object.entries(JSON.parse(read('data/pd-review.json'))).filter(
  ([, item]) => item.basis === 'card'
);
const pairs = JSON.parse(read('data/city-pairs.json'));

test('Каждая открытка и каждый архивный кадр сравнения связаны с проверенной редакцией', () => {
  const expected = [...local.map(([key]) => key), ...pairs.map(({ id }) => 'city:' + id)];
  assert.deepEqual(Object.keys(records).sort(), expected.sort());
  for (const [file, { originalSha1, revision }] of local) {
    const item = records[file];
    assert.equal(item.originalSha1, originalSha1, file);
    assert.equal(item.revision, revision, file);
    assert.ok(item.caption.trim(), file);
  }
  const rows = read('docs/CITY-PAIRS.md').split('\n');
  for (const { id, before } of pairs) {
    const item = records['city:' + id];
    assert.equal(item.revision, before.revision, id);
    assert.ok(
      rows.some((line) => line.includes(item.revision) && line.includes(item.originalSha1)),
      id
    );
  }
});

test('Основания отделены от заметок, ссылки и реквизиты пригодны для отображения', () => {
  for (const [key, record] of Object.entries(records)) {
    const { publication, reverse, revision, originalSha1, url, label, publisher, number, note } = record;
    assert.match(revision, /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/, key);
    assert.match(originalSha1, /^[a-f0-9]{40}$/, key);
    assert.ok(['catalog', 'imprint', 'unverified'].includes(publication), key);
    assert.equal(typeof reverse, 'boolean', key);
    if (reverse) assert.ok(record.reverseUrl?.startsWith('https://'), key);
    if (publication === 'catalog') assert.ok(url && record.catalogId, key);
    if (publication === 'imprint') assert.ok(publisher || record.partialImprint, key);
    if (publisher && publication !== 'imprint') assert.ok(record.publisherBasis, key);
    if (publisher) assert.ok(note.includes(publisher) && publisher !== record.photographer, key);
    if (number) assert.ok(/^№ \d+$/.test(number) && note.includes(number), key);
    if (note) assert.ok(note.trim() && note.length <= 180 && !/[<>]/.test(note), key);
    assert.equal(Boolean(url), Boolean(label), key);
    if (url) {
      const link = new URL(url);
      assert.equal(link.protocol, 'https:', key);
      assert.ok(label.trim() && note && !link.username && !link.password, key);
    }
  }
});

test('Номер относится к конкретному оттиску, название и ракурс не заменяют его сверку', () => {
  assert.equal(records['31.jpg'].number, undefined);
  assert.equal(records['37.jpg'].number, '№ 12');
  assert.equal(records['109.jpg'].number, records['121.jpg'].number);
  assert.notEqual(records['109.jpg'].caption, records['121.jpg'].caption);
  assert.equal(records['1.jpg'].publication, 'unverified');
  assert.equal(records['3.jpg'].number, '№ 63');
  assert.equal(records['city:omsk-1'].number, '№ 66');
  assert.equal(records['city:perm-1'].publisher, undefined);
});
