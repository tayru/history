import fs from 'node:fs';
import { inflateRawSync, gzipSync } from 'node:zlib';
import VT from 'geojson-vt';
import pbf from 'vt-pbf';
import { execFileSync } from 'node:child_process';
const [paths, cities] = JSON.parse(
  inflateRawSync(Buffer.from(JSON.parse(fs.readFileSync('../../src/natural-earth.json')), 'base64'))
);
const xy = (x, y) => [
  (x * 360) / 1048576 - 180,
  (Math.atan(Math.sinh(Math.PI * (1 - y / 524288))) * 180) / Math.PI,
];
const features = [];
for (const [i, s] of paths.entries())
  for (const part of s.split('M').slice(1)) {
    const a = part.trim().split(/[l ]+/).map(Number);
    let x = 0,
      y = 0;
    const line = [];
    for (let j = 0; j < a.length; j += 2) line.push(xy((x += a[j]), (y += a[j + 1])));
    if (line.length < 2) continue;
    features.push({
      type: 'Feature',
      properties: { i },
      geometry: {
        type: i < 2 ? 'Polygon' : 'LineString',
        coordinates: i < 2 ? [[...line, line[0]]] : line,
      },
    });
  }
for (const [x, y, name, pop] of cities)
  features.push({
    type: 'Feature',
    properties: { i: 4, name, pop },
    geometry: { type: 'Point', coordinates: xy(x, y) },
  });
const index = new VT({ type: 'FeatureCollection', features }, { maxZoom: 7, tolerance: 4 });
const tiles = [];
for (let z = 0; z <= 7; z++) {
  const n = 2 ** z;
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n * 0.43; y++) {
      if (x < n * 0.5 && x > n * 0.1) continue;
      const t = index.getTile(z, x, y);
      if (t)
        tiles.push([
          z,
          x,
          y,
          gzipSync(pbf.fromGeojsonVt({ earth: t }, { version: 2 })).toString('base64'),
        ]);
    }
}
execFileSync('python', ['pack.py', 'earth'], { input: JSON.stringify(tiles) });
console.log('earth', tiles.length);
