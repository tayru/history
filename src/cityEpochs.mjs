import { in1913 } from './year1913.mjs';

export const cityNames = Object.freeze({
  76: 'Ярославль',
  63: 'Самара',
  64: 'Саратов',
  71: 'Тула',
  62: 'Рязань',
  66: 'Екатеринбург',
  16: 'Казань',
  36: 'Воронеж',
  52: 'Нижний Новгород',
  77: 'Москва',
  78: 'Санкт-Петербург',
  44: 'Кострома',
});
export const epochs = [1800, 1850, 1900, 1913];
export function epochYear(id, set) {
  if (!Object.hasOwn(cityNames, id)) return 0;
  return epochs.find((y) => set === 'city' + y || (set === 'new' + y && y !== epochs[0])) || 0;
}
// Use the same footprint for all dates. A city name alone is ambiguous for
// federal cities, so also restrict results to 5 km from the median location.
export function citySamples(id, data) {
  const city = cityNames[id];
  if (!city) return [];
  const match = new RegExp('(?:^|,\\s*)(?:(?:г\\.?|город)\\s*)?' + city + '(?=\\s*(?:[,;]|$))', 'iu');
  const candidates = data.filter((o) => o.pt.length && match.test(o.address));
  if (!candidates.length) return [];
  const mid = (i) =>
    candidates.map((o) => o.pt[i]).sort((a, b) => a - b)[Math.floor(candidates.length / 2)];
  const lon = mid(0),
    lat = mid(1),
    k = Math.cos((lat * Math.PI) / 180);
  const core = candidates.filter((o) => Math.hypot((o.pt[0] - lon) * k, o.pt[1] - lat) * 111.2 <= 5);
  let previous = new Set();
  return epochs.map((year) => {
    const all = core.filter((o) => in1913(o, year));
    const added = all.filter((o) => !previous.has(o));
    previous = new Set(all);
    return { year, all, added };
  });
}
