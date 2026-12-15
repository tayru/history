// A number is a house number only when the street is present in the catalogue.
export const modernSpelling = (s) =>
  s
    .toLowerCase()
    .replace(/[ёѣ]/g, 'е')
    .replaceAll('і', 'и')
    .replaceAll('ѳ', 'ф')
    .replace(/ъ(?!\p{L})/gu, '')
    .replace(/(^|\s)б\.\s*(?=дворянская|девицкая|московская)/g, '$1большая ')
    .replace(/(^|\s)м\.\s*(?=дворянская)/g, '$1малая ');
const clean = (s) =>
  modernSpelling(s)
    .replace(/(^|[\s,])(?:пр[- ]?т|пр-кт|просп|пр)(?=[.,\s]|$)/g, '$1проспект')
    .replace(/(^|[\s,])ул(?=[.,\s]|$)/g, '$1улица')
    .replace(/(^|[\s,])пер(?=[.,\s]|$)/g, '$1переулок')
    .replace(/(^|[\s,])(?:дом|д)\.?\s*(?=\d)/g, '$1')
    .replace(/[.,№«»"–—-]+/g, ' ')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ')
    .trim();
const types = /(?:^| )(улица|проспект|переулок|бульвар|площадь|набережная|шоссе|проезд)(?= |$)/;
const number = /\d{1,3}(?:\s?[а-яabcehkmoptxy])?(?:\/\d{1,3}[а-я]?)?/;
const house = new RegExp('^(' + number.source + ')$');
const withHouse = new RegExp('^(.+?) (' + number.source + ')$');
const houseKey = (s) =>
  s.replaceAll(' ', '').replace(/[abcehkmoptxy]/g, (c) => 'авсенкмортху'['abcehkmoptxy'.indexOf(c)]);
function streetKey(s) {
  const type = s.match(types)?.[1];
  const short = s.replace(types, '').trim();
  return type ? [type + ' ' + short, short] : [short];
}
export function historicAddress(query, object) {
  const street = clean(query).match(withHouse)?.[1];
  if (!street || !object.streetAliases) return false;
  const alias = streetKey(street.replace(/^воронеж /, '')).at(-1);
  return (
    !!alias && clean(object.streetAliases).includes(alias) && !clean(object.address).includes(alias)
  );
}

export function streetKeyForMap(s) {
  const text = clean(s)
    .replace('улица севастьяновский съезд', 'севастьяновский съезд')
    .replace('севостьяновский съезд', 'севастьяновский съезд')
    .replace('улица iii интернационала', 'улица 3 интернационала')
    .replace('улица 20 лет октября', 'улица 20 летия октября')
    .replace('улица освобождения труда', 'улица освобождение труда')
    .replace('улица бучкури', 'улица художника бучкури')
    .replace('улица металлистов гора', 'улица гора металлистов')
    .replace('20 летия влксм', '20 лет влксм');
  return streetKey(text)[0];
}
export function oldNamesIndex(rows) {
  const index = new Map();
  const key = streetKeyForMap;
  for (const row of rows) {
    if (row.referenceOnly) continue;
    const k = key(row.after);
    if (!index.has(k)) index.set(k, []);
    index.get(k).push(row);
  }
  return (name, lat, lon) => {
    const values = index.get(key(name));
    if (!values) return null;
    return values.filter(
      (row) =>
        (row.maxLat == null || lat < row.maxLat) &&
        (row.minLat == null || lat >= row.minLat) &&
        (row.maxLon == null || lon < row.maxLon) &&
        (row.minLon == null || lon >= row.minLon)
    );
  };
}
export function addressIndex(catalog, renames, city, older) {
  const streets = new Map();
  const oldNames = new Map();
  for (const x of renames) {
    if (x.place !== city || x.date !== '1918' || !x.after) continue;
    const key = streetKey(clean(x.after))[0];
    if (!oldNames.has(key)) oldNames.set(key, []);
    oldNames.get(key).push(x.before);
  }
  for (const o of catalog) {
    if (!o.address) continue;
    let names = [];
    for (const part of o.address.split(',')) {
      const text = clean(part);
      if (!text) continue;
      if (!house.test(text)) {
        names = streetKey(text);
        if (o.area === city) {
          const verified = older?.(text, o.lat, o.lon);
          const aliases =
            verified?.flatMap((x) => [x.before, ...(x.aliases || [])]) ?? oldNames.get(names[0]);
          if (verified?.length) o.former = [...new Set([...(o.former || []), ...verified])];
          if (aliases?.length) {
            o.streetAliases = [o.streetAliases, ...aliases].filter(Boolean).join(' ');
            for (const alias of aliases) {
              const keys = streetKey(clean(alias));
              names.push(...keys);
              if (
                keys.length === 1 &&
                (names[0].startsWith('улица ') || keys[0] === 'большая дворянская')
              )
                names.push('улица ' + keys[0]);
            }
          }
        }
        continue;
      }
      for (const name of names) {
        if (!streets.has(name)) streets.set(name, new Map());
        const houses = streets.get(name);
        const key = houseKey(text);
        if (!houses.has(key)) houses.set(key, new Set());
        houses.get(key).add(o);
      }
    }
  }
  const cityPrefix = clean(city) + ' ';
  return (query) => {
    let value = clean(query);
    const local = value.startsWith(cityPrefix);
    if (local) value = value.slice(cityPrefix.length);
    const match = withHouse.exec(value);
    if (!match) return null;
    const houses = streets.get(streetKey(match[1])[0]);
    if (!houses) return null;
    const hits = houses.get(houseKey(match[2])) || new Set();
    return local ? new Set([...hits].filter((o) => o.area === city)) : hits;
  };
}
