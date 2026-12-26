import subjects from '../data/empire/subject-review.json' with { type: 'json' };
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import previous from '../data/empire/photo-audit.json' with { type: 'json' };
import pairs from '../data/city-pairs.json' with { type: 'json' };
import local from '../data/image-index.json' with { type: 'json' };
import localAudit from '../data/source-audit.json' with { type: 'json' };
import blocked from '../data/links-only.json' with { type: 'json' };
import { regionalMedia } from '../regional-media.mjs';
import { inspectCommons, verifyJournal } from '../audit-commons-rights.mjs';
import { confirmOrigin, originalFor } from '../towiki-review.mjs';

test('Подтверждение Товики действует только для проверенного автора, версии и объекта', () => {
  const id = '701410195050005';
  const journal = JSON.parse(gunzipSync(readFileSync(new URL('../data/empire/commons-review.json.gz', import.meta.url))));
  const row = journal.records[id];
  assert.equal(row.basis, 'towiki');
  const held = { ...row, status: 'link-only', basis: 'unconfirmed', reasons: ['unconfirmed-source'] };
  assert.deepEqual(confirmOrigin(id, held), row);
  for (const change of [
    { originalSha1: '0'.repeat(40) }, { credit: 'other' }, { revision: row.revision + '1' },
    { subjectReview: true }, { reasons: ['unconfirmed-source', 'source-warning'] },
    { terms: '' }, { file: 'another.jpg' }
  ]) assert.equal(confirmOrigin(id, { ...held, ...change }).status, 'link-only');
  assert.equal(originalFor('701410164970005', row), null);
  for (const disputed of ['701410164970005', '701410062290005', '701410351660006'])
    assert.equal(journal.records[disputed].status, 'link-only');
});

const item = {
  id: '000000000000001',
  title: 'File:Example.jpg',
  m: [
    'Example.jpg',
    'Иван',
    'CC BY-SA 4.0',
    'https://creativecommons.org/licenses/by-sa/4.0',
    'a'.repeat(40),
  ],
};
const checked = '2026-12-19T15:00:00Z';
const own = '{{Information|Source={{own}}}}\n{{self|cc-by-sa-4.0}}';

function sample({
  author = item.m[1],
  fields,
  content = own,
  title = item.title,
  sha1 = item.m[4],
} = {}) {
  const values = {
    Artist: author,
    Attribution: author,
    Credit: 'Own work',
    LicenseShortName: item.m[2],
    LicenseUrl: item.m[3] + '/',
    ...fields,
  };
  const extmetadata = Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }]));
  const source = { ...item, m: item.m.with(1, author) };
  return inspectCommons(
    source,
    {
      title,
      revisions: [{ revid: 123, slots: { main: { content } } }],
      imageinfo: [{ sha1, extmetadata }],
    },
    checked
  );
}

test('Метаданные сверяются по конкретному файлу, оригиналу, автору и условиям', () => {
  assert.equal(sample().status, 'verified');
  assert.equal(inspectCommons(item, undefined, checked).status, 'link-only');
  for (const [patch, reason] of [
    [{ title: 'File:Other.jpg' }, 'missing-or-changed-page'],
    [{ sha1: '0'.repeat(40) }, 'changed-original'],
    [{ fields: { Artist: 'Кто-то другой' } }, 'author-mismatch'],
    [{ author: 'Unknown' }, 'check-author'],
    [{ fields: { LicenseShortName: 'CC0' } }, 'license-mismatch'],
    [{ fields: { LicenseUrl: 'https://creativecommons.org/licenses/by/4.0/' } }, 'license-mismatch'],
    [{ fields: { Attribution: 'Отдельная подпись' } }, 'check-attribution'],
    [{ fields: { Permission: 'Attribution: Another name You are free' } }, 'check-attribution'],
    [{ fields: { Permission: 'Please credit as given in the original' } }, 'custom-credit'],
    [{ fields: { Restrictions: 'trademarked' } }, 'source-warning'],
    [{ fields: { Categories: 'Files with no permission' } }, 'source-warning'],
    [{ fields: { Categories: 'Images with watermarks' } }, 'source-warning'],
    [{ content: own + '{{NoFoP-Russia}}' }, 'source-warning'],
    [{ content: own + '{{Delete|test}}' }, 'source-warning'],
    [{ fields: { Credit: 'http://wikimapia.org/' } }, 'unconfirmed-source'],
    [{ fields: { Credit: '' }, content: '{{self|cc-by-sa-4.0}}' }, 'unconfirmed-source'],
    [
      { fields: { Credit: 'https://example.org/' }, content: '{{self|cc-by-sa-4.0}}' },
      'unconfirmed-source',
    ],
    [{ fields: { Credit: 'По книге 2003 г.' }, content: '{{self|cc-by-sa-4.0}}' }, 'unconfirmed-source'],
  ]) {
    const r = sample(patch);
    assert.equal(r.status, 'link-only', reason);
    assert.ok(r.reasons.includes(reason), reason);
  }
});

