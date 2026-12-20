import boundaryZones from '../data/boundary-zones.json';

// The street tiles carry their own country boundaries. Keep the local drawing
// near affected lines at every zoom, including explicitly selected tile modes.
export function localBorders(x, y, w, h, scale) {
  const dx = w / (2 * scale),
    dy = h / (2 * scale);
  return boundaryZones.some(([l, t, r, b]) => x + dx >= l && x - dx <= r && y + dy >= t && y - dy <= b);
}

// Additional town labels are anchored on a recorded building near the median
// of several independent addresses. These do not create or move map pins.
function catalogueCities(rows, cities) {
  const groups = new Map();
  const known = new Set(cities.map((c) => c[2].replaceAll('ё', 'е')));
  for (const o of rows) {
    if (!o.pos || o.facts.approx || o.facts.locality) continue;
    const name = o.address.match(
      /(?:^|,\s*)(?:г\.|город\s)\s*([А-ЯЁ][а-яё-]+(?:[ -][А-ЯЁ][а-яё-]+)*)(?:\s*[,;]|$)/
    )?.[1];
    if (!name || known.has(name.replaceAll('ё', 'е'))) continue;
    if (!groups.has(name)) groups.set(name, new Map());
    groups.get(name).set(o.pos.join(','), o.pos);
  }
  const result = [];
  const median = (v) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
  for (const [name, group] of [...groups].sort((a, b) => b[1].size - a[1].size)) {
    if (group.size < 3) break;
    const coords = [...group.values()];
    const x = median(coords.map((p) => p[0])),
      y = median(coords.map((p) => p[1]));
    const near = coords.filter((p) => Math.hypot(p[0] - x, p[1] - y) < 320);
    if (near.length * 2 <= coords.length || near.length < 3) continue;
    const anchor = near.sort(
      (a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)
    )[0];
    result.push([...anchor, name, 0]);
    known.add(name.replaceAll('ё', 'е'));
  }
  return result;
}

export function regionalLayer([bounds, outline, lakes, rivers, roads, cities], rows) {
  const localCities = catalogueCities(rows, cities);
  const cityNames = [
    ...cities.filter((p) => p[3] > 150000),
    ...localCities,
    ...cities.filter((p) => p[3] <= 150000),
  ];

  const mask = new Path2D(outline);
  const water = new Path2D(lakes);
  const streams = new Path2D(rivers);
  const paths = new Path2D(roads);

  function draw(ctx, scale, left, top, street) {
    ctx.save();
    const transform = ctx.getTransform();
    ctx.translate(left, top);
    ctx.scale(scale, scale);
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#fffcf2';
    ctx.fill(mask, 'evenodd');
    // Keep outlying registry pins and their hit areas. Only the base is clipped.
    ctx.save();
    if (street) {
      ctx.clip(mask, 'evenodd');
      ctx.setTransform(transform);
      street();
    } else {
      ctx.lineWidth = 1.1 / scale;
      ctx.strokeStyle = '#e3c9a6';
      ctx.stroke(paths);
      ctx.strokeStyle = '#92bfce';
      ctx.stroke(streams);
      ctx.fillStyle = '#a5cbd6';
      ctx.fill(water, 'evenodd');
    }
    ctx.restore();
    ctx.strokeStyle = '#938569';
    ctx.lineWidth = 1.45 / scale;
    ctx.stroke(mask);
    ctx.restore();
  }

  function labels(ctx, w, h, px, py, used) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#fffef6';
    ctx.fillStyle = '#484a43';
    let total = 0;
    for (const [lon, lat, city, pop] of cityNames) {
      const x = px(lon),
        y = py(lat);
      if (x < 0 || x > w || y < 0 || y > h) continue;
      ctx.font = pop > 150000 ? 'bold 15px "PT Serif",Georgia' : '600 12px Manrope,Arial';
      const r = ctx.measureText(city).width / 2 + 4;
      for (const [a, b] of [
        [0, 26],
        [0, -26],
        [r + 18, 0],
        [-r - 18, 0],
        [0, 36],
        [0, -36],
        [r + 28, 0],
        [-r - 28, 0],
        [r * 0.6, -27],
        [-r * 0.6, 27],
        [r * 0.7, 29],
        [-r * 0.7, -29],
      ]) {
        const cx = x + a,
          cy = y + b,
          box = [cx - r, cy - 10, cx + r, cy + 10];
        if (
          box[0] < 6 ||
          box[1] < 40 ||
          box[2] > w - 6 ||
          box[3] > h - 28 ||
          used.some((p) => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])
        )
          continue;
        used.push(box);
        ctx.strokeText(city, cx, cy);
        ctx.fillText(city, cx, cy);
        total++;
        break;
      }
      if (total >= (w < 480 ? 7 : 15)) break;
    }
    ctx.restore();
  }
  return { bounds, draw, labels };
}
