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
  // In "Набережная улица", Набережная is the name, not the street type.
  if (s === 'набережная улица') s = 'улица набережная';
  const type = s.match(types)?.[1];
  if (type === s) return [s];
  const short = s.replace(types, '').trim();
  return type ? [type + ' ' + short, short] : [short];
}
export function historicAddress(query, object) {
  const street = clean(query).match(withHouse)?.[1];
  if (!street || !object.streetAliases) return false;
  const town = clean(object.town || 'Воронеж');
  const alias = streetKey(street.startsWith(town + ' ') ? street.slice(town.length + 1) : street).at(-1);
  return (
    !!alias && clean(object.streetAliases).includes(alias) && !clean(object.address).includes(alias)
  );
}

export function streetKeyForMap(s) {
  const text = clean(s)
    .replace(/(^| )средне московская(?= |$)/, '$1среднемосковская')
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
const townKey = (area, town) => area + '/' + clean(town);
const noType = (s) => s.replace(/^(?:город|село|пос[её]лок|хутор|деревня|слобода) /i, '');

// Current postal and catalogue spellings, not historical renames. Never apply
// these substitutions to a query globally (Новая Усмань also has 20 лет ВЛКСМ).
const addressForms = new Map();
for (const [area, town, ...forms] of [
  ['Воронеж', 'Воронеж', 'улица 20 лет ВЛКСМ', 'улица 20-летия ВЛКСМ'],
  ['Воронеж', 'Воронеж', 'улица Освобождения Труда', 'улица Освобождение труда'],
  ['Воронеж', 'Воронеж', 'Мало-Терновая улица', 'Малая Терновая улица'],
  ['Воронеж', 'Воронеж', 'Севастьяновский съезд', 'Севостьяновский съезд',
    'улица Севастьяновский съезд', 'улица Севостьяновский съезд'],
  ['Острогожский', 'Острогожск', 'бульвар Крамского', 'улица Крамского'],
]) {
  const keys = forms.map((name) => streetKey(clean(name))[0]);
  for (const key of keys) addressForms.set(townKey(area, town) + '/' + key, keys);
}

// The regional catalogue has town names but does not disambiguate e.g. the city
// and the village of Liski. Keep their histories on the typed locality records.
export function localityIndex(local, renames) {
  const places = new Map();
  for (const x of local) {
    const key = townKey(x[0], x[1]);
    if (!places.has(key)) places.set(key, []);
    places.get(key).push(x);
    x.names = [];
  }
  for (const row of renames) {
    if (row.scope !== 'locality' && (row.place || row.kind !== 'Переименование')) continue;
    const type = row.localType || row.after.match(/^(город|село|посёлок|хутор|деревня) /)?.[1];
    const after = row.scope === 'locality' ? row.after : noType(row.after);
    const matches = places.get(townKey(row.area, after))?.filter((x) => !type || type === x[2]);
    if (matches?.length === 1) matches[0].names.push(row);
  }
  const index = new Map();
  for (const [key, entries] of places) {
    if (entries.length !== 1) {
      for (const entry of entries) entry.namesake = true;
      continue;
    }
    const [x] = entries;
    if (!x.names.length) continue;
    const [first] = x.names;
    index.set(key, {
      city: x[1],
      former: noType(first.before),
      names: x.names,
      search: x.names.flatMap((r) => [r.before, ...(r.aliases || [])]).join(' '),
    });
  }
  return (area, town) => town && index.get(townKey(area, town));
}

export function addressIndex(catalog, renames, city, older) {
  const streets = new Map();
  const oldNames = new Map();
  const regional = new Map();
  const landmarks = new Map();
  const prefixes = new Set([clean(city)]);
  const documented = new Map();
  function indexHouse(names, number, object, index = streets) {
    const key = houseKey(number);
    for (const name of names) {
      if (!index.has(name)) index.set(name, new Map());
      const houses = index.get(name);
      if (!houses.has(key)) houses.set(key, new Set());
      houses.get(key).add(object);
    }
  }
  for (const x of renames) {
    // A village or station may no longer be part of the postal address.
    // Its name belongs to these records only, never to a street + house number.
    if (x.byObject) {
      if (x.scope === 'section' && x.area && x.place) {
        for (const id of x.only || []) {
          if (!landmarks.has(id)) landmarks.set(id, []);
          landmarks.get(id).push(x);
        }
      }
      continue;
    }
    if (x.scope === 'street' || (x.scope === 'section' && x.only?.length)) {
      const prefix = townKey(x.area, x.place) + '/';
      const name = streetKey(clean(x.after))[0];
      const key = prefix + (addressForms.get(prefix + name)?.[0] || name);
      if (!regional.has(key)) regional.set(key, []);
      regional.get(key).push(x);
      prefixes.add(clean(x.place));
    }
    if (x.place !== city || x.date !== '1918' || !x.after) continue;
    const key = streetKey(clean(x.after))[0];
    if (!oldNames.has(key)) oldNames.set(key, []);
    oldNames.get(key).push(x.before);
  }
  for (const o of catalog) {
    const linked = landmarks.get(o.id)?.filter((row) =>
      row.area === (o.area || o.district) && row.place === (o.area === city ? city : o.town)
    );
    if (linked?.length) {
      o.former = [...new Set([...(o.former || []), ...linked])];
      const aliases = linked.flatMap((x) => [x.before, ...(x.aliases || [])]);
      o.streetAliases = [o.streetAliases, ...aliases].filter(Boolean).join(' ');
      // Only a documented full address may supply a historical house number.
      // Never combine it with the modern street or swap in today's number.
      for (const row of linked) {
        const [street, number] = row.before.split(',').map(clean);
        if (street && number && house.test(number)) {
          prefixes.add(clean(row.place));
          indexHouse(streetKey(street), number, o, documented);
        }
      }
    }
    if (!o.address) continue;
    if (o.town) prefixes.add(clean(o.town));
    const urban = o.area === city;
    const prefix = urban || o.town ? townKey(o.area || o.district, o.town || city) + '/' : null;
    let names = [];
    // Keep the main number, never reuse numbers from a note or an uncertain
    // parenthetical variant. A second full address is parsed separately below.
    let address = o.address.replace(
      /([,;]\s*\d{1,3}[а-я]?)\s*\((?:(?:на площади |лит\. )[^()]+|площадь [^(),]+|\d{1,3}[а-я]?)\)\s*$/i,
      '$1'
    );
    // A corner building can have a second complete address in parentheses.
    // Split only typed streets so catalogue notes can't create house numbers.
    address = address.replace(/([,;]\s*\d{1,3}[а-я]?)\s*\(([^()]+),\s*([^(),]+)\)$/i,
      (whole, first, street, second) =>
        types.test(clean(street)) && house.test(clean(second))
          ? first + '; ' + street + ', ' + second : whole
    );
    for (const part of address.split(/[,;]|\s+\/\s+/)) {
      const text = clean(part);
      if (!text) continue;
      if (!house.test(text)) {
        names = streetKey(text);
        if (prefix) {
          const forms = addressForms.get(prefix + names[0]);
          if (forms) {
            o.addressVariants = [o.addressVariants, ...forms].filter(Boolean).join(' ');
            names = [...new Set(forms.flatMap(streetKey))];
          }
          const scoped = regional.get(prefix + names[0])
            ?.filter((row) => !row.only || row.only.includes(o.id));
          const legacy = urban && older?.(forms?.[0] || text, o.lat, o.lon);
          const verified = legacy?.length ? [...legacy, ...(scoped || [])] : scoped;
          const aliases =
            verified?.flatMap((x) => [x.before, ...(x.aliases || [])]) ??
            (urban ? oldNames.get(names[0]) : null);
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
      indexHouse(names, text, o);
    }
  }
  const towns = [...prefixes].sort((a, b) => b.length - a.length);
  return (query) => {
    let value = clean(query);
    if (!withHouse.test(value)) return null;
    const town = towns.find((t) => value.startsWith(t + ' '));
    if (town) value = value.slice(town.length + 1);
    const match = withHouse.exec(value);
    if (!match) return null;
    const key = streetKey(match[1])[0];
    const number = houseKey(match[2]);
    const exact = documented.get(key)?.get(number);
    const houses = streets.get(key);
    // Historical numbers can differ from modern ones. Resolve conflicts within each town.
    if (exact) {
      const location = (o) => townKey(o.area || o.district, o.town || city);
      const covered = new Set([...exact].map(location));
      const results = new Set(exact);
      for (const o of houses?.get(number) || []) {
        if (!covered.has(location(o))) results.add(o);
      }
      return town ? new Set([...results].filter((o) => clean(o.town || city) === town)) : results;
    }
    if (!houses) return null;
    const hits = houses.get(houseKey(match[2])) || new Set();
    return town ? new Set([...hits].filter((o) => clean(o.town || city) === town)) : hits;
  };
}
