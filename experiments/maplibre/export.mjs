import { period } from '../../src/period.mjs';
import { dateMeaning } from '../../src/dateMeaning.mjs';
import { buildSync } from 'esbuild';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
const html = fs.readFileSync('../../dist/web/index.html', 'utf8');
globalThis.document = {
  getElementById: () => ({
    textContent: html.split('id="data">')[1].split('</script>')[0],
    remove() {},
  }),
};
globalThis.Image = globalThis.Path2D = class {};
buildSync({
  entryPoints: ['extract.js'],
  bundle: true,
  platform: 'node',
  outfile: 'node_modules/.atlas.cjs',
  loader: { '.png': 'dataurl', '.css': 'empty' },
});
const {
  fullCatalog,
  planSheets,
  formerNames,
  registerPictures,
  picturesFor,
  streetNamesFor,
  cityName,
  paths,
  wires,
  terminals,
  trolleyStops,
} = await import('./node_modules/.atlas.cjs').then((m) => m.default);
const rows = JSON.parse(gunzipSync(fs.readFileSync('../../dist/web/empire/all.gz')));
registerPictures(rows);
const records = new Map();
const local = (s) => {
  if (!s || s.startsWith('https:') || s.startsWith('data:')) return s;
  if (
    !/^(images|collection)\/[\w./-]+$/.test(s) ||
    s.includes('..') ||
    !fs.existsSync('../../dist/web/' + s)
  )
    return;
  fs.mkdirSync('dist/' + s.slice(0, s.lastIndexOf('/')), { recursive: true });
  fs.copyFileSync('../../dist/web/' + s, 'dist/' + s);
  return s;
};
function add(id, name, year, address, coord, era, region, photos) {
  if (!photos?.length) return;
  const city = cityName(region, address);
  const streets = streetNamesFor(region, address, coord, formerNames);
  const before = [city?.former, ...streets.map((s) => s.before)].filter(Boolean).join(' · ');
  const prev = records.get(id);
  const pics = prev?.pics || [];
  for (const p of photos) {
    if (!p.src || pics.some((v) => v.url === p.url)) continue;
    const src = local(p.thumb || p.src);
    if (src)
      pics.push({
        src,
        url: p.url,
        author: p.author,
        license: p.license,
        terms: p.terms,
        remote: p.remote,
      });
  }
  if (!pics.length) return;
  records.set(id, {
    id,
    name,
    year,
    dateInfo: dateMeaning(id, name, year),
    address,
    coord: coord?.length === 2 && coord.every(Number.isFinite) ? coord : prev?.coord,
    era: era || 'unknown',
    before: before || prev?.before,
    street: streets.length === 1 && region !== '36' ? streets[0].before : null,
    modern: streets[0]?.after,
    city: city?.city,
    former: city?.former,
    pics,
  });
}
for (const [id, n, y, a, p, , , r, , facts] of rows) {
  add(id, n, y, a, p, facts.dateInfo?.year ? period(y) : 'Имперский', r, picturesFor(id));
  if (records.has(id)) records.get(id).dateInfo = facts.dateInfo;
}
for (const o of fullCatalog)
  add(o.reg || o.id, o.title, o.year, o.address, o.pos ? [o.lon, o.lat] : [], o.era, '36', o.views);
const list = [...records.values()];
const write = (k, v) => fs.writeFileSync('dist/' + k + '.json', JSON.stringify(v));
const fc = (features) => ({ type: 'FeatureCollection', features });
const feature = (type, coordinates, properties) => ({
  type: 'Feature',
  geometry: { type, coordinates },
  properties,
});
write(
  'points',
  fc(list.flatMap(({ coord, era }, i) => (coord ? [feature('Point', coord, { i, era })] : [])))
);
fs.mkdirSync('dist/photos', { recursive: true });
for (let i = 0; i < list.length; i += 100)
  write(
    'photos/' + i / 100,
    list.slice(i, i + 100).map((o) => o.pics)
  );
write(
  'catalog',
  list.map(({ pics, ...r }) => r)
);
const xy = (x, y) => [
  ((9976 + x / 4096) * 360) / 16384 - 180,
  (Math.atan(Math.sinh(Math.PI * (1 - (5436 + y / 4096) / 8192))) * 180) / Math.PI,
];
const tr = (x, y) => xy((x - 700) / 0.028, (y - 920) / 0.028);
const routes = [];
for (const [lines, stops, color] of [
  [paths, terminals, '#c01922'],
  [wires, trolleyStops, '#076837'],
]) {
  for (const p of lines)
    routes.push(
      feature(
        'LineString',
        Array.from({ length: p.length / 2 }, (_, i) => tr(p[2 * i], p[2 * i + 1])),
        { color }
      )
    );
  for (const [x, y, name, num] of stops) routes.push(feature('Point', tr(x, y), { color, name, num }));
}
write('transport', fc(routes));
write('plans', planSheets);
for (const [y, s] of Object.entries(planSheets))
  if (s.m) fs.copyFileSync('../../dist/web/' + y + '.jpg', 'dist/' + y + '.jpg');
console.log(
  list.length,
  list.filter((o) => o.coord).length,
  list.filter((o) => o.before).length,
  new Set(list.map((o) => o.era))
);
buildSync({
  entryPoints: ['../../src/eras.js'],
  bundle: true,
  format: 'iife',
  globalName: 'atlasIcons',
  outfile: 'dist/icons.js',
  loader: { '.png': 'dataurl' },
});
