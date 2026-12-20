import { readDetails } from './catalogue-details.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { buildSync } from 'esbuild';
import { cityName } from './src/cityNames.mjs';
import { streetNamesFor } from './src/imperialStreets.mjs';
import { addressIndex, oldNamesIndex } from './src/address.mjs';
import { attachDetails } from './src/empireDetails.mjs';
import streets from './data/old-streets.json' with { type: 'json' };
import national from './data/imperial-streets.json' with { type: 'json' };

import { verifiedTowns, verifiedStreets } from './src/verifiedNames.mjs';

function nameCoverage() {
  const load = (name) => {
    const data = readFileSync(new URL('./data/' + name, import.meta.url));
    return JSON.parse(name.endsWith('.gz') ? gunzipSync(data) : data);
  };
  const former = oldNamesIndex(streets);
  const entries = readDetails();
  const cityStreets = new Set(streets);
  const used = new Set();
  const usedTowns = new Set();
  const usedPilot = new Set();
  const missing = new Map();
  const counts = () => ({
    records: 0,
    town: 0,
    street: 0,
    both: 0,
    any: 0,
    mappedAny: 0,
    verifiedTown: 0,
    verifiedStreet: 0,
    verifiedAny: 0,
  });
  function add(row, code, location, matches, mapped) {
    const hasTown = Boolean(location);
    const hasStreet = matches.length > 0;
    const town = hasTown && verifiedTowns.has(code + '/' + location.former);
    const street = matches.some((m) =>
      verifiedStreets.has((cityStreets.has(m) ? 'Воронеж' : m.note.split(' · ')[0]) + '/' + m.before)
    );
    row.records++;
    if (hasTown) row.town++;
    if (hasStreet) row.street++;
    if (hasTown && hasStreet) row.both++;
    if (hasTown || hasStreet) row.any++;
    if (mapped && (hasTown || hasStreet)) row.mappedAny++;
    if (town) row.verifiedTown++;
    if (street) row.verifiedStreet++;
    if (town || street) row.verifiedAny++;
  }
  const total = counts();
  const regions = load('empire/index.json').map(([id, name, size]) => {
    const stats = { id, name, ...counts() };
    for (const raw of load('empire/' + id + '.gz')) {
      const [, , , address, pt] = attachDetails(raw, id, null, entries[raw[0]]);
      const town = cityName(id, address, pt);
      const matched = streetNamesFor(id, address, pt, former);
      for (const row of [stats, total]) add(row, id, town, matched, pt.length);
      if (town) usedTowns.add(town);
      for (const m of matched) used.add(m);
      if (!matched.length) {
        const parts = address.split(/[,;]/).map((part) => part.trim());
        const city = parts.find((p) => /^(?:город |г\.\s*)[А-ЯЁ]/.test(p));
        const road = parts.find((p) => /^(?:ул\.|улица |площадь |проспект |переулок )/i.test(p));
        if (city && road) {
          const label = id + ' · ' + city.replace(/^(?:город |г\.\s*)/, '') + ' · ' + road;
          missing.set(label, 1 + (missing.get(label) || 0));
        }
      }
    }
    if (stats.records !== size) throw Error('Несоответствие счётчика для ' + id);
    return stats;
  });
  const region = load('region.json');
  const research = load('research.json');
  const registry = load('registry.json');
  const all = [...load('history.json').catalog, ...region.catalog];
  for (const obj of all) {
    obj.area = obj.town === undefined ? 'Воронеж' : obj.district;
    if (!obj.address && registry[obj.reg]) obj.address = research.addresses[obj.reg] || '';
    const point = research.coordinates[obj.id];
    if (!Number.isFinite(obj.lat) && point) {
      obj.lat = point.lat;
      obj.lon = point.lon;
    }
  }
  addressIndex(all, region.renames, 'Воронеж', former);
  const pilot = { all: counts(), city: counts(), searchOnly: 0 };
  for (const obj of all) {
    const matched = obj.former || [];
    for (const m of matched) usedPilot.add(m);
    if (obj.streetAliases && !matched.length) pilot.searchOnly++;
    add(pilot.all, '36', null, matched, Number.isFinite(obj.lat));
    if (obj.area === 'Воронеж') add(pilot.city, '36', null, matched, Number.isFinite(obj.lat));
  }
  const vocabulary = {
    streetRows: national.reduce((n, r) => n + r[3].length, 0),
    streetTowns: new Set(national.map(([id, city]) => id + '/' + city)).size,
    streetRegions: new Set(national.map(([id]) => id)).size,
    usedNational: [...used].filter((m) => !cityStreets.has(m)).length,
    usedVoronezh: [...used].filter((m) => cityStreets.has(m)).length,
    usedTowns: usedTowns.size,
    pilotRows: streets.length,
    referenceOnly: streets.filter((r) => r.referenceOnly).length,
    usedPilot: usedPilot.size,
  };
  return {
    total,
    pilot,
    vocabulary,
    regions,
    review: [...missing].sort((a, b) => b[1] - a[1]).slice(0, 30),
  };
}
if (process.argv[2] === '--json') {
  console.log(JSON.stringify(nameCoverage(), null, 2));
  // Avoid loading the browser gallery or depending on a completed build for this mode.
} else {
  const data = JSON.parse(
    readFileSync('dist/web/index.html', 'utf8').split('id="data">')[1].split('</script>')[0]
  );
  const rows = JSON.parse(gunzipSync(readFileSync('dist/web/empire/all.gz')));
  const code = buildSync({
    entryPoints: ['src/EmpireGallery.jsx'],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    external: ['react', 'react/*'],
    jsx: 'automatic',
    write: false,
    loader: { '.png': 'dataurl', '.svg': 'dataurl' },
  }).outputFiles[0].text;
  const mod = {};
  new Function('module', 'require', 'document', 'Image', 'Path2D', code)(
    mod,
    createRequire(import.meta.url),
    { getElementById: () => ({ textContent: JSON.stringify(data), remove() {} }) },
    class {},
    class {}
  );
  const { registerPictures, picturesFor } = mod.exports;
  registerPictures(rows);
  const vrn = oldNamesIndex(streets);
  const result = rows.map(([reg, title, , address, pt, , , region]) => {
    const city = cityName(region, address, pt);
    const streets = streetNamesFor(region, address, pt, vrn);
    return [
      reg,
      region,
      title,
      address,
      picturesFor(reg)?.length ? 'да' : 'нет',
      city?.former || '',
      city?.period || '',
      city?.url || '',
      streets.map((s) => s.before).join(' / '),
      streets.map((s) => s.url).join(' '),
    ];
  });
  for (const group of [result, result.filter((r) => r[4] === 'да')]) {
    const city = group.filter((r) => r[5]),
      street = group.filter((r) => r[8]);
    console.log({
      records: group.length,
      city: city.length,
      cities: new Set(city.map((r) => r[5])).size,
      street: street.length,
      any: group.filter((r) => r[5] || r[8]).length,
    });
  }
  if (process.argv[2]) {
    const quote = (v) =>
      '"' +
      String(v)
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    writeFileSync(
      process.argv[2],
      '\ufeff' +
        [
          [
            'ЕГРКН',
            'Регион',
            'Объект',
            'Адрес',
            'С фото',
            'Прежнее название города',
            'Период',
            'Источник по городу',
            'Прежнее название улицы',
            'Источник по улице',
          ],
          ...result,
        ]
          .map((r) => r.map(quote).join(';'))
          .join('\r\n')
    );
  }
}
