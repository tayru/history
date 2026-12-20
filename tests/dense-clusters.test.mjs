import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clusterCache, clusters } from '../src/clusters.mjs';

// Deliberately exhaustive oracle. It checks both the exact centroid and order
// of selectable records, including groups merged after their centres drift.
function reference(nodes, focus, w, h, x, y, scale, gap) {
  const groups = [];
  for (const item of nodes) {
    if (item === focus) continue;
    const u = w / 2 + (item.pos[0] - x) * scale;
    const v = h / 2 + (item.pos[1] - y) * scale;
    if (u < -2 * gap || u > w + 2 * gap || v < -2 * gap || v > h + 2 * gap) continue;
    const g = groups.find((b) => (b.x - u) ** 2 + (b.y - v) ** 2 < gap ** 2);
    if (!g) groups.push({ x: u, y: v, items: [item] });
    else {
      g.items.push(item);
      g.x += (u - g.x) / g.items.length;
      g.y += (v - g.y) / g.items.length;
    }
  }
  for (let i = 0; i < groups.length; i++) {
    const a = groups[i];
    for (let j = groups.length - 1; j > i; j--) {
      const b = groups[j];
      if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 > (gap * 0.91) ** 2) continue;
      const t = b.items.length / (a.items.length + b.items.length);
      a.x += (b.x - a.x) * t;
      a.y += (b.y - a.y) * t;
      a.items.push(...b.items);
      groups.splice(j, 1);
    }
  }
  return groups;
}

function points(n) {
  let seed = 87;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: n }, (_, id) => ({
    id,
    pos: [Math.round(2300 * random() - 1150), Math.round(1200 * random() - 600)],
  }));
}

test('Сетка сохраняет состав, порядок и центры групп при смещении между ячейками', () => {
  const nodes = points(4600);
  for (const gap of [17, 30, 45, 76]) {
    const args = [nodes, nodes[42], 1400, 900, 2.71, -1.5, 0.8, gap];
    assert.deepEqual(clusters(...args), reference(...args));
  }
});

test('После приближения, смещения и возврата видны все точки на границах области', () => {
  const nodes = points(6000);
  const group = clusterCache();
  for (const [x, y, scale] of [
    [0, 0, 1],
    [0, 0, 3],
    [30, 4, 12],
    [35, 7, 18],
    [870, 395, 18],
    [920, 420, 4],
    [0, 0, 0.25],
  ]) {
    const expected = clusters(nodes, null, 360 + 256, 530 + 256, x, y, scale, 40);
    for (const g of expected) {
      g.x -= 128;
      g.y -= 128;
    }
    assert.deepEqual(group(nodes, null, 360, 530, x, y, scale, 40), expected);
  }
});

test('Последовательное приближение не обращается повторно к далёким точкам', () => {
  let reads = 0;
  const nodes = points(2500);
  nodes.push({
    get pos() {
      reads++;
      return [50000, 50000];
    },
  });
  const group = clusterCache();
  for (const scale of [1, 2]) group(nodes, null, 360, 500, 0, 0, scale, 40);
  reads = 0;
  group(nodes, null, 360, 500, 0, 0, 3, 40);
  assert.equal(reads, 0);
  group(nodes, null, 360, 500, 50000, 50000, 3, 40);
  assert.ok(reads > 0);
});
