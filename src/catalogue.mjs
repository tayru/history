import { recordDates } from './period.mjs';
import { catalogDescription } from './dateMeaning.mjs';
import { recordPhotos } from './sharedHouses.mjs';
import { indexEvidence } from './evidence.mjs';

import { publicationGaps } from './catalogVisibility.mjs';

// Resolve register corrections, multiple dates and publishable media before deciding visibility.
// Records and descriptions are enriched in place. Build-time callers pass working copies.
export function prepareCatalogue(input, catalogueImages) {
  const {
    history: archiveData, region: regionData, descriptions, supplement, collection, heritage,
    nearby: past, 'past-matches': matched, 'past-extra': extraPast, personal, pictures: photos,
    photos: { places, credits },
  } = input;
  const {
    'multi-dates': multiDates,
    'temple-links': templeLinks,
    stories,
    registry,
    galleries,
    research,
    'imperial-photos': imperialPhotos,
    dates,
    additions,
  } = input.research;
  const fullCatalog = archiveData.catalog.concat(regionData.catalog);
  function catalogueSource(o) {
    const site = supplement.localFiles.includes(o.image)
      ? 'https://ru.wikivoyage.org/wiki/Файл:'
      : 'https://commons.wikimedia.org/wiki/File:';
    return site + encodeURIComponent(o.image.replaceAll(' ', '_'));
  }
  const heritageLink = (id) =>
    'https://vrn-heritage.ru/wp-content/themes/heritage/places_page/mainTemplate.php?q=' + id;
  // Additional dating only when the original register has no date.
  const dating = {
    3600024000: [
      '1780 г.',
      'https://museum-vrn.ru/muzej/dom-gubernatora/istoriya-dom-gubernatora/',
      'Первоначальная постройка',
    ],
    3600532000: [
      '1909–1913 гг.',
      'https://cchgeu.ru/science/nauchnye-izdaniya/arkhitekturnye-issledovaniya/%D0%90%D0%98%202-38-2024%20%D0%BD%D0%B0%20%D1%81%D0%B0%D0%B9%D1%82.pdf#page=57',
      'Архитектурные исследования, 2024',
    ],
    3600022002: ['1820-е гг.', heritageLink(2599), 'Начало строительства комплекса'],
  };
  const sourceById = new Map(fullCatalog.map((o) => [o.id, o]));
  for (const o of fullCatalog) {
    const listed = research.governmentAddresses?.[o.id];
    if (!o.address && listed && listed.reg === o.reg && !research.addresses[o.reg]) {
      o.address = listed.address;
      o.governmentAddress = { ...listed, url: research.governmentSource + '#page=' + listed.page };
    }
    o.story = stories[o.id];
    o.registry = registry[o.reg];
    if (o.registry) {
      if (!o.address && research.addresses[o.reg]) {
        o.address = research.addresses[o.reg];
        o.registryAddress = true;
      }
      o.registryHistory = research.historyNotes[o.reg];
    }
    o.gallery = galleries[o.id];
    o.domophotoBuilding = research.domophotoBuildings?.[o.id];
    o.templeLinks = templeLinks[o.id];
    o.imperialPhotos = imperialPhotos[o.id];
    o.catalogYear = o.year;
    const images = [
      ...recordPhotos(collection, o.id),
      ...(o.licensedViews || []).map((v) => ({ ...v, src: catalogueImages[v.image] })),
    ];
    o.contextPhotos = images.filter((v) => v.context);
    if (o.id === '3640092000') {
      const station = collection['3630012000']?.find((v) => v.file === '63808876');
      if (station) o.contextPhotos.push({
        ...station, context: true,
        title: 'Станция Графская. За платформой видна башня. Снимок старше каталожной датировки, поэтому тождество башен не подтверждено.',
      });
    }
    if (o.id === '3630029000') {
      const church = sourceById.get('3630029002')?.licensedViews?.find((v) => v.image === 'domophoto/208648.jpg');
      if (church) o.contextPhotos.push({
        ...church, src: catalogueImages[church.image], context: true,
        title: 'Домовая церковь Алексия в усадьбе Сталь-фон-Гольдштейна. Вид со стороны алтаря.',
      });
    }
    const source = heritage[o.id];
    const date = o.year ? research.reviewedYears?.[o.id] : research.years[o.id];
    if (date && (!o.year || date.catalogYear === o.year)) {
      [o.year, o.yearUrl, o.yearNote] = [date.year, date.url, date.note];
    }
    // Keep the original catalogue period and apply the narrower date only to the reviewed record.
    const construction = o.story?.construction;
    if (construction && construction.catalogYear === o.catalogYear) {
      o.year = construction.year;
      o.yearUrl = o.story.url;
      o.yearNote = construction.note;
    }
    const point = research.coordinates[o.id];
    if (point && !Number.isFinite(o.lat)) {
      o.lat = point.lat;
      o.lon = point.lon;
      o.precise = point.precise;
      o.locationSource = point;
    }
    o.landmark = research.landmarks[o.id];
    if (source) {
      o.regionUrl = heritageLink(source.id);
      o.regionArchive = !!source.archivePhoto;
      if (source.permissions?.length)
        o.article = { id: source.id, url: o.regionUrl, title: o.title, permissions: source.permissions };
      o.inspection =
        source.copies?.map(([src, date]) => ({
          src,
          date,
          url: o.regionUrl,
          title: o.title,
          author: 'Воронежская область',
          regional: true,
        })) || [];
    }
    if (!o.year) {
      const info = dating[o.id] || (source?.date && [source.date, o.regionUrl, 'Региональный каталог']);
      if (info) [o.year, o.yearUrl, o.yearNote] = info;
    }
    if (o.id === '3600047000') {
      o.year = '1826 г.';
      o.yearNote = 'Центр охраны наследия';
      o.yearUrl = 'https://vrn-heritage.ru/wp-content/themes/heritage/virtual_exc/karl/';
      o.note = 'В Викигиде приведена другая датировка — первая четверть XIX века.';
    }
    o.dating = multiDates[o.id];
    o.dates = recordDates(o.year, o.dating);
    if (o.dating) o.year = o.dating.dates.join(', ');
    descriptions[o.id] = catalogDescription(descriptions[o.id], o);
    o.epochs = [...new Set(o.dates.map((item) => item.era).filter(Boolean))];
    o.pastId = matched[o.id];
    o.pastIds = o.pastId ? [o.pastId, ...(extraPast[o.id] || [])] : [];
    o.neighbours = (past.nearby[o.id] || []).filter(
      ([cid]) =>
        !o.pastIds.includes(cid) &&
        o.story?.photoReport?.url !== 'https://pastvu.com/p/' + cid &&
        !o.imperialPhotos?.some(({ url }) => url === 'https://pastvu.com/p/' + cid)
    );
    // A verified shot still counts within the radius when shown in the main archive.
    o.hasNearby = past.nearby[o.id]?.some(([, metres]) => metres <= 100) ?? false;
    o.personal = personal[o.pastId];
    const parts = (research.ensembles[o.id] || []).map(({ id, title }) => {
      const child = sourceById.get(id);
      const [author, license, terms] = supplement.meta[child.image];
      return {
        title,
        author,
        license,
        terms,
        date: dates[child.image],
        src: catalogueImages[child.image],
        url: catalogueSource(child),
        part: id,
      };
    });
    indexEvidence(o, places, supplement, [...images.filter((v) => !v.context), ...parts], {
      catalogueImages,
      catalogueSource,
      personal,
      past,
      photos,
      credits,
      dates,
      additions,
    });
  }
  const cat = fullCatalog.filter((o) => !publicationGaps(o).length);
  return { fullCatalog, cat, catalogueSource, heritageLink };
}

// Static pages and audits need the same records, but must not mutate the source archive.
export function publishedCatalogue(input) {
  return prepareCatalogue({
    ...input,
    history: { catalog: input.history.catalog.map((o) => ({ ...o })) },
    region: { catalog: input.region.catalog.map((o) => ({ ...o })) },
    descriptions: { ...input.descriptions },
  }, input.images).cat;
}
