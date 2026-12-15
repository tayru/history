import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anchors, triangles } from '../src/routeLayer.js';

test('Сетка схемы 1989 года покрывает весь лист без перевёрнутых треугольников', () => {
  const edges = new Map();
  for (const triangle of triangles) {
    for (const offset of [0, 2]) {
      const [[x, y], [u, v], [a, b]] = triangle.map((i) => anchors[i].slice(offset));
      assert.ok((u - x) * (b - y) > (v - y) * (a - x), triangle.join(','));
    }
    triangle.forEach((v, i) => {
      const key = [v, triangle[(i + 1) % 3]].sort().join(',');
      edges.set(key, (edges.get(key) || 0) + 1);
    });
  }
  assert.equal(new Set(triangles.flat()).size, anchors.length);
  assert.equal([...edges.values()].filter((n) => n === 1).length, 4);
  assert.ok([...edges.values()].every((n) => n <= 2));
});

test('Хользунова пересекает 60-й Армии западнее Московского проспекта', () => {
  const crossing = (x) => anchors.find(([u]) => Math.abs(u - x) < 0.5);
  const [, , west, y] = crossing(223);
  const [, , east, z] = crossing(286);
  assert.ok(Math.abs(west - 256.5) < 1 && Math.abs(east - 304.25) < 1);
  assert.ok(Math.abs(y - z) < 5);
});
