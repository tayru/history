import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readDetails } from '../catalogue-details.mjs';
import { applyCorrections } from '../coordinate-corrections.mjs';
import { attachDetails } from '../src/empireDetails.mjs';
import fixes from '../data/empire/coordinate-corrections.json' with { type: 'json' };

test('Исправления координат сверяют первичную позицию, регион и номер памятника', () => {
  const details = readDetails();
  applyCorrections(details);
  const archives = new Map();
  for (const [id, fix] of Object.entries(fixes)) {
    if (!archives.has(fix.region)) {
      const file = new URL('../data/empire/' + fix.region + '.gz', import.meta.url);
      archives.set(fix.region, JSON.parse(gunzipSync(readFileSync(file))));
    }
    const row = archives.get(fix.region).find(r => r[0] === id);
    const result = attachDetails(row, fix.region, null, details[id]);
    assert.ok(Number.isInteger(fix.page ?? fix.wdRevision));
    assert.ok((fix.page ?? fix.wdRevision) > 0);
    assert.equal(fix.qid, details[id].qid);
    assert.notDeepEqual(fix.previous, fix.pt);
    assert.deepEqual(result[4], fix.pt);
    assert.deepEqual(row[4], fix.previous);
    assert.equal(result[9].pointRevision, fix.revision);
    assert.equal(result[9].source, 'voyage');
    assert.equal(result[9].correction, undefined);
    assert.throws(() => attachDetails(row, '00', null, details[id]));
  }
});
