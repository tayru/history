import { epochYear } from './cityEpochs.mjs';
import { planYear } from './planRegistry.mjs';
import regions from '../data/empire/index.json' with { type: 'json' };

const regionsByCode = new Map(regions.map(([id, name]) => [id, name.replace(/^г\. /, '')]));
export function regionName(id) {
  return regionsByCode.get(id) || 'Вся Россия';
}
export const totalPlaces = regions.reduce((total, [, , n]) => total + n, 0);
export const regionCount = regions.length;

export function readRoute(hash) {
  const values = new URLSearchParams(hash.slice(1));
  const code = values.get('region');
  const view = values.get('view');
  const sheet =
    planYear(code) && (!view || view === 'map') && ['split', 'fade'].includes(values.get('sheet'))
      ? values.get('sheet')
      : '';
  const amount = values.get('amount');
  const object = values.get('object') || '';
  return {
    ...(sheet
      ? {
          sheet,
          amount: /^\d{1,3}$/.test(amount) ? Math.min(100, Number(amount)) : 50,
          hideMarks: values.get('marks') === '0',
        }
      : {}),
    id: regionsByCode.has(code) ? code : 'all',
    view: ['photos', 'timeline', 'walks', 'compare', 'plans'].includes(view) ? view : 'map',
    object: /^(?:\d{15}|Q[1-9]\d*)$/.test(object) ? object : '',
    pin: /^(?:\d{15}|Q[1-9]\d*)$/.test(values.get('pin') || '') ? values.get('pin') : '',
    tour:
      view === 'walks' && /^[a-z0-9-]{1,60}$/i.test(values.get('tour') || '') ? values.get('tour') : '',
    step: view === 'walks' && /^[1-5]$/.test(values.get('step') || '') ? Number(values.get('step')) : 1,
    pair:
      view === 'compare' && /^[a-z0-9-]{1,60}$/.test(values.get('pair') || '') ? values.get('pair') : '',
    q: (values.get('q') || '').slice(0, 160),
    names: values.get('names') === '1' || values.get('names') === '1917',
    early: values.get('names') === '1917',
    collection: epochYear(code, values.get('set'))
      ? values.get('set')
      : values.get('set') === 'plan' && planYear(code)
        ? 'plan'
        : ['first', 'lost', '1913', 'stories1913'].includes(values.get('set'))
          ? values.get('set')
          : '',
    photos: values.get('photo') === '1',
    mapped: values.get('map') === '1',
    century: ['18', '19', '20', 'other'].includes(values.get('century')) ? values.get('century') : '',
  };
}

export function mapLink({
  id,
  view,
  object,
  q,
  photos,
  names,
  early,
  collection,
  mapped,
  century,
  pin,
  tour,
  step,
  pair,
  sheet,
  amount,
  hideMarks,
}) {
  if (id === 'voronezh') return '#voronezh';
  const params = new URLSearchParams({ region: id });
  if (view && view !== 'map') params.set('view', view);
  if (view === 'walks' && tour) params.set('tour', tour);
  if (view === 'walks' && step > 1) params.set('step', step);
  if (view === 'compare' && pair) params.set('pair', pair);
  if (pin && (!view || view === 'map')) params.set('pin', pin);
  if (sheet && (!view || view === 'map') && planYear(id)) {
    params.set('sheet', sheet);
    params.set('amount', String(amount ?? 50));
    if (hideMarks) params.set('marks', '0');
  }
  if (q) params.set('q', q);
  if (photos) params.set('photo', '1');
  if (names) params.set('names', early ? '1917' : '1');
  if (collection) params.set('set', collection);
  if (mapped) params.set('map', '1');
  if (century) params.set('century', century);
  if (object) params.set('object', object);
  return '#' + params.toString();
}

// The first listed date may describe construction, reconstruction or an event.
// Only explicit years are shown as years. Century starts are sorting keys only.
const romanCenturies =
  'I II III IV V VI VII VIII IX X XI XII XIII XIV XV XVI XVII XVIII XIX XX XXI'.split(' ');
export function dating(value) {
  const first = (value || '').split(/[,;]/)[0].replaceAll('Х', 'X');
  const years = first.match(/\b[12]\d{3}\b/g)?.map(Number) || [];
  const roman = first.match(/\b[XIV]+\b/g) || [];
  const bands = [
    ...years.map((y) => Math.ceil(y / 100)),
    ...roman.map((n) => romanCenturies.indexOf(n) + 1),
  ];
  const century = bands[0];
  const uncertain = /\?|до\s+н\.?\s*э/i.test(first);
  const clear = century >= 18 && century <= 20 && bands.every((v) => v === century) && !uncertain;
  const order = uncertain ? Infinity : years[0] || (century ? (century - 1) * 100 + 1 : Infinity);
  let marker = '—';
  if (!uncertain && years.length) {
    const decade = /\d{4}\s*[-–—]\s*[еых]/.test(first);
    marker = String(years[0]) + (decade ? '‑е' : '');
  } else if (!uncertain && roman.length && century) {
    marker = [...new Set(roman)].join('–') + (roman.length === 1 ? ' в.' : '');
  }
  return { century: clear ? String(century) : 'other', order, marker };
}
