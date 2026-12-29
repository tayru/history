import nationalRoutes from '../data/city-walks.json' with { type: 'json' };
import nationalPairs from '../data/city-pairs.json' with { type: 'json' };

// Keep walkMarkers available to the regional map without shipping the country catalogue.
export const routes = typeof __VORONEZH_ONLY__ !== 'undefined' && __VORONEZH_ONLY__ ? [] : nationalRoutes;
export const pairs = typeof __VORONEZH_ONLY__ !== 'undefined' && __VORONEZH_ONLY__ ? [] : nationalPairs;
export const forRegion = (list, id) => list.filter((item) => id === 'all' || item.region === id);
export function distance(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export function lengths(items) {
  return items.map((o, i) => (i ? Math.round(distance(items[i - 1].pt, o.pt)) : 0));
}
const eligible = (item) =>
  item?.pos && !item.facts.approx && !item.facts.locality && !item.facts.lostYear;
const titleKey = (item) =>
  item.title
    .toLowerCase()
    .replace(/["«»„“”]/g, '')
    .trim()
    .replace(/\.$/, '');

// Keep the first stop. The other four stops have at most 24 possible orders.
function shortestOrder(points) {
  const metres = points.map((a) => points.map((b) => distance(a.pt, b.pt)));
  let best = Infinity,
    order;
  function visit(path, total) {
    // On a straight street, keep the nearer stop first when paths tie up to floating-point noise.
    if (total >= best - 1e-6) return;
    if (path.length === points.length) {
      order = path;
      best = total;
      return;
    }
    for (let i = 1; i < points.length; i++) {
      if (!path.includes(i)) visit([...path, i], total + metres[path.at(-1)][i]);
    }
  }
  visit([0], 0);
  return order.map((i) => points[i]);
}
// Straight-line proximity only. A missing street address is labelled in the card.
export function nearby(items, anchor) {
  if (!eligible(anchor)) return [];
  const candidates = [];
  for (const item of items) {
    if (item.reg === anchor.reg || item.code !== anchor.code || !eligible(item)) continue;
    if (Math.abs(item.pt[1] - anchor.pt[1]) > 0.009) continue;
    const metres = distance(anchor.pt, item.pt);
    if (metres >= 30 && metres <= 850) candidates.push({ item, metres });
  }
  candidates.sort((a, b) => a.metres - b.metres || a.item.reg.localeCompare(b.item.reg));
  const out = [anchor];
  const titles = new Set([titleKey(anchor)]);
  for (const { item } of candidates) {
    const key = titleKey(item);
    if (titles.has(key) || out.some((prev) => distance(prev.pt, item.pt) < 30)) continue;
    titles.add(key);
    out.push(item);
    if (out.length === 5) break;
  }
  return out.length >= 3 ? shortestOrder(out) : [];
}
export function makeWalk(data, lookup, route) {
  if (!data || !lookup || route.view !== 'walks') return null;
  const available = forRegion(routes, route.id);
  const authored = route.tour ? available.find((item) => item.id === route.tour) : available[0];
  if (authored) {
    const points = authored.stops.map((stop) => lookup.get(stop.reg));
    if (points.every((item) => item?.pos)) return { ...authored, points };
    return null;
  }
  if (route.tour && !route.tour.startsWith('near-')) return null;
  const candidates = route.tour ? [lookup.get(route.tour.slice(5))] : data;
  for (const anchor of candidates) {
    const points = nearby(data, anchor);
    if (!points.length) continue;
    return {
      id: 'near-' + anchor.reg,
      region: anchor.code,
      city: anchor.area,
      title: 'Места поблизости',
      intro: 'До 850 м от первой точки по прямой.',
      points,
      local: true,
      stops: points.map((o) => ({
        title: o.title,
        reg: o.reg,
        story: [o.address?.trim() || 'Адрес не указан', o.year].filter(Boolean).join(' · '),
        source: o.facts.qid ? 'Викиданные' : 'Копия реестра',
        url: o.facts.qid
          ? 'https://www.wikidata.org/wiki/' + o.facts.qid
          : 'https://ru-monuments.toolforge.org/get_info.php?id=' + o.reg,
      })),
    };
  }
  return null;
}

// Leave the path on real coordinates. Only move a number when it would
// overlap a previous stop, independently of which stop is selected.
export function walkMarkers(stops, width, height) {
  const placed = [];
  for (const stop of stops) {
    const { x, y } = stop;
    const free = (a, b) => placed.every((p) => (p.x - a) ** 2 + (p.y - b) ** 2 >= 42 ** 2);
    let marker = stop;
    if (x >= 0 && y >= 0 && x <= width && y <= height && !free(x, y)) {
      outer: for (const radius of [25, 43, 62, 82]) {
        for (let i = 0; i < 16; i++) {
          const angle = (i * Math.PI) / 8;
          const a = x + radius * Math.cos(angle),
            b = y + radius * Math.sin(angle);
          if (a >= 24 && b >= 63 && a <= width - 55 && b <= height - 62 && free(a, b)) {
            marker = { ...stop, x: a, y: b, anchor: [x, y] };
            break outer;
          }
        }
      }
    }
    placed.push(marker);
  }
  return placed;
}
