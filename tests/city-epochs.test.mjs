import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync as read } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { citySamples, cityNames, epochs } from '../src/cityEpochs.mjs';
import { mapLink, readRoute } from '../src/mapRoute.mjs';
import episodes from '../data/in-1913.json' with { type: 'json' };

test('Городские срезы используют одни границы и корректно вычисляют разницу', () => {
  for (const id of Object.keys(cityNames)) {
    const rows = JSON.parse(gunzipSync(read('dist/web/empire/' + id + '.gz'))).map(
      ([reg, title, year, address, pt, , , , , facts]) => ({
        reg,
        title,
        year,
        address,
        pt,
        facts,
        episode: episodes[reg],
      })
    );
    const samples = citySamples(id, rows);
    assert.deepEqual(
      samples.map((s) => s.year),
      epochs
    );
    let previous = new Set();
    for (const { year, all, added } of samples) {
      assert.deepEqual(
        added,
        all.filter((o) => !previous.has(o))
      );
      assert.ok(all.every((o) => o.pt.length && (!o.facts.lostYear || Number(o.facts.lostYear) > year)));
      previous = new Set(all);
      for (const collection of ['city' + year, ...(year !== 1800 ? ['new' + year] : [])])
        assert.equal(readRoute(mapLink({ id, collection })).collection, collection);
    }
    assert.ok(previous.size > 0);
    console.log(
      id,
      samples.map((s) => s.all.length),
      samples.map((s) => s.added.length)
    );
  }
  assert.equal(readRoute('#region=all&set=city1900').collection, '');
  assert.equal(readRoute('#region=76&set=new1800').collection, '');
});
test('Область, тёзки вне города и стройки после даты исключаются', () => {
  const row = {
    address: 'г. Саратов, улица Примерная',
    facts: { types: ['Памятник градостроительства и архитектуры'] },
    year: '1895',
    title: 'Дом',
    pt: [46, 51.5],
  };
  const data = [
    row,
    { ...row, year: '1910' },
    { ...row, pt: [45, 51.4] },
    { ...row, address: 'Саратовская область, г. Энгельс' },
  ];
  const samples = citySamples('64', data);
  assert.deepEqual(
    samples.map((s) => s.all.length),
    [0, 0, 1, 2]
  );
});