test('Отметка об объекте в кадре не меняет решение по снимку без отдельного основания', () => {
  const r = sample({ fields: { Categories: 'Statues of lions in Russia' } });
  assert.equal(r.subjectReview, true);
  assert.equal(r.status, 'verified');
  assert.equal(sample({ content: own + '{{watermark removed}}' }).status, 'verified');
  assert.equal(sample({ content: own + '{{Watermark|timestamp}}' }).status, 'verified');
});

test('Подпись меняется при явной просьбе автора. Для других работ сохраняется исходное имя', () => {
  for (const [author, credit] of [
    ['A.Savin', 'A.Savin, Wikipedia'],
    ['Usadboved', 'Photo: Wikipedia / Вадим Разумов, «Летопись русской усадьбы»'],
    ['user:Shakko', 'Photo: Wikipedia / Shakko (Sofia Bagdasarova)'],
  ]) {
    const r = sample({ author, fields: { Permission: 'Please credit ' + credit } });
    assert.equal(r.status, 'verified');
    assert.equal(r.author, author);
    assert.equal(r.credit, credit);
    assert.equal(sample({ author }).credit, author);
  }
  const terms = { Permission: 'Сергей Галченков', Categories: 'Items with VRTS permission confirmed' };
  const x = sample({ author: 'Galchenkov family', content: own + '{{sergeymila}}', fields: terms });
  assert.equal(x.credit, 'Сергей Галченков / Galchenkov family');
});

test('Журнал однозначно покрывает остаток архива, включая первую партию. Спорные кадры не повторены в локальной подборке и сравнениях', () => {
  const path = new URL('../data/empire/commons-review.json.gz', import.meta.url);
  const journal = JSON.parse(gunzipSync(readFileSync(path)));
  const { missing, verified, withheld, checked } = verifyJournal(journal);
  assert.equal(missing, 0);
  assert.equal(checked, verified + withheld);
  for (const [id, source] of Object.entries(previous)) {
    const r = journal.records[id];
    assert.equal(r.status, 'verified', id);
    for (const key of ['file', 'source', 'author', 'license', 'terms', 'revision', 'originalSha1'])
      assert.equal(r[key], source[key], id + ' ' + key);
  }
  const filenames = new Set(
    [...Object.keys(local), ...pairs.flatMap((p) => [p.before.file, p.after.file])].map((name) =>
      name.replaceAll(' ', '_').normalize()
    )
  );
  const { extra, withheld: references } = regionalMedia(local, blocked);
  const published = new Set([...extra.values()].map((row) => row[0]));
  const approved = new Set([
    ...Object.values(localAudit.evidence).map((r) => r.originalSha1),
    ...Object.values(journal.records)
      .filter((r) => r.status === 'verified')
      .map((r) => r.originalSha1),
  ]);
  for (const [id, r] of Object.entries(journal.records)) {
    if (subjects.records[id]?.status === 'link-only') {
      assert.ok(r.subjectReview);
      assert.equal(references.get(id), r.source);
      assert.ok(!published.has(r.file) && !filenames.has(r.file.normalize()));
      continue;
    }
    if (r.status === 'verified') {
      const actual = extra.get(id);
      assert.deepEqual(actual?.slice(0, 4), [r.file, r.credit, r.license, r.terms], id);
      assert.equal(actual[5], r.checked.slice(0, 10), id);
      continue;
    }
    assert.equal(references.get(id), r.source, id);
    assert.equal(published.has(r.file), false, id);
    assert.equal(filenames.has(r.file.normalize()), false, id);
    assert.equal(approved.has(r.originalSha1), false, id);
  }
});
