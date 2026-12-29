import { cityAddress } from './cityNames.mjs';
import { streetKeyForMap, modernSpelling } from './address.mjs';
import nationalStreets from '../data/imperial-streets.json' with { type: 'json' };
const streets = typeof __VORONEZH_ONLY__ !== 'undefined' && __VORONEZH_ONLY__ ? [] : nationalStreets;
const cities = new Map();
const key = (s) => modernSpelling(s).trim().replace(/\s+/g, ' ');
const streetKey = (s) =>
  streetKeyForMap(s.replace(/^(?:пл\.)\s*/i, 'площадь ').replace(/ул\.(?=[А-ЯЁ])/gi, 'улица '));
for (const [region, city, url, items] of streets) {
  const id = region + '/' + key(city);
  const index = cities.get(id) || new Map();
  for (const [after, before, aliases = [], section, period = section?.note] of items) {
    const info = {
      before,
      after,
      url,
      section,
      note: city + ' · современное название — ' + after + '.' + (period ? ' ' + period : ''),
    };
    for (const variant of [after, ...aliases]) {
      const k = streetKey(variant);
      const entries = index.get(k) || [];
      if (
        entries.some(
          ({ section: other }) =>
            !section ||
            !other ||
            !(
              section.maxLat < other.minLat ||
              other.maxLat < section.minLat ||
              other.maxLon < section.minLon ||
              section.maxLon < other.minLon
            )
        )
      )
        throw Error('Повтор улицы ' + id + ' ' + k);
      entries.push(info);
      index.set(k, entries);
    }
  }
  cities.set(id, index);
}
export function streetNamesFor(region, address, pt, voronezh) {
  let index;
  const result = new Set();
  for (const fragment of cityAddress(region, address).split(
    /[,;]|\s*(?:\/|\sугол\s)\s*(?=(?:ул\.|улица |пер\.|переулок |проспект |просп\.|пр\.|пл\.|площадь ))/i
  )) {
    if (/^\s*г\.\s*о\.(?:\s|$)|\sг\.\s*о\.\s*$/i.test(fragment)) continue;
    const part = key(fragment);
    if (!part) continue;
    const town = part.replace(/^(?:г\.\s*|город |г )/, '').replace(/ г\.?$/, '');
    // The federal city can be followed by a municipal town with its own streets.
    if (
      region === '78' &&
      /^(?:петергоф|павловск|пушкин|кронштадт|сестрорецк|колпино|красное село|ломоносов|зеленогорск)$/.test(
        town
      )
    ) {
      if (result.size || (index && index !== cities.get('78/санкт-петербург'))) return [];
      index = cities.get('78/' + town);
      if (!index) return [];
      continue;
    }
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
    } else {
      const match =
        index.get(k) ?? index.get(k.replace(/^(улица|переулок|проспект) (?:им|имени) /, '$1 '));
      if (!match) continue;
      for (const row of match) {
        const { section } = row;
        // Ambiguous intersections and ungeocoded records stay out of partial matches.
        if (
          section &&
          !(
            Number.isFinite(pt?.[1]) &&
            Number.isFinite(pt?.[0]) &&
            pt[1] >= (section.minLat ?? -90) &&
            pt[1] <= (section.maxLat ?? 90) &&
            pt[0] >= (section.minLon ?? -180) &&
            pt[0] <= (section.maxLon ?? 180)
          )
        )
          continue;
        result.add(row);
      }
    }
  }
  return [...result];
}

// Keep words of a known street name together. Otherwise e.g. «Большая»
// from one street can combine with «Владимирская» from the region.
export function streetQueryTerms(normalize) {
  const phrases = new Set();
  for (const [, , , items] of streets) {
    for (const [, before] of items) {
      const phrase = normalize(before).replace(
        /^(?:улица|переулок|проспект|площадь) | (?:улица|переулок|проспект|площадь)$/g,
        ''
      );
      if (phrase.includes(' ')) phrases.add(phrase);
    }
  }
  const ordered = [...phrases].sort((a, b) => b.length - a.length);
  return (query) => {
    const text = normalize(query);
    if (!text.includes(' ')) return text ? [text] : [];
    let rest = ' ' + text + ' ';
    const found = [];
    for (const phrase of ordered) {
      if (!rest.includes(' ' + phrase + ' ')) continue;
      found.push(phrase);
      rest = rest.replace(' ' + phrase + ' ', '  ');
    }
    return found.concat(rest.split(' ').filter(Boolean));
  };
}
