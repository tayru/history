import groups from './placeGroups.json' with { type: 'json' };

const jointId = '3630120000';
const houses = groups[jointId];
export const isOverview = (id) => Object.hasOwn(groups, id);

// Inspection albums 4322, 3508 and 3510: the two attic niches and double
// stairs identify No. 18 in Buturlinovka, despite the Commons filename.
// Both the rights inventory and the UI must use the same building.
export function correctShopPhoto(records) {
  const shop = records.get('3630803000');
  const neighbour = records.get('3630804000');
  if (shop?.reg !== '361410164660005' || shop.image !== 'Лавка_16 (14).jpg') return;
  if (neighbour?.reg === '361410159810005' && !neighbour.image)
    neighbour.image = shop.image;
  delete shop.image;
}

// A reviewed overview can share its point with the main building. Keep the
// overview link, including when a filter leaves just that building in view.
export function splitPlaces(items) {
  const overview = [];
  if (items.length < 2 || !items.some((o) => isOverview(o.id))) return { places: items, overview };
  const byId = new Map(items.map((o) => [o.id, o]));
  const places = items.filter((o) => {
    if (!isOverview(o.id)) return true;
    const parts = groups[o.id].map((id) => byId.get(id)).filter(Boolean);
    const anchor = parts[0];
    const sharedPoint = anchor && (o.locationSource || anchor.locationSource) &&
      o.precise === 'yes' && anchor.precise === 'yes' && Number.isFinite(o.lat) &&
      Number.isFinite(o.lon) && anchor.lat === o.lat && anchor.lon === o.lon;
    if (parts.length < 2 && !sharedPoint) return true;
    overview.push(o);
    return false;
  });
  return { places, overview };
}
export function individualPlaces(items) {
  return splitPlaces(items).places;
}

// Keep context images and photos already supplied by the national catalogue out of the bridge.
export function bridgePhotos(place, collection, images, rejected) {
  const views = (place.licensedViews || []).filter(
    (v) => v.catalogueReg && v.catalogueReg === place.reg
  );
  const items = (collection[place.id] || []).filter((v) => !v.context && !rejected?.files.includes(v.file));
  for (const v of views) items.push({ ...v, src: images[v.image] });
  return items.length ? items : undefined;
}

// A photo reviewed for a second card is tied to one file, never to the full gallery.
const relatedViews = {
  3600524000: ['3600524004', '25078464', 'Парк усадьбы Барятинских в Анне, январь 2011 года', true],
  3630797000: ['3600160000', '138220912', 'Торговые лавки по обе стороны арочных ворот Преображенского собора. Вид с площади Воли.'],
  3610053002: ['3610052000', '28631097', 'Балкон главного дома усадьбы Веневитиновых со стороны сада.'],
  3610053003: ['3610052000', '28631107', 'Лестница и каменная подпорная стенка в парке усадьбы Веневитиновых'],
  3630269002: ['3600307000', '73073935', 'Справа видны окно и карниз одноэтажного дома Снопова. Вход слева относится к соседнему дому.'],
  3630106003: ['3630106000', '43778419', 'Ограда усадьбы Глущенко справа от дома. На решётке виден ряд металлических колец.'],
  3600334000: ['3600334002', '43771674', 'Ворота усадьбы архитектора Афанасьева на улице Освобождения Труда'],
  3630327000: ['3600038000', '43772418', 'Один из корпусов Синицынских казарм. Улица Цюрупы, 5, литера А'],
  3640016001: ['3640016000', '63808872', 'Железнодорожные мастерские Воронежско-Козловской дороги. Общий вид, около 1868 года.'],
  3640132000: ['3600076000', '36523926', 'Правый корпус дома Самофалова. В нём сохранились стены дома семьи Кольцовых.'],
  3630238004: ['3630238006', '43871428', 'Фонтан в парке усадьбы Ольгино', true],
  3640018001: ['3610028000', '21703260', 'Ильинский храм со стороны входа. Справа видна двухэтажная пристройка бывшей церковно-приходской школы'],
  3640054000: ['3640054001', '99800339', 'Здание уездного съезда в составе комплекса. Улица Фридриха Энгельса, 29'],
  3640008003: ['3630018000', '43818336', 'Справа видны ограда с калиткой и ворота завода. Свечной переулок, 1'],
};

// Only reviewed overview files, never the entire gallery. They do not qualify a
// component for publication, replace its cover, or enter photo comparisons.
const ensembleViews = {
  3630169000: { 21739980: 'Конный завод в Хлебном' },
  3630270000: { 116148648: 'Дом священнослужителя и флигель на Въезжей улице, 6–8' },
  3600210000: { 95229233: 'Ансамбль Воскресенского собора в Новохопёрске' },
  3630271000: {
    59066692: 'Торговые ряды со стороны тротуара на улице 25 Октября',
    116472082: 'Фасады торговых рядов на улице 25 Октября',
  },
  3630107000: { 43768907: 'Покровский девичий монастырь на улице Рабочий Городок' },
};
// Museum displays illustrate the estate. They do not establish ownership of the furniture.
const estateInteriors = {
  28631105: 'Усадьба Веневитиновых. Диван и овальный стол в экспозиции музея',
  28631106: 'Усадьба Веневитиновых. Пианино с раскрытыми нотами',
  28631196: 'Усадьба Веневитиновых. Два кресла у столика с подсвечником',
  95080574: 'Усадьба Веневитиновых. Стол с чайной посудой в экспозиции музея',
};
const parentByPart = new Map(Object.keys(ensembleViews).flatMap(parent =>
  groups[parent].map(id => [id, parent])
));

export function recordPhotos(collection, id) {
  const own = [...(collection[id] || [])];
  if (id === '3610053002') {
    for (const photo of collection['3610052000'] || []) {
      if (!Object.hasOwn(estateInteriors, photo.file) || photo.context || own.some(v => v.file === photo.file)) continue;
      own.push({ ...photo, title: estateInteriors[photo.file], context: true, part: '3610052000' });
    }
  }
  const parent = parentByPart.get(id);
  if (parent) {
    for (const photo of collection[parent] || []) {
      const title = ensembleViews[parent][photo.file];
      if (title && !photo.context && !own.some(v => v.file === photo.file)) {
        own.push({ ...photo, title, context: true, ensemble: parent });
      }
    }
  }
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
