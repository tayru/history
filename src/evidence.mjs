import { primaryPeriod } from './period.mjs';
import { archiveCredit } from './photoCredits.mjs';

function frameYear({ date }) {
  // Upper bound for sorting and archive filters only. Show the original date in comparisons.
  if (date === 'вторая половина XIX века') return 1900;
  if (date === 'не позднее 1913') return 1913;
  const approximate = /^ок(?:оло|\.)\s*(\d{4})$/iu.exec(date);
  if (approximate) return Number(approximate[1]);
  if (date === 'Конец XIX — начало XX века') return 1900;
  if (date === 'Начало XX века') return 1900;
  if (date === 'до 7 ноября 1917') return 1917;
  if (date === 'до 1917') return 1916;
  return parseInt(date, 10) || Infinity;
}
export function indexEvidence(
  o,
  places,
  supplement,
  other = [],
  { catalogueImages, catalogueSource, personal, past, photos, credits, dates, additions }
) {
  o.era = primaryPeriod(o);
  o.shot = dates[o.image];
  o.views = [...(additions[o.id] || []), ...other, ...(o.inspection || [])].sort(
    // Show the site before its individual components, chronological within each group.
    (a, b) => Number(!!a.part) - Number(!!b.part) || frameYear(a) - frameYear(b)
  );
  const frames = places[o.photo]?.frames || [];
  const extra = supplement.extra.filter((f) => f[5] === o.id);
  // Compare only files we can actually show. Neighbouring photos and upload dates are excluded.
  const dated = [];
  function add(year, src, date, url, title, credit) {
    if (src && Number.isFinite(year) && year >= 1839)
      dated.push({ year, src, date, url, title, credit });
  }
  if (o.image)
    add(o.shot, catalogueImages[o.image], o.shot, catalogueSource(o), o.title, supplement.meta[o.image]);
  for (const id of o.pastIds) {
    const [title, from, to] = past.frames[id];
    add(
      to || from,
      personal[id],
      to && to !== from ? from + '–' + to : from,
      'https://pastvu.com/p/' + id,
      title
    );
  }
  // A part of an estate is not a comparable view of the entire ensemble.
  for (const v of o.views)
    if (!v.part && !v.interior)
      add(
        frameYear(v),
        v.src,
        v.date,
        v.url,
        v.title,
        v.author && !v.regional ? [v.author, v.license, v.terms] : null
      );
  for (const f of [...frames, ...extra]) {
    const { url, source } = photos[f[0]];
    // Period 2 includes undated early 20th-century views.
    const year = Number(f[2].match(/\d{4}/)?.[0]) || (f[1] === 2 ? 1900 : NaN);
    add(year, url, f[2], source, f[3], archiveCredit(f, credits));
  }
  dated.sort((a, b) => a.year - b.year);
  const oldest = dated[0],
    newest = dated.at(-1);
  // The list and the gallery must link to the source of the actual preview.
  // Some records have a picture only in a story or the supplementary archive.
  const image = catalogueImages[o.image];
  const pastId = o.pastIds.find((id) => personal[id]);
  // Keep the gallery chronological. A regional copy must not replace a
  // credited cover when the optional inspection album is enabled.
  const view = o.views.find((v) => v.src && !v.regional && v.author && v.license && v.url)
    || o.views.find((v) => v.src);
  const frame = [...frames, ...extra].find((f) => photos[f[0]]?.url);
  if (image) {
    o.preview = { src: image, url: catalogueSource(o), date: o.shot, credit: supplement.meta[o.image] };
  } else if (pastId) {
    o.preview = { src: personal[pastId], url: 'https://pastvu.com/p/' + pastId };
  } else if (view) {
    o.preview = {
      src: view.thumb || view.src,
      url: view.url,
      date: view.date,
      credit: view.author && !view.regional ? [view.author, view.license, view.terms] : null,
    };
  } else if (frame) {
    const photo = photos[frame[0]];
    o.preview = { src: photo.url, url: photo.source, date: frame[2], credit: archiveCredit(frame, credits) };
  }
  o.hasPicture = !!o.preview;
  o.archive = oldest?.year < 1990;
  o.recent = newest?.year >= 2020;
  o.pair = o.archive && newest.year >= 2000;
  if (o.pair) {
    // When several photographs share a year, prefer the matching exterior view.
    const preferred = o.views.find((v) => v.pairView)?.src;
    o.comparison = [oldest, dated.find((v) => v.src === preferred && v.year === newest.year) || newest];
  }
  o.pictureCount =
    Number(!!image) +
    o.views.filter((v) => v.src).length +
    [...frames, ...extra].filter((f) => photos[f[0]]?.url).length +
    o.pastIds.filter((id) => personal[id]).length;
}
