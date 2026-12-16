import {layers,earth,vector,ensureDetail} from './style.js';
const info = document.querySelector('#info'),
  mode = document.querySelector('#mode');
const protocol = new pmtiles.Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);
const home = { center: [39.211, 51.672], zoom: 14.6 };
const $ = (id) => document.getElementById(id);
const read = async (file) => {
  const r = await fetch(file + '.json');
  if (!r.ok) throw Error(file);
  return r.json();
};
const country = {
  center: innerWidth < 600 ? [88, 71] : [103, 63],
  zoom: Math.max(1.05, Math.min(2.3, Math.log2(innerWidth / 262))),
};
const start = performance.now();
const catalog = read('catalog');
const map = new maplibregl.Map({
  container: 'map',
  fadeDuration: 0,
  ...country,
  minZoom: 0,
  maxZoom: 18,
  dragRotate: false,
  style: {
    version: 8,
    sources: {
      earth: { ...vector('earth'), attribution: 'Natural Earth' },
      archive: {
        ...vector('city'),
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · OpenFreeMap',
      },
      objects: {
        type: 'geojson',
        data: 'points.json',
        cluster: true,
        clusterRadius: 40,
        clusterMaxZoom: 17,
      },
      transport: {
        type: 'geojson',
        data: 'transport.json',
        attribution:
          '<a href="https://commons.wikimedia.org/wiki/File:Voronezh-old.jpg">А. Буслов · адаптация</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>',
      },
    },
    layers: [...earth, ...layers.slice(1)],
  },
});
map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
let old = true,
  detail = false,
  failed = false,
  ready = false;
