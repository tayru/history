import groups from './placeGroups.json' with { type: 'json' };

const jointId = '3630120000';
const houses = groups[jointId];
export const isOverview = (id) => Object.hasOwn(groups, id);

// Only fold joint records when at least two of their own parts are in this result.
export function splitPlaces(items) {
  const overview = [];
  if (items.length < 3 || !items.some((o) => isOverview(o.id))) return { places: items, overview };
  const ids = new Set(items.map((o) => o.id));
  const places = items.filter((o) => {
    if (!isOverview(o.id) || groups[o.id].filter((id) => ids.has(id)).length < 2) return true;
    overview.push(o);
    return false;
  });
  return { places, overview };
}
export function individualPlaces(items) {
  return splitPlaces(items).places;
}

export function recordPhotos(collection, id) {
  const own = collection[id] || [];
  const side = houses.indexOf(id);
  if (side < 0) return own;
  const shared = (collection[jointId] || []).filter(
    (v) => ['43774591', '51960395'].includes(v.file) && !own.some((p) => p.file === v.file)
  );
  return [
    ...own,
    ...shared.map((v) => ({
      ...v,
      title: 'Студенческая, 35. ' + (side === 0 ? 'Дом Стародубовой слева' : 'Дом Клюева справа'),
    })),
  ];
}
