import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitPlan } from '../src/planTransform.mjs';
import { mapLink, readRoute } from '../src/mapRoute.mjs';
import { control, calibrated, planYear, checkDistances } from '../src/planRegistry.mjs';
import { insidePlan } from '../src/planTransform.mjs';
import { places1913 } from '../src/year1913.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import episodes from '../data/in-1913.json' with { type: 'json' };

const project = ({ lon, lat }) => [
  ((lon + 180) / 360) * 1048576 - 155 * 4096,
  (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 524288 - 83 * 4096,
];
test('Независимые точки на привязанных планах городов', () => {
  for (const [id, { points, checks }] of Object.entries(control)) {
    const t = fitPlan(points, project);
    assert.ok(t.a * t.d > t.b * t.c);
    assert.ok(checks.length >= ({ 30: 2, 44: 2, 69: 2, 62: 3, 63: 2, 64: 2, 66: 2, 71: 2, 76: 2 }[id] || 4));
    assert.ok(points.length >= 5);
    for (const [x, y] of [...points, ...checks])
      assert.ok(x >= 0 && y >= 0 && x < control[id].width && y < control[id].height);
    const distances = checks.map(([u, v, lon, lat, name]) => {
      assert.ok(!points.some((p) => p[4] === name));
      const [x, y] = t.at(u, v),
        [x0, y0] = project({ lon, lat });
      return (Math.hypot(x - x0, y - y0) * Math.cos((lat * Math.PI) / 180) * 40075016.69) / 1048576;
    });
    const rms = Math.sqrt(distances.reduce((s, d) => s + d * d, 0) / distances.length);
    console.log(id, distances.map(Math.round), Math.round(rms));
    assert.ok(
      rms < { 30: 90, 44: 115, 69: 110, 77: 115, 78: 26, 16: 85, 52: 15, 62: 18, 63: 82, 64: 65, 66: 105, 71: 102, 76: 60 }[id]
    );
  }
  assert.throws(() =>
    fitPlan(
      [
        [1, 1, 1, 1],
        [2, 2, 2, 2],
        [3, 3, 3, 3],
      ],
      project
    )
  );
});
test('Ссылка на шторку ограничена городами с привязкой и корректным диапазоном', () => {
  for (const id of Object.keys(control)) {
    const route = readRoute('#region=' + id + '&sheet=fade&amount=0&marks=0&set=1913');
    assert.equal(route.amount, 0);
    assert.deepEqual(readRoute(mapLink(route)), route);
    assert.equal(readRoute('#region=' + id + '&sheet=split&amount=110').amount, 100);
  }
  assert.equal(readRoute('#region=36&sheet=split').sheet, undefined);
});

test('Казанская врезка и легенда не дублируют основной лист', () => {
  const plan = calibrated('16', project);
  assert.ok(!insidePlan(plan, plan.transform.at(520, 815)));
  assert.ok(!insidePlan(plan, plan.transform.at(1520, 205)));
  assert.ok(insidePlan(plan, plan.transform.at(1170, 610)));
  const distances = checkDistances(control['16'].inset, project);
  console.log('врезка', distances.map(Math.round));
  assert.ok(
    distances.length >= 3 && Math.sqrt(distances.reduce((a, b) => a + b * b, 0) / distances.length) < 48
  );
});
test('В пределах планов Казани и Нижнего доступны все шесть проверенных историй', () => {
  for (const id of ['16', '52']) {
    const plan = calibrated(id, project);
    const data = JSON.parse(gunzipSync(readFileSync('dist/web/empire/' + id + '.gz'))).map(
      ([reg, title, year, , pt, , , , , facts]) => ({
        reg,
        title,
        year,
        pt,
        facts,
        episode: episodes[reg],
      })
    );
    const selected = places1913(data, false, planYear(id)).filter(
      (o) => o.pt.length && insidePlan(plan, project({ lon: o.pt[0], lat: o.pt[1] }))
    );
    const stories = selected.filter((o) => o.episode?.existsBy === planYear(id));
    console.log(
      id,
      selected.length,
      stories.map((o) => o.reg)
    );
    assert.equal(stories.length, 3);
  }
});
