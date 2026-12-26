import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import regions from '../data/empire/index.json' with { type: 'json' };
import { distance, forRegion, lengths, makeWalk, nearby, routes, pairs } from '../src/journeys.mjs';

function point(reg, delta, changes = {}) {
  const pt = [39, 51 + delta / 1000];
  return { reg, title: reg, code: '36', facts: {}, pt, pos: pt, ...changes };
}

test('Начало фиксировано, соседние точки проходят в кратчайшем порядке', () => {
  // Four alternating distances north and south. Visiting in order of distance
  // from the start would double back three times.
  const start = point('старт', 0);
  const points = [
    start,
    point('юг', -1),
    point('север', 2),
    point('дальше на юг', -3),
    point('дальше на север', 4),
  ];
  const best = [start, points[1], points[3], points[2], points[4]];
  assert.deepEqual(nearby(points, start), best);
  assert.deepEqual(nearby(points.toReversed(), start), best);
});

test('Ненадёжные места исключены и в начале, и по пути. Два места не образуют прогулку', () => {
  const start = point('Дом купца', 0),
    next = point('Собор', 2);
  const invalid = [
    point('без метки', 3, { pos: null }),
    point('утрачен', 4, { facts: { lostYear: 1994 } }),
    point('примерно', 5, { facts: { approx: true } }),
    point('населённый пункт', 6, { facts: { locality: 'Город' } }),
    point('другой регион', 1, { code: '37' }),
    point('далеко', 8),
    point('«ДОМ КУПЦА».', 7),
    point('соседний флигель', 2.1),
    point('та же точка', 0),
  ];
  assert.deepEqual(nearby([start, next, ...invalid], start), []);
  for (const anchor of invalid.slice(0, 4)) assert.deepEqual(nearby([start, next, anchor], anchor), []);
});

test('Региональные архивы дают прогулки из 3–5 разных остановок с координатами', () => {
  const groups = { editorial: [], nearby: [], none: [] };
  const sizes = [0, 0, 0];
  const totals = [];
  const sets = new Set();
  for (const [id, name, count] of regions) {
    const bytes = readFileSync(new URL('../dist/web/empire/' + id + '.gz', import.meta.url));
    const items = JSON.parse(gunzipSync(bytes)).map(
      ([reg, title, year, address, pt, , , code, , facts]) => ({
        reg,
        title,
        year,
        address,
        pt,
        pos: pt.length ? pt : null,
        code,
        area: name,
        facts,
      })
    );
    assert.equal(items.length, count, id);
    const lookup = new Map(items.map((item) => [item.reg, item]));
    const get = (tour) => makeWalk(items, lookup, { id, tour, view: 'walks' });
    const editorial = forRegion(routes, id);
    for (const route of editorial) {
      const walk = get(route.id);
      assert.equal(walk?.id, route.id);
      assert.ok(walk.points.length >= 3 && walk.points.length <= 5);
      assert.equal(new Set(walk.points).size, walk.points.length);
      assert.ok(
        walk.points.every((o) => o.code === id && o.pos && !o.facts.approx && !o.facts.lostYear)
      );
    }
    let starts = 0;
    for (const obj of items) {
      const walk = get('near-' + obj.reg);
      if (!walk) continue;
      starts++;
      const { points, stops } = walk;
      assert.ok(walk.local && points[0] === obj && points.length >= 3 && points.length <= 5);
      assert.equal(points.length, stops.length);
      const regs = points.map((o) => o.reg);
      assert.equal(new Set(regs).size, points.length);
      assert.equal(new Set(points.map((o) => o.title)).size, points.length);
      sets.add(regs.sort().join('/'));
      for (let i = 0; i < points.length; i++) {
        const o = points[i];
        assert.ok(o.code === id && o.pos && !o.facts.approx && !o.facts.locality && !o.facts.lostYear);
        assert.equal(stops[i].reg, o.reg);
        if (!o.address?.trim()) assert.match(stops[i].story, /Адрес не указан/);
        assert.ok(distance(obj.pt, o.pt) <= 850);
        for (let j = 0; j < i; j++) assert.ok(distance(o.pt, points[j].pt) >= 30);
      }
      sizes[points.length - 3]++;
      totals.push(lengths(points).reduce((a, b) => a + b, 0));
    }
    const first = get();
    assert.equal(Boolean(first), !!(editorial.length || starts), id);
    if (editorial.length) assert.equal(first.id, editorial[0].id);
    else if (starts) assert.ok(first.local);
    groups[editorial.length ? 'editorial' : starts ? 'nearby' : 'none'].push(id);
  }
  totals.sort((a, b) => a - b);
  console.log({
    groups,
    sizes,
    starts: totals.length,
    median: totals[Math.floor(totals.length / 2)],
    sets: sets.size,
    min: totals.at(0),
    max: totals.at(-1),
  });
  assert.deepEqual(
    Object.values(groups).map((g) => g.length),
    [27, 51, 11]
  );
  assert.deepEqual(sizes, [1249, 888, 22952]);
});

test('Для каждого города со сравнением есть прогулка и источники остановок', () => {
  const pilot = JSON.parse(
    readFileSync('dist/web/index.html', 'utf8').split('id="data">')[1].split('</script>')[0]
  );
  for (const p of [...pairs, ...pilot.cityPairs])
    assert.ok(
      routes.some((w) => w.region === p.region && w.city === p.city),
      p.city
    );
  assert.equal(new Set(routes.map((w) => w.id)).size, routes.length);
  const stops = routes.flatMap((w) => w.stops);
  assert.equal(new Set(stops.map((s) => s.reg)).size, stops.length);
  for (const s of stops) {
    assert.ok(s.title && s.story && s.source, s.reg);
    assert.ok(/^https?:$/.test(new URL(s.url).protocol), s.reg);
  }
});

import { walkMarkers } from '../src/journeys.mjs';
test('Метки соседних остановок не перекрывают номера и сохраняют точки на линии маршрута', () => {
  const stops = [
    { x: 112, y: 129 },
    { x: 133, y: 131 },
    { x: 114, y: 140 },
    { x: 140, y: 144 },
    { x: 130, y: 125 },
  ];
  const marks = walkMarkers(stops, 360, 325);
  marks.forEach((p, i) => {
    assert.deepEqual(p.anchor || [p.x, p.y], [stops[i].x, stops[i].y]);
    for (const q of marks.slice(0, i)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 42);
  });
});
