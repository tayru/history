import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildSync } from 'esbuild';
import { cityName } from './src/cityNames.mjs';
import { streetNamesFor } from './src/imperialStreets.mjs';
import { oldNamesIndex } from './src/address.mjs';
import streets from './data/old-streets.json' with { type: 'json' };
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
import { createRequire } from 'node:module';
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
  const city = cityName(region, address);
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