map.on('error', (e) => {
  failed = true;
  info.textContent = 'Не загрузился слой ' + (e.sourceId || 'карты');
  console.warn(e.error.message);
});
function detailMap(){ensureDetail(map)}
const pair = [
  'format',
  ['get', 'former'],
  { 'text-color': '#832135' },
  '\n',
  {},
  ['get', 'city'],
  { 'font-scale': 0.87 },
];
mode.disabled = $('plan').disabled = true;
map.on('load', async () => {
  const rows = await catalog;
  await atlasIcons.eagle.decode();
  for (const key of [...Object.keys(atlasIcons.eras), 'unknown']) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    atlasIcons.mark(ctx, key, 32, 32, 25);
    map.addImage(key, ctx.getImageData(0, 0, 64, 64), { pixelRatio: 2 });
  }
  const cities = new Map();
  for (const r of rows)
    if (r.city && r.coord && !cities.has(r.city))
      cities.set(r.city, {
        type: 'Feature',
        properties: { city: r.city, former: r.former },
        geometry: { type: 'Point', coordinates: r.coord },
      });
  map.addSource('names', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [...cities.values()] },
  });
  map.addLayer({
    id: 'names',
    source: 'names',
    type: 'symbol',
    minzoom: 4,
    maxzoom: 12,
    ...text(pair, 14, '#41362a'),
  });
  const aliases = rows
    .filter((r) => r.coord && r.street)
    .map((r) => ({
      type: 'Feature',
      properties: { former: r.street, city: r.modern },
      geometry: { type: 'Point', coordinates: r.coord },
    }));
  map.addSource('aliases', { type: 'geojson', data: { type: 'FeatureCollection', features: aliases } });
  const label = text(pair, 13, '#43372e');
  Object.assign(label.layout, { 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-padding': 18 });
  map.addLayer({ id: 'aliases', source: 'aliases', type: 'symbol', minzoom: 15, ...label });
  map.addLayer({
    id: 'clusters',
    type: 'circle',
    source: 'objects',
    filter: ['has', 'point_count'],
    paint: {
      'circle-radius': ['step', ['get', 'point_count'], 15, 100, 20, 1000, 25],
      'circle-color': '#762235',
      'circle-stroke-width': 2,
      'circle-stroke-color': '#fff9ef',
    },
  });
  map.addLayer({
    id: 'counts',
    type: 'symbol',
    source: 'objects',
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['to-string', ['get', 'point_count']],
      'text-size': 12,
      'text-font': ['Arial'],
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: { 'text-color': '#fff' },
  });
  map.addLayer({
    id: 'places',
    type: 'symbol',
    source: 'objects',
    filter: ['!', ['has', 'point_count']],
    layout: { 'icon-image': ['get', 'era'], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
  });
  mode.disabled = select.disabled = false;
  ready = true;
  map.on('moveend', detailMap);
  detailMap();
  map.once('idle', () => {
    if (!failed)
      info.textContent =
        rows.filter((r) => r.coord).length.toLocaleString('ru') +
        ' на карте · ' +
        rows.length.toLocaleString('ru') +
        ' в каталоге · ' +
        Math.round(performance.now() - start) +
        ' мс';
  });
});
mode.onclick = () => {
  old = !old;
  map.setLayoutProperty('layer9', 'visibility', old ? 'visible' : 'none');
  map.setLayoutProperty('layer10', 'visibility', old ? 'none' : 'visible');
  map.setLayoutProperty('aliases', 'visibility', old ? 'visible' : 'none');
  map.setLayoutProperty('names', 'text-field', old ? pair : ['get', 'city']);
  mode.textContent = old ? 'Современные' : 'Оба названия';
};
$('reset').onclick = () => map.easeTo(home);
$('ru').onclick = () => {
  clearPlan();
  map.easeTo(country);
};
let popup;
function show(at, node) {
  popup?.remove();
  popup = new maplibregl.Popup({ maxWidth: '290px' }).setLngLat(at).setDOMContent(node).addTo(map);
}
function el(tag, str) {
  const n = document.createElement(tag);
  n.textContent = str;
  return n;
}
function choices(rows, ids, box) {
  box.replaceChildren();
  for (const i of ids) {
    const r = rows[i],
      button = el('button', [r.name, r.before, r.address].filter(Boolean).join(' · '));
    button.onclick = () => openCard(i);
    box.append(button);
  }
}
async function openCard(i) {
  const r = (await catalog)[i];
  $('list').replaceChildren();
  if (r.coord) map.jumpTo({ center: r.coord, zoom: Math.max(14, map.getZoom()) });
  const node = el('div', '');
  node.append(
    el('strong', r.name),
    el('div', [atlasIcons.eras[r.era]?.name, r.dateInfo?.label, r.year].filter(Boolean).join(' · ')),
    el('b', r.before || ''),
    el('div', r.address || '')
  );
  if (r.dateInfo) {
    node.append(el('small', r.dateInfo.note + ' '));
    if (r.dateInfo.url) {
      const a = el('a', 'Источник датировки');
      a.href = r.dateInfo.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      node.append(a);
    }
  }
  if (!r.coord) node.append(el('div', 'Координаты не установлены'));
  const media = el('div', 'Загрузка фото…');
  node.append(media);
  show(r.coord || map.getCenter(), node);
  const pics = (await read('photos/' + Math.floor(i / 100)))[i % 100];
  function display(j) {
    const p = pics[j],
      img = new Image();
    img.alt = r.name;
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => img.replaceWith(el('div', 'Фото недоступно'));
    img.src = p.src;
    media.replaceChildren(img);
    if (pics.length > 1) {
      const next = el('button', j + 1 + ' / ' + pics.length + ' →');
      next.onclick = () => display((j + 1) % pics.length);
      media.append(next);
    }
    for (const [label, url] of [
      [p.author || 'Источник', p.url],
      [p.license, p.terms],
    ])
      if (label) {
        const a = el('a', label);
        if (/^https?:/.test(url)) {
          a.href = url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        media.append(' ', a);
      }
    media.append(el('small', ' · Права требуют проверки'));
  }
  display(0);
}
const norm = (s) => s.toLowerCase().replaceAll('ё', 'е');
let searchIndex;
$('search').oninput = async () => {
  const rows = await catalog,
    q = norm($('search').value.trim());
  searchIndex ??= rows.map((r) => norm([r.name, r.address, r.before, r.city, r.year].join(' ')));
  const ids = [];
  if (q) for (let i = 0; i < rows.length; i++) if (searchIndex[i].includes(q)) ids.push(i);
  let n = 40;
  const render = () => {
    choices(rows, ids.slice(0, n), $('list'));
    if (ids.length > n) {
      const more = el('button', 'Ещё · ' + (ids.length - n));
      more.onclick = () => {
        n += 40;
        render();
      };
      $('list').append(more);
    }
  };
  render();
  if (q && !ids.length) $('list').textContent = 'Нет совпадений';
};
map.on('click', async (e) => {
  if (!ready) return;
  const hits = map
    .queryRenderedFeatures(e.point)
    .filter((f) => ['clusters', 'places', 'stops'].includes(f.layer.id));
  if (!hits.length) return;
  const f = hits[0],
    p = f.properties;
  if (f.layer.id === 'stops') return show(e.lngLat, el('b', p.name + ' · ' + p.num));
  if (f.layer.id === 'clusters') {
    const source = map.getSource('objects');
    const zoom = await source.getClusterExpansionZoom(p.cluster_id);
    return map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(18, zoom + 0.1) });
  }
  const ids = [...new Set(hits.filter((x) => x.layer.id === 'places').map((x) => x.properties.i))];
  if (ids.length === 1) return openCard(ids[0]);
  const box = el('div', '');
  choices(await catalog, ids, box);
  show(e.lngLat, box);
});
const plans = read('plans'),
  select = $('plan'),
  slider = $('opacity');
