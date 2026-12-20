import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import subject from '../data/empire/subject-review.json' with { type: 'json' };
import index from '../data/image-index.json' with { type: 'json' };
import blocked from '../data/links-only.json' with { type: 'json' };
import { regionalMedia } from '../regional-media.mjs';

test('Оценка изображённого произведения привязана к конкретному кадру и источникам', () => {
  const file = new URL('../data/empire/commons-review.json.gz', import.meta.url);
  const all = JSON.parse(gunzipSync(readFileSync(file))).records;
  const expected = Object.keys(all).filter(
    (id) => all[id].subjectReview && all[id].status === 'verified'
  );
  assert.deepEqual(new Set(Object.keys(subject.records)), new Set(expected));
  const totals = { total: 0, confirmed: 0, pending: 0, 'link-only': 0, visual: 0 };
  for (const [id, r] of Object.entries(subject.records)) {
    for (const k of ['file', 'revision', 'originalSha1']) assert.equal(r[k], all[id][k], id);
    assert.ok(['confirmed', 'link-only'].includes(r.status), id);
    assert.equal(r.visual, true, id);
    assert.ok(r.note.trim() && r.reason.trim(), id);
    assert.ok(Array.isArray(r.evidence), id);
    for (const url of r.evidence) assert.equal(new URL(url).protocol, 'https:', id);
    if (r.reason === 'historical-work') {
      assert.equal(r.status, 'confirmed', id);
      assert.ok(r.evidence.some((url) => url !== r.revision), id);
    }
    if (r.status === 'link-only' && r.reason !== 'different-monument') assert.ok(r.evidence.length, id);
    totals.total++;
    totals[r.status]++;
    if (r.visual) totals.visual++;
  }
  assert.deepEqual(totals, subject.summary);
});

test('Региональная сборка учитывает решения по всем просмотренным кадрам', () => {
  const { main, extra, withheld } = regionalMedia(index, blocked);
  const visible = new Set([...extra.values()].map((photo) => photo[0]));
  for (const [id, r] of Object.entries(subject.records)) {
    if (r.status === 'confirmed') {
      assert.equal(extra.get(id)?.[0], r.file, id);
      assert.equal(withheld.has(id), false, id);
      continue;
    }
    assert.equal(visible.has(r.file), false, id);
    assert.notEqual(
      main[id]?.credit?.[0],
      'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(r.file),
      id
    );
    const source = new URL(withheld.get(id));
    assert.equal(source.origin, 'https://commons.wikimedia.org', id);
    assert.equal(decodeURIComponent(source.pathname), '/wiki/File:' + r.file, id);
  }
});
