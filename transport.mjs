import { paths, inset, terminals, wires, trolleyStops } from './src/trams.js';
import { writeFileSync } from 'node:fs';
function coordinate(x, y) {
  const lon = ((9976 + (x - 700) / 0.028 / 4096) / 16384) * 360 - 180;
  const lat =
    (Math.atan(Math.sinh(Math.PI * (1 - (2 * (5436 + (y - 920) / 0.028 / 4096)) / 16384))) * 180) /
    Math.PI;
  return [lon, lat].map((n) => Number(n.toFixed(6)));
}
const features = [];
for (const [network, lines, stops] of [
  ['tram', [...paths, inset], terminals],
  ['trolleybus', wires, trolleyStops],
]) {
  for (const line of lines)
    features.push({
      type: 'Feature',
      properties: { network, inset: line === inset },
      geometry: {
        type: 'LineString',
        coordinates: Array.from({ length: line.length / 2 }, (_, i) =>
          coordinate(line[i * 2], line[i * 2 + 1])
        ),
      },
    });
  for (const [x, y, name, routes] of stops)
    features.push({
      type: 'Feature',
      properties: { network, name, routes },
      geometry: { type: 'Point', coordinates: coordinate(x, y) },
    });
}
export const transportJSON =
  JSON.stringify(
    {
      type: 'FeatureCollection',
      name: 'Воронеж. Трамвай и троллейбус, 1989',
      source: 'https://commons.wikimedia.org/wiki/File:Voronezh-old.jpg',
      attribution:
        'Антон Буслов, 2006. Исторический атлас Воронежа и области — ручная векторизация, приблизительная привязка. Фрагменты сети, без служебных путей.',
      license: 'https://creativecommons.org/licenses/by-sa/3.0/',
      features,
    },
    null,
    2
  ) + '\n';
if (process.argv.includes('--export-transport')) writeFileSync('transport-1989.geojson', transportJSON);
