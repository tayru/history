import subjects from '../data/empire/subject-review.json' with { type: 'json' };
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { checkPublicDomain } from '../public-rights.mjs';
import { regionalMedia } from '../regional-media.mjs';
import index from '../data/image-index.json' with { type: 'json' };
import blocked from '../data/links-only.json' with { type: 'json' };
import pd from '../data/pd-review.json' with { type: 'json' };
import secondary from '../data/empire/exception-review.json' with { type: 'json' };
const json = (path) => JSON.parse(readFileSync(path));
const shell = JSON.parse(
  readFileSync('dist/web/index.html', 'utf8').split('id="data">')[1].split('</script>')[0]
);
const uncompressed = (file) => JSON.parse(gunzipSync(readFileSync('dist/web/' + file)));
const bulk = JSON.parse(gunzipSync(readFileSync('data/empire/commons-review.json.gz')));
const replacements = json('data/empire/pair-replacements.json');
const pilot = uncompressed('voronezh.gz');

test('Проверка общественного достояния привязана к редакции и обеим контрольным суммам', () => {
  const { evidence } = json('data/source-audit.json');
  const ledger = new Map(evidence.map((x) => [x.file, x]));
  const live = evidence.filter((x) => x.license === 'Public domain');
  assert.equal(Object.keys(pd).length, 82);
  assert.equal(live.length, 63);
  for (const [key, r] of Object.entries(pd)) {
    if (r.basis === 'link-only') {
      assert.equal(r.source, blocked[key].url);
      assert.ok(!ledger.has(key));
      continue;
    }
    const record = ledger.get(key);
    const rows = new Map([
      [key, { mode: 'В атласе', url: r.source, hash: r.copySha256, license: 'Public domain' }],
    ]);
    assert.doesNotThrow(() => checkPublicDomain(rows, [record]));
    for (const field of ['originalSha1', 'revision', 'pd'])
      assert.throws(() => checkPublicDomain(rows, [{ ...record, [field]: null }]));
    rows.get(key).hash = 'f'.repeat(64);
    assert.throws(() => checkPublicDomain(rows, [record]));
  }
});

test('Исключённые сетевые фото доступны только по ссылке, в том числе в прогулках', () => {
  const { withheld, extra } = regionalMedia(index, blocked);
  const all = new Map(uncompressed('empire/all.gz').map((row) => [row[0], row]));
  const walks = new Map(shell.walkPreview.map(([id, , meta]) => [id, meta]));
  for (const [id, r] of Object.entries(secondary.records)) {
    if (r.status === 'verified') {
      assert.equal(extra.get(id)[1], r.credit);
      assert.equal(all.get(id)[8][1], r.credit);
    } else assert.equal(withheld.get(id), r.source);
  }
  assert.equal(
    withheld.size,
    35 +
      bulk.summary.withheld +
      Object.values(subjects.records).filter((s) => s.status === 'link-only').length
  );
  assert.equal(bulk.summary.checked, 21465);
  assert.equal(Object.keys(bulk.records).length, bulk.summary.checked);
  for (const [id, r] of Object.entries(bulk.records)) {
    const row = all.get(id);
    assert.ok(row, id);
    if (subjects.records[id]?.status === 'link-only') {
      assert.equal(withheld.get(id), r.source, id);
      assert.equal(row[8], null, id);
    } else if (r.status === 'verified') {
      assert.deepEqual(row[8].slice(0, 4), [r.file, r.credit, r.license, r.terms], id);
      assert.equal(row[8][5], r.checked.slice(0, 10), id);
      assert.ok(!withheld.has(id));
    } else {
      assert.ok(r.reasons.length > 0, id);
      assert.equal(withheld.get(id), r.source, id);
    }
  }
  for (const [id, url] of withheld) {
    const row = all.get(id);
    assert.equal(row[9].photoSource, url);
    if (replacements[id]) {
      assert.notEqual(replacements[id].source, url);
      assert.notEqual(replacements[id].originalSha1, bulk.records[id].originalSha1);
      assert.equal(row[8][0], replacements[id].file);
      assert.equal(row[8][6], replacements[id].linkedBy);
      if (walks.has(id)) assert.deepEqual(walks.get(id), row[8]);
    } else {
      assert.equal(row[8], null);
      assert.ok(!walks.get(id));
    }
    assert.ok(!shell.empireMedia[id]);
    assert.ok(!shell.bridge.find((x) => x.reg === id)?.items?.some((item) => item.url === url));
  }
  for (const [key] of Object.entries(blocked)) {
    if (/^\d+\.jpg$/.test(key)) assert.ok(!pilot.pictures[key.slice(0, -4)]);
  }
  for (const f of pilot.supplement.extra) assert.ok(pilot.pictures[f[0]]);
  for (const place of pilot.photos.places) for (const f of place.frames) assert.ok(pilot.pictures[f[0]]);
});

test('Пары из Воронежа ссылаются только на оставшиеся публичные файлы и исходные карточки', () => {
  const rows = json('data/source-audit.json').evidence.map((v) => v.file);
  const all = new Set(
    uncompressed('empire/36.gz')
      .filter((row) => row[4].length)
      .map((row) => row[0])
  );
  assert.equal(shell.cityPairs.length, 11);
  assert.equal(new Set(shell.cityPairs.map((x) => x.id)).size, shell.cityPairs.length);
  for (const p of shell.cityPairs) {
    if (p.reg) assert.ok(all.has(p.reg));
    for (const f of [p.before, p.after]) {
      assert.ok(f.license && f.author && f.year && f.url);
      assert.ok(rows.includes(f.src) && !blocked[f.src]);
      const match = f.collection
        ? pilot.collection[p.pilot].find((x) => x.file === f.collection)
        : pilot.pictures[f.pic];
      assert.equal(f.src, match.src || match.url);
      assert.equal(f.url, match.source || match.url);
    }
  }
});
