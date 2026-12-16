import fs from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import vt from 'geojson-vt';
import pbf from 'vt-pbf';
import { streetLines } from '../../src/streetLines.mjs';
import { execFileSync } from 'node:child_process';
const read = (k) => JSON.parse(fs.readFileSync('../../data/' + k + '.json'));
const geo = read('geo'),
  old = read('old-streets'),
  features = [];
function coords(p) {
  const a = [];
  for (let i = 0; i < p.length; i += 2)
    a.push([
      ((9976 + p[i] / 4096) * 360) / 16384 - 180,
      (Math.atan(Math.sinh(Math.PI * (1 - (5436 + p[i + 1] / 4096) / 8192))) * 180) / Math.PI,
    ]);
  return a;
}
function add(k, p, name = '', modern = '') {
  let c = coords(p);
  if (c.length < 2) return;
  if (k < 4) c = [c.concat([c[0]])];
  features.push({
    type: 'Feature',
    properties: { k, name, modern },
    geometry: { type: k < 4 ? 'Polygon' : 'LineString', coordinates: c },
  });
}
for (const [k, ...p] of geo.data) add(k, p);
const streets = streetLines(old, [
  ...geo.labels,
  ...read('street-geometry').features.map((f) => f.label),
]);
streets.forEach((lines, i) => lines.forEach((p) => add(9, p, old[i].before, old[i].after)));
for (const [name, type, p] of geo.labels) if (type !== 'place') add(10, p, name);
const idx = new vt({ type: 'FeatureCollection', features }, { maxZoom: 15, tolerance: 2 });
const tiles = [];
for (let z = 12; z <= 15; z++) {
  const d = 2 ** (z - 14);
  for (let x = Math.floor(9974 * d); x < 9979 * d; x++)
    for (let y = Math.floor(5433 * d); y < 5439 * d; y++) {
      const t = idx.getTile(z, x, y);
      if (t)
        tiles.push([
          z,
          x,
          y,
          gzipSync(pbf.fromGeojsonVt({ city: t }, { version: 2 })).toString('base64'),
        ]);
    }
}
fs.mkdirSync('dist', { recursive: true });
execFileSync('python', ['pack.py'], { input: JSON.stringify(tiles) });
await import('./earth.mjs');
await import('./export.mjs');
for (const file of [
  'node_modules/maplibre-gl/dist/maplibre-gl.js',
  'node_modules/maplibre-gl/dist/maplibre-gl.css',
  'node_modules/pmtiles/dist/pmtiles.js',
])
  fs.copyFileSync(file, 'dist/' + file.split('/').pop());

fs.copyFileSync('index.html', 'dist/lab.html');
const style = fs.readFileSync('style.js', 'utf8').split('export {')[0];
fs.writeFileSync(
  'dist/app.js',
  style + fs.readFileSync('app.js', 'utf8').replace(/^import .*style.js';/, '')
);
await import('./shell.mjs');
