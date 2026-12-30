import { placeType } from './placeType.mjs';
import { atlasDates, recordDates } from './period.mjs';
import { catalogDescription } from './dateMeaning.mjs';
import { correctShopPhoto, recordPhotos } from './sharedHouses.mjs';
import { indexEvidence } from './evidence.mjs';

import { publicationGaps } from './catalogVisibility.mjs';

// Resolve register corrections, multiple dates and publishable media before deciding visibility.
// Records and descriptions are enriched in place. Build-time callers pass working copies.
export function prepareCatalogue(input, catalogueImages, regionalReview = false) {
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
    3600334002: [
      '1998 г. (замена ворот копией)',
      'https://vrn-heritage.ru/wp-content/themes/heritage/places_page/mainTemplate.php?q=3679',
      'Дата относится к существующим воротам',
    ],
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
  correctShopPhoto(sourceById);
  const repeated = new Set();
  const seen = new Set();
  for (const { reg } of fullCatalog) {
    if (!reg) continue;
    if (seen.has(reg)) repeated.add(reg);
    seen.add(reg);
  }
  for (const o of fullCatalog) {
    // The regional list indexes the register number, including parts of ensembles.
    // A reference alone must never supply a date, coordinates or publication evidence.
    const ref = !repeated.has(o.reg) && research.registerPages?.[o.reg];
    if (ref && research.governmentSource) {
      const [page, position] = ref;
      o.registerEntry = { page, position, url: research.governmentSource + '#page=' + page };
    } else delete o.registerEntry;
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
    const streetFix = research.reviewedAddresses?.[o.id];
    if (streetFix && streetFix.reg === (o.reg || '') && streetFix.catalogTitle === o.title &&
        (streetFix.town ? streetFix.town === (o.town || 'Воронеж') : !!o.reg) &&
        streetFix.previousAddress === o.address && streetFix.address?.trim() &&
        streetFix.url?.startsWith('https://') && streetFix.note?.trim()) {
      if (descriptions[o.id]) descriptions[o.id] = descriptions[o.id].replace(
        ', ' + o.address + '.', ', ' + streetFix.address + '.');
      o.address = streetFix.address;
      o.addressSource = streetFix;
      delete o.governmentAddress;
      delete o.registryAddress;
    }
    o.gallery = galleries[o.id];
    o.domophotoBuilding = research.domophotoBuildings?.[o.id];
    o.templeLinks = templeLinks[o.id];
    o.imperialPhotos = imperialPhotos[o.id];
    o.catalogYear = o.year;
    // A Commons caption can refer to another building. Reject only the checked
    // file identities so a replacement can qualify normally in either edition.
    const rejected = research.rejectedPhotoMatches?.[o.id];
    if (rejected && rejected.image === o.image) delete o.image;
    const images = [
      ...recordPhotos(collection, o.id).filter(v => !rejected?.files.includes(v.file)),
      ...(o.licensedViews || []).map((v) => ({ ...v, src: catalogueImages[v.image] })),
    ];
    o.contextPhotos = images.filter((v) => v.context);
    // A neighbouring or previous building can illustrate the location but cannot
    // serve as the cover, qualify a place for publication or enter a comparison.
    const context = research.contextImages?.[o.id];
    if (context && context.image === o.image && catalogueImages[o.image]) {
      const [author, license, terms] = supplement.meta[o.image];
      o.contextPhotos.push({
        context: true, title: context.title, src: catalogueImages[o.image],
        date: dates[o.image], url: catalogueSource(o), author, license, terms,
      });
      delete o.image;
    }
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
    // Some official pages mix an accurate registration table with a different
    // building or burial in the body. Keep the raw match for rechecking only.
    const article = heritage[o.id];
    const source = article && research.disputedArticles?.[o.id]?.id !== article.id
      ? article : undefined;
    const date = o.year ? research.reviewedYears?.[o.id] : research.years[o.id];
    if (date && (!date.reg || date.reg === o.reg) && (!o.year || date.catalogYear === o.year)) {
      [o.year, o.yearUrl, o.yearNote] = [date.year, date.url, date.note];
      if (date.title && date.catalogTitle === o.title && o.reg && date.reg === o.reg) {
        o.catalogTitle = o.title;
        o.title = date.title;
        const intro = descriptions[o.id];
        if (intro?.startsWith(o.catalogTitle + ' — '))
          descriptions[o.id] = o.title + intro.slice(o.catalogTitle.length);
      }
    }
    // Keep the original catalogue period and apply the narrower date only to the reviewed record.
    const construction = o.story?.construction;
    if (construction && construction.catalogYear === o.catalogYear) {
      o.year = construction.year;
      o.yearUrl = o.story.url;
      o.yearNote = construction.note;
    }
    const point = research.coordinates[o.id];
    // Some orders precede assignment of the register number. Require the exact
    // settlement, district and title (including the burial number) in that case.
    const namedSite = point?.town && !point.reg && point.town === o.town &&
      point.district === o.district && point.catalogTitle === o.title;
    if (point && !Number.isFinite(o.lat) && (!point.town || namedSite) && (!point.reg || point.reg === o.reg)) {
      o.lat = point.lat;
      o.lon = point.lon;
      o.precise = point.precise;
      o.locationSource = point;
      if (point.address && (namedSite || (point.reg && point.reg === o.reg)) && point.previousAddress === o.address) {
        const intro = descriptions[o.id];
        const old = ', ' + o.address + '.';
        if (intro?.includes(old)) descriptions[o.id] = intro.replace(old, ', ' + point.address + '.');
        o.address = point.address;
      }
    }
    const fix = research.reviewedCoordinates?.[o.id];
    // Correcting a point previously marked exact requires a match on the original building.
    // The park at Dacha Bashkirtseva has no separate registry number.
    const matchesExact = o.precise === 'yes' && fix?.correctsPoint === true &&
      fix.catalogTitle === o.title && fix.address && fix.address === o.address;
    const matchesEstimate = o.reg && (o.precise === 'no' || o.precise === '');
    if (fix && fix.reg === o.reg && (matchesEstimate || matchesExact) &&
        fix.previous?.precise === o.precise && fix.previous.lat === o.lat && fix.previous.lon === o.lon &&
        Number.isFinite(fix.lat) && fix.lat > 48 && fix.lat < 53 &&
        Number.isFinite(fix.lon) && fix.lon > 37 && fix.lon < 44 &&
        fix.note?.trim() && fix.url?.startsWith('https://')) {
      o.lat = fix.lat;
      o.lon = fix.lon;
      o.precise = 'yes';
      o.locationSource = fix;
      // Preserve the address from the old list in the source note. A changed
      // address or title in the upstream register invalidates this substitution.
      if (fix.updatedAddress && o.reg && o.title === fix.catalogTitle && o.address === fix.previousAddress) {
        const intro = descriptions[o.id];
        if (intro) descriptions[o.id] = intro.replace(', ' + o.address + '.', ', ' + fix.updatedAddress + '.');
        o.address = fix.updatedAddress;
        delete o.governmentAddress;
        delete o.registryAddress;
      }
    }
    o.landmark = research.landmarks[o.id];
    if (source) {
      o.regionUrl = heritageLink(source.id);
      o.regionArchive = !!source.archivePhoto;
      if (source.permissions?.length)
        o.article = { id: source.id, url: o.regionUrl, title: o.title, permissions: source.permissions };
      o.inspection =
        source.copies?.map(([src, date, title, interior]) => ({
          src,
          date,
          url: o.regionUrl,
          title: title || o.title,
          interior: !!interior,
          author: '',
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
    if (o.dates.some((item) => item.era === 'Революция'))
      o.transition = research.transitionPeriods?.[o.id];
    const later = research.laterDates?.[o.id];
    if (later && o.dates.length > 1 && o.dates.some((item) => item.date === later.date))
      o.laterDate = later;
    o.epochs = [...new Set(atlasDates(o).map((item) => item.era).filter(Boolean))];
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
  // A museum address locates the collection, not the original site of an artefact.
  // Never let an exhibit supply the building's era, cover, dating or publication evidence.
  for (const [id, entry] of Object.entries(research.museumExhibits || {})) {
    const exhibit = sourceById.get(id);
    const host = sourceById.get(entry.host);
    if (!exhibit || !host || host === exhibit || research.museumExhibits[host.id])
      throw Error('Проверьте привязку экспоната ' + id);
    exhibit.exhibitAt = host.id;
    if (publicationGaps(exhibit).length || publicationGaps(host).length) continue;
    const { src, url, date, credit: [author, license, terms] } = exhibit.preview;
    (host.exhibits ??= []).push({
      id, title: exhibit.title, year: exhibit.year, era: exhibit.era, story: exhibit.story, museum: entry.museum,
      museumUrl: entry.url,
      image: { src, url, date, author, license, terms, title: exhibit.title, context: true },
    });
    host.exhibitLabel = [entry.shortName || entry.museum, ...host.exhibits.map((e) => e.title)].join(' · ');
  }
  // Only reviewed cemetery associations. A shared location by itself proves
  // nothing. Retain the imprecise record in the audit, with no separate pin.
  for (const [site, entries] of Object.entries(research.burials || {})) {
    const host = sourceById.get(site);
    if (!host || publicationGaps(host).length) continue;
    for (const [id, name] of entries) {
      const grave = sourceById.get(id);
      if (!grave || grave.burialAt || grave.exhibitAt) throw Error('Проверьте запись о захоронении ' + id);
      if (publicationGaps(grave).join() !== 'approximate' || grave.address !== host.title ||
          grave.lat !== host.lat || grave.lon !== host.lon || grave.locationSource?.url !== host.story.url) continue;
      const { src, url, date, credit: [author, license, terms] } = grave.preview;
      grave.burialAt = site;
      (host.burials ??= []).push({
        id, name, title: grave.title, year: grave.year, dating: grave.dating, story: grave.story,
        image: { src, url, date, author, license, terms, title: grave.title, context: true },
      });
    }
  }
  const cat = fullCatalog.filter((o) => {
    if (o.exhibitAt) return false;
    const gaps = publicationGaps(o);
    if (!gaps.length) return true;
    // Keep the credit gap in audits. Only the explicit regional editions include these copies.
    const prefix = regionalReview ? 'regional-review/' :
      input.regionalPhotos === true ? 'heritage-photos/' : null;
    return prefix && gaps.length === 1 && gaps[0] === 'credit' &&
      o.inspection?.some(v => v.src === o.preview?.src && v.src.startsWith(prefix));
  });
  for (const o of cat) o.placeType = placeType(o);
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
