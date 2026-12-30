import { geographicPoint } from './nearby.mjs';
import { oldStreetId } from './street.mjs';

// One local unit spans 1/4096 of a z8 tile. At S=1 that is zoom 12 with 256px tiles.
const zoomAtUnit = 12;
const number = /^\d{1,3}(?:\.\d{1,8})?$/;
const format = (n) => Number(n.toFixed(7));
// One historical sheet can locate several settlements. The citation is not an ID.
export const formerKey = row => row.area + '/' + row.before;

export function viewHash(view, state) {
  if (!view || ![view.X, view.Y, view.S].every(Number.isFinite) || view.S <= 0) return '';
  const { lat, lon } = geographicPoint(view.X, view.Y);
  const centre = [lat, lon, zoomAtUnit + Math.log2(view.S)].map(format).join(',');
  const params = new URLSearchParams();
  if (view.overview) params.set('fit', 'area');
  if (state.former) {
    params.set('settlements', state.former === 'all' ? 'all' :
      state.former === 'Присоединение' ? 'joined' : state.former === 'Упразднение' ? 'removed' : 'reported');
    if (view.formerSite && !view.overview) params.set('site', view.formerSite);
  }
  if (state.oldCity) {
    params.set('old', '1');
    if (state.street) {
      params.set('street', oldStreetId(state.street));
      if (state.q === state.street.before) params.set('only', '1');
    }
  }
  if (state.a && !(state.oldCity && state.a === 'Воронеж')) params.set('area', state.a);
  if (state.collection) params.set('collection', state.collection);
  if (state.epoch) params.set('era', state.epoch);
  if (state.lost) params.set('lost', '1');
  if (state.t) params.set('filter', state.t);
  if (state.k) params.set('kind', state.k);
  if (state.town) params.set('town', state.town);
  if (state.focus?.pos) params.set('focus', state.focus.id);
  // Never serialize the geolocation marker, free-form searches or transient cluster contents.
  return '#vrn=' + centre + (params.size ? '&' + params : '');
}

export function readView(hash, toPoint, options) {
  if (!hash.startsWith('#vrn=') || hash.length > 4096) return null;
  const params = new URLSearchParams(hash.slice(1));
  const parts = params.get('vrn').split(',');
  if (parts.length !== 3 || !parts.every((s) => number.test(s))) return null;
  const [lat, lon, zoom] = parts.map(Number);
  if (lat > 85 || lon > 180 || zoom < 2 || zoom > 17.17) return null;
  const [X, Y] = toPoint({ lat, lon });
  // Same outer envelope as a saved local viewport, including the margin around the oblast.
  if (!(X >= 0 && X <= 16000 && Y > 0 && Y < 20000)) return null;
  const view = {
    X,
    Y,
    S: Math.min(36, 2 ** (zoom - zoomAtUnit)),
    overview: params.get('fit') === 'area',
  };
  const state = {};
  const field = (key, param, accept) => {
    const value = params.get(param);
    if (value && accept(value)) state[key] = value;
  };
  field('a', 'area', options.area);
  const former = new Map([['joined', 'Присоединение'], ['removed', 'Упразднение'], ['reported', 'Исчезнувшее поселение'], ['all', 'all']])
    .get(params.get('settlements'));
  if (former) {
    // Resolve only against the local catalogue. The link never supplies a source URL.
    const site = !view.overview && params.get('site');
    const row = site && options.formerPlaces?.find(r =>
      r.locationHint && (!state.a || state.a === r.area) && (former === 'all' || former === r.kind) &&
      formerKey(r) === site);
    if (row) {
      view.formerSite = site;
      view.formerKey = site;
    }
    return { view, state: { ...state, former } };
  }
  field('collection', 'collection', options.collection);
  field('epoch', 'era', options.era);
  if (params.get('lost') === '1') state.lost = true;
  field('t', 'filter', options.filter);
  field('k', 'kind', options.kind);
  field('town', 'town', options.town);
  if (params.get('old') === '1') {
    state.oldCity = true;
    state.a ||= 'Воронеж';
    const id = params.get('street');
    const street = id && options.streets.find((row) => oldStreetId(row) === id);
    if (street) {
      state.street = street;
      if (params.get('only') === '1') state.q = street.before;
    }
  }
  const focus = options.places.get(params.get('focus'));
  if (focus?.pos) state.focus = focus;
  return { view, state };
}
