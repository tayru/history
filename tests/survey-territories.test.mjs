import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const json = file => JSON.parse(readFileSync(new URL('../' + file + '.json', import.meta.url)));
const docs = json('docs/voronezh-surveys25');
const orders = json('docs/voronezh-orders25');
const places = new Map(json('data/region').catalog.map(o => [o.id, o]));
const { coordinates, reviewedCoordinates } = json('data/research');

test('Проверенные участки МСК-36 совпадают с таблицами, площадями и карточками', () => {
  const checked = new Set();
  for (const [order, doc] of Object.entries(docs)) {
    assert.ok(orders[order], order);
    for (const t of doc.tables ?? []) {
      if (!t.checked) continue;
      const { id, reg, area } = t.checked;
      assert.ok(!checked.has(id), id);
      checked.add(id);
      assert.equal(places.get(id).reg, reg, id);
      const fix = reviewedCoordinates[id] || coordinates[id];
      assert.equal(fix.url, doc.pdf + '#page=' + (t.page-1), id);
      assert.deepEqual([fix.lat, fix.lon], [t.candidate.lat, t.candidate.lon], id);
      // Independent shoelace calculation, in centimetres, with a repeated closing vertex.
      const ring = t.lines.map(line => line.split(/\s+/).map(Number));
      assert.ok(ring.length >= 4);
      assert.deepEqual(ring[0], ring.at(-1), id);
      let twice = 0;
      const [, north, east] = ring[0];
      const cm = n => Math.round(n*100);
      for (let i=0; i<ring.length-1; i++) {
        const [n, x, y] = ring[i], [, u, v] = ring[i+1];
        assert.equal(n, i+1, id);
        assert.equal(Math.floor(y/1e6), Math.floor(east/1e6), id);
        twice += cm(x-north)*cm(v-east) - cm(y-east)*cm(u-north);
      }
      const calculated = Math.abs(twice)/20000;
      assert.ok(Math.abs(calculated-t.candidate.area) < 0.001, id);
      assert.ok(Math.abs(calculated-area) <= (Number.isInteger(area) ? 0.5 : 0.1), id);
    }
  }
  assert.equal(checked.size, 22);
  assert.notEqual(docs['6106'].tables.find(t => t.page === 4).originalOCR.line, '2 470413.45 2172110.04');
});

test('Метка Новостроищенского кладбища внутри уточнённого восточного контура ВГТУ', () => {
  const p = reviewedCoordinates['3631294000'];
  const lat = (p.lat - 51 - 39/60)*3600, lon = (p.lon - 39 - 10/60)*3600;
  const ring = [[16.62,56.35],[17.05,57.26],[15.76,58.78],[15.36,57.85]];
  const sides = ring.map(([x,y], i) => {
    const [u,v] = ring[(i+1)%ring.length];
    return Math.sign((u-x)*(lon-y) - (v-y)*(lat-x));
  });
  assert.ok(sides[0] && sides.every(s => s === sides[0]));
});

test('Уточнения Новохопёрска сохраняют площади, общую границу участков и номер приказа', () => {
  const { checks } = json('docs/voronezh-surveys26');
  const rings = new Map();
  for (const t of checks) {
    const ring = t.lines.map(line => line.split(/\s+/).slice(1).map(v => Math.round(Number(v) * 100)));
    assert.deepEqual(ring[0], ring.at(-1));
    let twice = 0;
    const [x0, y0] = ring[0];
    for (let i=1; i<ring.length; i++) {
      const [x,y] = ring[i-1], [u,v] = ring[i];
      twice += (x-x0)*(v-y0) - (y-y0)*(u-x0);
    }
    const area = Math.abs(twice) / 20000;
    assert.ok(Math.abs(area - t.candidate.area) < 0.001);
    if (t.mode === 'containment') {
      assert.deepEqual(t.pages, [7, 8]);
      assert.equal(ring.length, 26);
      assert.ok(Math.abs(area - t.printedArea) < 1);
      const old = reviewedCoordinates[t.id];
      assert.deepEqual([old.lat, old.lon], [old.previous.lat, old.previous.lon]);
      assert.notEqual(old.lon, t.candidate.lon);
    } else {
      assert.equal(Math.round(area), t.printedArea);
      rings.set(t.pages[0], new Set(ring.map(x => x.join('/'))));
      if (t.id) {
        const point = coordinates[t.id];
        assert.equal(point.url, t.source);
        assert.equal(point.reg, places.get(t.id).reg);
        assert.deepEqual([point.lat,point.lon], [t.candidate.lat,t.candidate.lon]);
      }
    }
  }
  assert.equal([...rings.get(46)].filter(x => rings.get(48).has(x)).length, 3);
});
