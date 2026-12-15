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

import { paths, terminals, inset, wires, trolleyStops } from '../src/trams.js';

test('Трамвай 1989 года — 20 маршрутов, по две конечные на линиях сети', () => {
  const vertices = new Set();
  for (const line of [...paths, inset]) {
    assert.equal(line.length % 2, 0);
    for (let i = 0; i < line.length; i += 2) vertices.add(line.slice(i, i + 2).join(','));
  }
  const numbers = [];
  for (const [x, y, name, routes] of terminals) {
    assert.ok(vertices.has([x, y].join(',')), name);
    numbers.push(...routes.split(', ').map(Number));
  }
  assert.deepEqual(
    numbers.sort((a, b) => a - b),
    Array.from({ length: 42 }, (_, i) => 1 + Math.floor(i / 2)).filter((n) => n !== 17)
  );
});

test('Троллейбусные конечные лежат на линиях сети', () => {
  for (const [x, y, name] of trolleyStops)
    assert.ok(
      wires.some((line) => line.some((u, i) => i % 2 === 0 && u === x && line[i + 1] === y)),
      name
    );
});
