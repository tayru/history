import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';

const packed = JSON.parse(readFileSync(new URL('../src/natural-earth.json', import.meta.url)));
const [paths, towns, boundaries] = JSON.parse(inflateRawSync(Buffer.from(packed, 'base64')));
function decode(path) {
  const points = [];
  for (const piece of path.split('M').slice(1)) {
    const values = piece.split(/[l ]+/).map(Number);
    assert.ok(values.length >= 4 && values.length % 2 === 0);
    let x = 0,
      y = 0;
    for (let i = 0; i < values.length; i += 2) {
      x += values[i];
      y += values[i + 1];
      assert.ok(x >= 0 && x <= 1048576 && y >= 0 && y <= 1048576);
      points.push([
        (x * 360) / 1048576 - 180,
        (Math.atan(Math.sinh(Math.PI * (1 - y / 524288))) * 180) / Math.PI,
      ]);
    }
  }
  return points;
}

test('Обновление границ сохраняет физические слои, города и остальные административные линии', () => {
  const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  assert.equal(
    digest([paths.slice(0, 3), towns]),
    'b808a1128ed66a799b8f28597df580090b6ae34329387d1ddd341848a4ae20bf'
  );
  // The old administrative layer minus its single Sevastopol polyline.
  assert.equal(digest(paths[3]), 'd980200f60a267ecc815714fd2b557e31bef9855827741f0d25b3916c2f911f2');
});

test('Шесть регионов имеют общие внутренние линии без дублирующей внешней границы', () => {
  const local = decode(boundaries.internal);
  const perimeter = decode(boundaries.external);
  const old = decode(paths[3]);
  assert.ok(local.length > 950 && perimeter.length > 6500);
  function has(points, x, y, radius) {
    return points.some(([lon, lat]) => Math.hypot(lon - x, lat - y) < radius);
  }
  // Sample interior vertices on the eight connected 10m line strings.
  for (const [x, y] of [
    [33.72974, 44.55403],
    [34.39236, 46.00912],
    [34.79645, 46.83953],
    [35.26749, 46.25964],
    [37.10323, 47.36557],
    [38.2513, 48.63858],
    [39.70768, 48.94889],
    [38.26366, 47.42182],
  ]) {
    assert.ok(has(local, x, y, 0.001));
    assert.ok(!has(perimeter, x, y, 0.05));
    assert.ok(!has(old, x, y, 0.05));
  }
  assert.ok(has(perimeter, 37.91862, 49.30699, 0.001));
  assert.ok(!has(local, 37.91862, 49.30699, 0.05));
});
