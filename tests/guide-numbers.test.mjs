import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import test from 'node:test';
import { readDetails } from '../catalogue-details.mjs';
import pairs from '../data/empire/guide-numbers.json' with { type: 'json' };
import notes from '../data/empire/history-notes.json' with { type: 'json' };

const read = file => JSON.parse(gunzipSync(readFileSync(file)));
test('Старые номера ведут к той же редакции списка без подмены ранее известных номеров', () => {
  const raw = read('data/empire/details.json.gz');
  const current = readDetails();
  const used = new Set(Object.values(raw).map(d => d.voyageId).filter(Boolean));
  assert.ok(Object.keys(pairs).length >= 28000);
  for (const [id, [number, revision]] of Object.entries(pairs)) {
    assert.match(id, /^\d{15}$/);
    assert.ok(!raw[id].voyageId && !used.has(number), id);
    assert.equal(String(revision), String(raw[id].rev), id);
    assert.equal(current[id].voyageId, number);
    used.add(number);
  }
});
test('Исторические справки и номера доступны в общей и региональной выдаче', () => {
  assert.ok(Object.keys(notes).length >= 1114);
  const archives = new Map();
  const stories = new Set();
  const seen = new Set();
  for (const row of read('dist/web/empire/all.gz')) {
    const [id,,,,,,,region,,d] = row;
    if (pairs[id]) assert.equal(d.voyageId, pairs[id][0], id);
    if (!notes[id]) continue;
    const { note, ref, noteUrl } = notes[id];
    if (notes[id].qid) {
      assert.equal(id, notes[id].qid);
      assert.equal(d.qid, id);
      assert.equal(d.wdRevision, notes[id].wdRevision);
      assert.equal(d.source, 'wd');
    }
    assert.equal(d.ref, ref);
    assert.equal(d.note, note);
    assert.equal(d.noteUrl, noteUrl);
    assert.equal(new URL(noteUrl).protocol, 'https:');
    if (new URL(noteUrl).hostname === 'ru.wikivoyage.org') {
      assert.match(String(d.voyageId), /^\d{10}$/);
      assert.equal(noteUrl, 'https://ru.wikivoyage.org/w/index.php?oldid=' + d.rev + '#' + d.voyageId, id);
    }
    const normalized = note.normalize().trim().replace(/\s+/g, ' ');
    assert.ok(!stories.has(normalized), id);
    stories.add(normalized);
    assert.ok(!/[<>]/.test(note), id);
    if (!archives.has(region)) {
      const rows = read('dist/web/empire/' + region + '.gz');
      archives.set(region, new Map(rows.map(r => [r[0], r])));
    }
    const local = archives.get(region).get(id);
    assert.equal(local[9].ref, ref);
    assert.equal(local[9].note, note);
    assert.equal(local[9].noteUrl, noteUrl);
    seen.add(id);
  }
  assert.equal(seen.size, Object.keys(notes).length);
  const regions = JSON.parse(readFileSync('data/empire/index.json'));
  assert.deepEqual([...archives.keys()].sort(), regions.map(([id]) => id).sort());
});

test('Статьи и авторы соответствуют редакции списка, объекту и Викиданным', () => {
  const sources = JSON.parse(readFileSync('data/empire/guide-references.json'));
  const all = new Map(read('dist/web/empire/all.gz').map(row => [row[0], row[9]]));
  for (const [id, source] of Object.entries(sources)) {
    const d = all.get(id);
    assert.equal(d.ref, source.ref, id);
    assert.equal(d.voyageId, source.number, id);
    assert.equal(Number(d.rev), source.rev, id);
    if (source.article) {
      assert.match(source.qid, /^Q[1-9]\d*$/);
      assert.equal(source.qid, d.qid, id);
      assert.equal(source.article, d.article, id);
      assert.ok(source.page > 0);
    }
    if (source.author) assert.equal(d.author, source.author, id);
  }
});
