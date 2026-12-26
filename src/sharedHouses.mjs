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

// Keep context images and photos already supplied by the national catalogue out of the bridge.
export function bridgePhotos(place, collection, images) {
  const views = (place.licensedViews || []).filter(
    (v) => v.catalogueReg && v.catalogueReg === place.reg
  );
  const items = (collection[place.id] || []).filter((v) => !v.context);
  for (const v of views) items.push({ ...v, src: images[v.image] });
  return items.length ? items : undefined;
}

// A photo reviewed for a second card is tied to one file, never to the full gallery.
const relatedViews = {
  3600334000: ['3600334002', '43771674', 'Ворота усадьбы архитектора Афанасьева на улице Освобождения Труда'],
  3630327000: ['3600038000', '43772418', 'Один из корпусов Синицынских казарм. Улица Цюрупы, 5, литера А'],
  3640016001: ['3640016000', '63808872', 'Железнодорожные мастерские Воронежско-Козловской дороги. Общий вид, около 1868 года.'],
  3640132000: ['3600076000', '36523926', 'Правый корпус дома Самофалова. В нём сохранились стены дома семьи Кольцовых.'],
  3630238004: ['3630238006', '43871428', 'Парк Ольгино. Фонтан. За ним виден предположительно дом управляющего', true],
  3640018001: ['3610028000', '21703260', 'Ильинский храм со стороны входа. Справа видна двухэтажная пристройка бывшей церковно-приходской школы'],
  3640054000: ['3640054001', '99800339', 'Здание уездного съезда в составе комплекса. Улица Фридриха Энгельса, 29'],
  3640008003: ['3630018000', '43818336', 'Справа видны ограда с калиткой и ворота завода. Свечной переулок, 1'],
};

export function recordPhotos(collection, id) {
  const own = collection[id] || [];
  if (Object.hasOwn(relatedViews, id)) {
    const [part, file, title, context] = relatedViews[id];
    const photo = collection[part]?.find((v) => v.file === file && !v.context);
    return photo && !own.some((v) => v.file === file)
      ? [...own, { ...photo, title, part, ...(context && { context }) }]
      : own;
  }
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
