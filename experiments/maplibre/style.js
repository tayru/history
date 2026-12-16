const layers = [{ id: 'base', type: 'background', paint: { 'background-color': '#f6efdf' } }];
function layer(k, type, paint, layout = {}) {
  layers.push({
    id: 'layer' + k,
    source: 'archive',
    'source-layer': 'city',
    type,
    filter: ['==', 'k', k],
    paint,
    layout,
  });
}
for (const [i, c] of ['#c7ceaa', '#adc9cc', '#dbd3bf'].entries())
  layer(i + 1, 'fill', { 'fill-color': c });
for (let i = 4; i <= 8; i++)
  layer(i, 'line', {
    'line-color': i === 4 ? '#a69988' : '#fffdf7',
    'line-width': ['interpolate', ['linear'], ['zoom'], 12, 1, 16, [2, 4, 10, 14, 18][i - 4]],
  });
for (const k of [9, 10])
  layer(
    k,
    'symbol',
    {
      'text-color': k === 9 ? '#832135' : '#4a4034',
      'text-halo-color': '#fffdf7',
      'text-halo-width': 2,
    },
    {
      visibility: k === 9 ? 'visible' : 'none',
      'symbol-placement': 'line',
      'text-field':
        k === 9
          ? [
              'format',
              ['get', 'name'],
              {},
              '\n',
              {},
              ['get', 'modern'],
              { 'font-scale': 0.82, 'text-color': '#51473e' },
            ]
          : ['get', 'name'],
      'text-size': 14,
      'text-font': ['Arial'],
    }
  );
const vector = (file) => ({
  type: 'vector',
  url: 'pmtiles://' + new URL(file + '.pmtiles', location.href),
});
const text = (field, size, color) => ({
  layout: { 'text-field': field, 'text-size': size, 'text-font': ['Arial'] },
  paint: { 'text-color': color, 'text-halo-width': 1.5, 'text-halo-color': '#fffaf0' },
});
const earth = [{ id: 'sea', type: 'background', paint: { 'background-color': '#bad6dd' } }];
for (const [i, c] of ['#f8f2e4', '#bad6dd', '#a6cdd5', '#baa88b'].entries()) {
  const type = i < 2 ? 'fill' : 'line';
  earth.push({
    id: 'earth' + i,
    type,
    source: 'earth',
    'source-layer': 'earth',
    filter: ['==', 'i', i],
    paint: { [type + '-color']: c },
  });
}
earth.push({
  id: 'towns',
  type: 'symbol',
  source: 'earth',
  'source-layer': 'earth',
  filter: ['==', 'i', 4],
  minzoom: 4,
  maxzoom: 10,
  ...text(['get', 'name'], 12, '#655749'),
});
function ensureDetail(map) {
  const b = map.getBounds();
  if (
    map.getSource('detail') ||
    map.getZoom() < 5 ||
    (map.getZoom() >= 12 &&
      b.getWest() > 39.16 &&
      b.getEast() < 39.26 &&
      b.getSouth() > 51.64 &&
      b.getNorth() < 51.7)
  )
    return;

  map.addSource('detail', { type: 'vector', url: 'https://tiles.openfreemap.org/planet', minzoom: 5 });
  for (const [source, type, paint] of [
    ['landcover', 'fill', { 'fill-color': '#d7dfbd' }],
    ['water', 'fill', { 'fill-color': '#bad6dd' }],
    ['waterway', 'line', { 'line-color': '#97c3cf', 'line-width': 1 }],
    ['building', 'fill', { 'fill-color': '#dbd3bf' }],
    [
      'transportation',
      'line',
      { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1, 16, 6] },
    ],
    ['transportation_name', 'symbol', {}],
    ['place', 'symbol', {}],
  ]) {
    const spec = {
      id: 'ofm-' + source,
      type,
      source: 'detail',
      'source-layer': source,
      minzoom: 5,
      paint,
    };
    if (type === 'symbol') {
      Object.assign(spec, text(['coalesce', ['get', 'name:ru'], ['get', 'name'], ''], 12, '#655749'));
      if (source === 'transportation_name') spec.layout['symbol-placement'] = 'line';
    }
    map.addLayer(spec, 'layer1');
  }
}

export { layers, earth, vector, ensureDetail };
