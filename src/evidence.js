import dates from './dates.json';
import additions from './additions.json';
import { period } from './period.mjs';

export function indexEvidence(o, places, supplement) {
  o.era = period(o.year);
  o.shot = dates[o.image];
  o.views = additions[o.id] || [];
  const frames = places[o.photo]?.frames || [];
  const extra = supplement.extra.filter((f) => f[5] === o.id);
  const years = [
    o.shot,
    ...o.views.map((x) => (x.date === 'до 1917' ? 1916 : parseInt(x.date, 10))),
    ...[...frames, ...extra].map((f) => (f[1] < 10 ? 1900 : Number(f[2].match(/\d{4}/)?.[0]))),
  ].filter(Boolean);
  o.hasPicture = !!(o.image || o.views.length || frames.length || extra.length);
  o.archive = years.some((y) => y >= 1839 && y < 1990);
  o.recent = years.some((y) => y >= 2020);
  o.pair = o.archive && years.some((y) => y >= 2000);
}
