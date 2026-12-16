import { streetKeyForMap, modernSpelling } from './address.mjs';
import streets from '../data/imperial-streets.json' with { type: 'json' };
const cities = new Map();
const key = (s) => modernSpelling(s).trim().replace(/\s+/g, ' ');
const streetKey = (s) =>
  streetKeyForMap(s.replace(/^(?:пл\.)\s*/i, 'площадь ').replace(/ул\.(?=[А-ЯЁ])/gi, 'улица '));
for (const [region, city, url, items] of streets) {
  const id = region + '/' + key(city);
  const index = cities.get(id) || new Map();
  for (const [after, before] of items) {
    const k = streetKey(after);
    if (index.has(k)) throw Error('Повтор улицы ' + id + ' ' + k);
    index.set(k, { before, after, url, note: city + ' · современное название — ' + after + '.' });
  }
  cities.set(id, index);
}
export function streetNamesFor(region, address, pt, voronezh) {
  let index;
  const result = new Set();
  for (const fragment of (address || '').split(/[,;]/)) {
    const part = key(fragment).replace(/ г\.о\.$/, '');
    if (!part) continue;
    if (
      region === '78' &&
      /^(?:петергоф|павловск|пушкин|кронштадт|сестрорецк|колпино|красное село|ломоносов|зеленогорск)$/.test(
        part
      )
    )
      return [];
    const town = part.replace(/^(?:г\.\s*|город |г )/, '').replace(/ г\.?$/, '');
    const id = region + '/' + town;
    if (cities.has(id) || id === '36/воронеж') {
      if (index) return [];
      index = cities.get(id) || voronezh;
      continue;
    }
    if (
      /^(?:г\.\s*|город |пос\.|поселок |пгт\.? |село |с\.\s*[а-я]|деревня |дер\. |д\.\s*[а-я]|станица |хутор |р\.п\.)/.test(
        part
      )
    )
      return [];
    if (!index) continue;
    const k = streetKey(fragment.trim());
    if (index === voronezh) {
      const matches = voronezh(k, pt?.[1], pt?.[0]) || [];
      if (matches.length === 1) result.add(matches[0]);
    } else if (index.has(k)) result.add(index.get(k));
  }
  return [...result];
}
