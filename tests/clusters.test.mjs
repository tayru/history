import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clusterCache, clusters } from '../src/clusters.mjs';
test('Кэш живёт только до изменения видимой области, данных или выбора', () => {
  const nodes = [0, 5, 5, 70, 1000].map((x) => ({ pos: [x, 0] }));
  const args = [nodes, null, 400, 300, 0, 0, 1, 30];
  const group = clusterCache();
  const base = group(...args);
  assert.deepEqual(
    base.map((g) => g.items.length),
    [3, 1]
  );
  assert.equal(group(...args), base);
  for (const [i, v] of [
    [0, nodes.slice(1)],
    [1, nodes[0]],
    [2, 500],
    [3, 500],
    [4, 200],
    [5, 200],
    [6, 2],
    [7, 4],
  ]) {
    const next = args.slice();
    next[i] = v;
    const changed = group(...next);
    assert.notEqual(changed, group(...args));
    assert.deepEqual(changed, clusters(...next));
  }
  assert.deepEqual(
    base.map((g) => g.items.length),
    [3, 1]
  );
});
test('Совпадающие координаты и выбранная точка остаются раздельными', () => {
  const nodes = Array.from({ length: 35000 }, () => ({ pos: [5, 5] }));
  const [g] = clusters(nodes, nodes[4], 400, 300, 0, 0, 1, 40);
  assert.equal(g.items.length, 34999);
  assert(!g.items.includes(nodes[4]));
});
