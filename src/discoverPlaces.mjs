import { verifiedStreets, verifiedTowns } from './verifiedNames.mjs';
import { routes, pairs } from './journeys.mjs';

const stops = new Set(routes.flatMap((w) => w.stops.map((s) => s.reg)));
const views = new Set(pairs.map((p) => p.reg));

export function earlyNames(o) {
  const historicalCity =
    o.historicalCity && verifiedTowns.has(o.code + '/' + o.historicalCity.former)
      ? o.historicalCity
      : undefined;
  const former = o.former.filter((m) => {
    const city =
      o.code === '36' && !m.note?.includes(' · современное название')
        ? 'Воронеж'
        : m.note?.split(' · ')[0];
    return verifiedStreets.has(city + '/' + m.before);
  });
  return historicalCity || former.length ? { ...o, former, historicalCity } : null;
}

// Give preference to places with editorial material. Avoid showing a whole
// ensemble at the same address when introducing a region.
export function firstPlaces(rows, pilotPairs) {
  const best = [];
  const score = (o) =>
    (views.has(o.reg) || pilotPairs.has(o.reg) ? 8 : 0) +
    (stops.has(o.reg) ? 6 : 0) +
    (o.hasPhoto ? 4 : 0) +
    (o.facts.note ? 3 : 0) +
    (o.facts.article ? 2 : 0) +
    (o.former.length ? 1 : 0);
  const used = new Set();
  const candidates = rows
    .filter((o) => o.pos && !o.facts.approx && !o.facts.lostYear && !o.facts.locality)
    .map((o) => ({ o, score: score(o) }))
    .sort((a, b) => b.score - a.score);
  for (const { o } of candidates) {
    const key = o.address || o.pt.join(',');
    if (used.has(key) || used.has(o.title) || used.has(o.pt.join(','))) continue;
    used.add(key);
    used.add(o.title);
    used.add(o.pt.join(','));
    best.push(o);
    if (best.length === 6) break;
  }
  return best;
}
