import { readDetails } from './catalogue-details.mjs';
import { readFileSync as file } from 'node:fs';
import { gunzipSync as unzip } from 'node:zlib';
import { attachDetails } from './src/empireDetails.mjs';
function read(key) {
  const raw = file(new URL('./data/empire/' + key, import.meta.url));
  return JSON.parse(key.endsWith('.gz') ? unzip(raw) : raw);
}
const details = readDetails();
const all = [],
  groups = new Map(),
  same = new Map(),
  rad = Math.PI / 180;
function add(index, k, v) {
  if (!index.has(k)) index.set(k, []);
  index.get(k).push(v);
}
const regions = read('index.json').map(([region, name, size]) => {
  const cards = read(region + '.gz').map((raw) => attachDetails(raw, region, null, details[raw[0]]));
  const points = [];
  for (const [reg, title, , address, coords, , , id, , facts] of cards) {
    if (!coords.length) continue;
    const [lon, lat] = coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180)
      throw Error('Координаты ' + reg);
    const x = lon < 0 ? lon + 360 : lon,
      y = Math.asinh(Math.tan(lat * rad)) / rad;
    const item = { reg, id, title, address, x, y, coords, qid: facts.qid };
    all.push(item);
    points.push(item);
    add(groups, coords.join(','), item);
    if (address) add(same, [id, title.toLowerCase(), address.toLowerCase(), coords].join('|'), item);
  }
  const extremes = [];
  for (const axis of ['x', 'y']) {
    const ordered = [...points].sort((a, b) => a[axis] - b[axis]);
    const span = ordered.at(-1)?.[axis] - ordered[0]?.[axis];
    if (!span || ordered.length < 5) continue;
    for (const rows of [ordered, ordered.slice().reverse()]) {
      const gap = Math.abs(rows[0][axis] - rows[1][axis]);
      const isolated = gap / span;
      if (isolated < 0.12) continue;
      const { reg, title, address, coords, qid } = rows[0];
      extremes.push({ reg, title, address, coords, qid, axis, share: Math.round(100 * isolated) });
    }
  }
  return { id: region, name, size, mapped: points.length, extremes };
});
function summarize(index) {
  const repeats = [...index.values()]
    .filter((items) => items.length > 1)
    .sort((a, b) => b.length - a.length);
  return {
    groups: repeats.length,
    cards: repeats.reduce((n, a) => n + a.length, 0),
    max: repeats
      .slice(0, 20)
      .map((items) => ({
        count: items.length,
        region: items[0].id,
        coords: items[0].coords,
        address: items[0].address,
        records: items.slice(0, 4).map((o) => [o.reg, o.title]),
      })),
  };
}
// Optional GeoJSON MultiPolygon coordinate arrays, keyed by catalogue region.
// A local equirectangular approximation is sufficient for the 5 km review queue.
// A miss is a reason to compare the sources, never a reason to delete a place.
function compareShapes(path) {
  const boundaries = JSON.parse(file(path));
  const outside = [];
  for (let item of all) {
    const rings = boundaries[item.id];
    if (!rings?.length) throw Error(item.id);
    const scale = Math.cos(item.coords[1] * rad);
    let min = Infinity,
      inside = false;
    for (let polygon of rings) {
      let inpoly = false;
      for (let ring of polygon) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          let [ax, ay] = ring[i],
            [bx, by] = ring[j];
          ax = (((ax + 360 - item.x + 180) % 360) - 180) * scale;
          ay -= item.coords[1];
          bx = (((bx + 360 - item.x + 180) % 360) - 180) * scale;
          by -= item.coords[1];
          if (ay > 0 != by > 0 && ax - ((bx - ax) * ay) / (by - ay) > 0) inpoly = !inpoly;
          const dx = bx - ax,
            dy = by - ay,
            t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
          const x = ax + dx * t,
            y = ay + dy * t;
          min = Math.min(min, x * x + y * y);
        }
      }
      if (inpoly) {
        inside = true;
        break;
      }
    }
    if (!inside) outside.push({ km: +(Math.sqrt(min) * 111.2).toFixed(2), ...item });
  }
  outside.sort((a, b) => b.km - a.km);
  return {
    outside: outside.length,
    over5km: outside.filter((p) => p.km > 5).map(({ x, y, ...rest }) => rest),
  };
}
console.log(
  JSON.stringify(
    {
      total: all.length,
      locations: groups.size,
      coincident: summarize(groups),
      identical: summarize(same),
      regions,
      boundaries: process.argv[2] ? compareShapes(process.argv[2]) : undefined,
    },
    null,
    2
  )
);