plans.then((data) => {
  for (const [year, s] of Object.entries(data)) if (s.m) select.add(new Option(s.name, year));
});
let generation = 0;
function clearPlan() {
  generation++;
  select.value = '';
  slider.hidden = true;
  for (const id of ['sheet', 'lines', 'stops']) if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource('sheet')) map.removeSource('sheet');
}
select.onchange = async () => {
  const year = select.value;
  clearPlan();
  if (!year) return;
  const ticket = generation;
  select.value = year;
  slider.hidden = false;
  if (year === 'transport') {
    map.addLayer(
      {
        id: 'lines',
        type: 'line',
        source: 'transport',
        filter: ['==', '$type', 'LineString'],
        paint: { 'line-color': ['get', 'color'], 'line-width': 3 },
      },
      'clusters'
    );
    map.addLayer({
      id: 'stops',
      type: 'circle',
      source: 'transport',
      filter: ['==', '$type', 'Point'],
      paint: {
        'circle-color': '#fff',
        'circle-radius': 5,
        'circle-stroke-width': 3,
        'circle-stroke-color': ['get', 'color'],
      },
    });
    map.fitBounds(
      [
        [39.123, 51.61],
        [39.34, 51.775],
      ],
      { padding: 50 }
    );
    info.textContent = '1989 · трамвай — красный, троллейбус — зелёный';
  } else {
    const img = new Image();
    img.src = year + '.jpg';
    try {
      await img.decode();
    } catch {
      if (generation === ticket) {
        clearPlan();
        info.textContent = 'Не удалось открыть план';
      }
      return;
    }
    if (generation !== ticket) return;
    const [a, b, c, d, e, f] = (await plans)[year].m;
    const h = (1000 * img.height) / img.width;
    const corners = [
      [0, 0],
      [1000, 0],
      [1000, h],
      [0, h],
    ].map(([u, v]) => {
      const x = (a * u + c * v + e - 420) / 0.12,
        y = (b * u + d * v + f - 420) / 0.12;
      return [
        ((9976 + x / 4096) * 360) / 16384 - 180,
        (Math.atan(Math.sinh(Math.PI * (1 - (5436 + y / 4096) / 8192))) * 180) / Math.PI,
      ];
    });
    map.addSource('sheet', { type: 'image', url: img.src, coordinates: corners });
    map.addLayer({ id: 'sheet', type: 'raster', source: 'sheet' }, 'layer9');
    const bounds = new maplibregl.LngLatBounds();
    corners.forEach((c) => bounds.extend(c));
    map.fitBounds(bounds, { padding: 40 });
    info.textContent = year + ' · привязка приблизительная';
  }
  slider.oninput();
};
slider.oninput = () => {
  for (const [id, kind] of [
    ['sheet', 'raster'],
    ['lines', 'line'],
    ['stops', 'circle'],
  ])
    if (map.getLayer(id)) {
      map.setPaintProperty(id, kind + '-opacity', +slider.value);
      if (id === 'stops') map.setPaintProperty(id, 'circle-stroke-opacity', +slider.value);
    }
};
