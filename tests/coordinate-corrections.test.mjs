import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readDetails } from '../catalogue-details.mjs';
import { applyCorrections } from '../coordinate-corrections.mjs';
import { attachDetails } from '../src/empireDetails.mjs';
import fixes from '../data/empire/coordinate-corrections.json' with { type: 'json' };

test('Литературный некрополь отмечен общей точкой без ложной точности надгробий', () => {
  const load = (file) => JSON.parse(readFileSync(new URL('../data/' + file + '.json', import.meta.url)));
  const { coordinates } = load('research');
  const { catalog } = load('history');
  const complex = catalog.find((o) => o.id === '3600528000');
  const details = readDetails();
  const rows = JSON.parse(gunzipSync(readFileSync(new URL('../data/empire/36.gz', import.meta.url))));
  for (const id of ['3610014000', '3610015000', '3600000412']) {
    const point = coordinates[id];
    assert.equal(point.precise, 'no');
    assert.deepEqual([point.lon, point.lat], [complex.lon, complex.lat]);
    if (id === '3600000412') continue;
    const { reg } = catalog.find((o) => o.id === id);
    const result = attachDetails(rows.find((r) => r[0] === reg), '36', null, details[reg]);
    assert.equal(fixes[reg].complex, complex.id);
    assert.equal(result[9].approx, true);
    assert.equal(result[9].complexSource, point.url);
    assert.deepEqual(result[4], [point.lon, point.lat]);
  }
});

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
