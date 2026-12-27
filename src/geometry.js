import { onPilot, geo, regionBase, districts, cat } from './data';
import { inflateSync } from 'fflate';

function compile(geo) {
  const paths = Array.from({ length: 9 }, () => new Path2D());
  for (const [id, x, y, ...p] of geo.data) {
    const d = paths[id];
    d.moveTo(x, y);
    for (let i = 0; i < p.length; i += 2) d.lineTo(p[i], p[i + 1]);
  }
  const streets = geo.labels
    .map(([name, type, l]) => {
      if (type === 'place')
        return { name, x: l[0], y: l[1], place: true, big: true, angle: 0, len: Infinity };
      const x = l[0],
        y = l[1],
        dx = l.at(-2) - x,
        dy = l.at(-1) - y;
      return {
        name,
        line: l,
        x: x + dx / 2,
        y: y + dy / 2,
        len: Math.hypot(dx, dy),
        angle: Math.atan(dy / dx) || 0,
        big: ['primary', 'secondary', 'trunk'].includes(type),
      };
    })
    .sort((a, b) => b.big - a.big || b.len - a.len);

  return { paths, streets };
}
// Local z14 coordinates relative to tile 9976,5436. The original 5 × 6
// centre is one continuous layer, with additional blocks on every side.
const unit = 4096;
let core, extraStreets;
const cache = new Map();
const central = (x, y) => x >= -2 && x < 3 && y >= -3 && y < 3;
export function covered(x, y) {
  const i = Math.floor(x - 3584) >> 6,
    j = Math.floor(y - 7936) >> 6;
  return !!geo && (central(i, j) || !!geo.blocks[i + ',' + j]);
}
const pending = new Map(),
  retryAfter = new Map(),
  listeners = new Set();
export function watchTiles(callback) {
  if (!listeners.size) window.addEventListener('online', retryTiles);
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
    if (!listeners.size) window.removeEventListener('online', retryTiles);
  };
}
const external = (path) => /^tiles\/[a-f0-9]{20}\.js$/.test(path);
const groupsByPath = new Map();
const pathsByKey = new Map();
onPilot(() => {
if (geo.preview) {
  Object.assign(geo.blocks, geo.preview);
  delete geo.preview;
}
for (const [key, path] of Object.entries(geo.blocks)) {
  if (!external(path)) continue;
  pathsByKey.set(key,path);
  if (!groupsByPath.has(path)) groupsByPath.set(path, []);
  groupsByPath.get(path).push(key);
}
});
function requestGroup(path) {
  if (pending.has(path)) return pending.get(path);
  const job = new Promise((resolve, reject) => {
    // A local script also works when opening a web export directly from disk.
    const script = document.createElement('script');
    script.src = path;
    const keys = groupsByPath.get(path);
    const timeout = setTimeout(() => script.onerror(), 15000);
    script.onload = () => {
      clearTimeout(timeout);
      if (
        !script.tiles ||
        keys.length !== Object.keys(script.tiles).length ||
        !keys.every((key) => typeof script.tiles[key] === 'string' && !external(script.tiles[key]))
      ) {
        script.remove();
        reject(new Error(path));
        return;
      }
      retryAfter.delete(path);
      Object.assign(geo.blocks, script.tiles);
      script.remove();
      resolve();
      for (const listener of listeners) listener();
    };
    script.onerror = () => {
      clearTimeout(timeout);
      script.onload = script.onerror = null;
      script.remove();
      reject(new Error(path));
    };
    document.head.appendChild(script);
  }).finally(() => pending.delete(path));
  pending.set(path, job);
  return job;
}
export async function completeGeometry() {
  const groups = new Set(Object.values(geo.blocks).filter(external));
  // Bound full exports so they leave bandwidth for the visible viewport.
  const queue = groups.values();
  async function worker() {
    for (const path of queue) await requestGroup(path);
  }
  await Promise.all(Array.from({ length: Math.min(groups.size, 8) }, worker));
  if (Object.values(geo.blocks).some(external)) throw Error('Неполная выгрузка карты');
  const { core: packed, ...blocks } = geo.blocks;
  return {
    ...geo,
    ...(packed ? unpack(packed) : {}),
    blocks,
    regionBase,
    centers: districts.map(({ center, pos }) => ({ center, pos })),
    addressPoints: cat
      .filter((o) => o.locationSource?.url.startsWith('https://www.openstreetmap.org/way/'))
      .map(({ id, lat, lon, locationSource }) => ({ id, lat, lon, source: locationSource.url })),
    attribution: '© OpenStreetMap contributors · OpenFreeMap · © OpenMapTiles',
    license: 'ODbL 1.0',
    terms: 'https://opendatacommons.org/licenses/odbl/1-0/',
    sources: [
      'https://www.openstreetmap.org/copyright',
      'https://download.openstreetmap.fr/extracts/russia/central_federal_district/',
      'https://openfreemap.org/',
      'https://openmaptiles.org/',
    ],
    format:
      'Геометрия отобрана и упрощена для атласа. В addressPoints приведены приблизительные точки по адресам OpenStreetMap в градусах WGS 84. Блоки карты в blocks содержат JSON в кодировке UTF-8, сжатый DEFLATE (raw) и закодированный Base64. Координаты regionBase и centers заданы в сетке Web Mercator для масштаба 8 с началом в тайле (155, 83), 4096 единиц на тайл.',
  };
}
export function retryTiles() {
  retryAfter.clear();
  for (const listener of listeners) listener();
}
function unpack(source) {
  const packed = Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(inflateSync(packed)));
}
function decode(key, status) {
  let b = cache.get(key);
  if (b) cache.delete(key);
  else {
    const source = geo.blocks[key];
    if (external(source)) {
      if (retryAfter.get(source) > Date.now()) {
        status.failed = true;
        return null;
      }
      status.loading = true;
      if (!pending.has(source)) {
        requestGroup(source).catch(() => {
          const previous = retryAfter.has(source);
          retryAfter.set(source, previous ? Infinity : Date.now() + 2500);
          for (const listener of listeners) listener();
          if (!previous)
            setTimeout(() => {
              for (const listener of listeners) listener();
            }, 2600);
        });
      }
      return null;
    }
    try {
      b = compile(unpack(source));
    } catch (error) {
      const path = pathsByKey.get(key);
      if (!path) throw error;
      for (const part of groupsByPath.get(path)) geo.blocks[part] = path;
      retryAfter.set(path, Infinity);
      status.failed = true;
      return null;
    }
    if (cache.size >= 128) cache.delete(cache.keys().next().value);
  }
  cache.set(key, b);
  return b;
}
export function paintTiles(ctx, x, y, s, w, h, paint, status = {}, extended = false, detailScale = 2.1) {
  const left = -x / s,
    top = -y / s,
    right = (w - x) / s,
    bottom = (h - y) / s;
  const streets = [];
  let painted = false;
  function block(a, b, width, height, tile) {
    if (!tile) return;
    const d = ctx.getTransform().a,
      snap = (v) => Math.round(v * d) / d;
    const x0 = snap(x + a * s),
      y0 = snap(y + b * s);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, snap(x + (a + width) * s) - x0, snap(y + (b + height) * s) - y0);
    ctx.clip();
    ctx.translate(x, y);
    ctx.scale(s, s);
    paint(tile.paths);
    ctx.restore();
    painted = true;
    for (const r of tile.streets) {
      // Fallback labels must not compete with labels on top of a loaded detail tile.
      if (
        width === 8 * unit &&
        detail.length &&
        detail.some(([tx, ty, tw, th]) => r.x >= tx && r.x < tx + tw && r.y >= ty && r.y < ty + th)
      )
        continue;
      if (extended || (r.x >= left && r.x <= right && r.y >= top && r.y <= bottom)) streets.push(r);
    }
  }
  // z11 and z14 share the same world coordinates. Fill gaps while detail loads.
  const detail = [];
  let needsBase = s * 64 < detailScale;
  if (!needsBase) {
    for (let i = Math.floor(left / unit); i < Math.ceil(right / unit); i++)
      for (let j = Math.floor(top / unit); j < Math.ceil(bottom / unit); j++) {
        if (central(i, j)) continue;
        const key = i + ',' + j;
        const tile = geo.blocks[key] && decode(key, status);
        if (tile) detail.push([i * unit, j * unit, unit, unit, tile]);
        else needsBase = true;
      }
    if (left < 3 * unit && right > -2 * unit && top < 3 * unit && bottom > -3 * unit) {
      core ??= geo.data ? compile(geo) : decode('core', status);
      if (core) detail.push([-2 * unit, -3 * unit, 5 * unit, 6 * unit, core]);
      else needsBase = true;
    }
  }
  if (needsBase) {
    for (let i = Math.floor((left / unit + 9976) / 8); i < Math.ceil((right / unit + 9976) / 8); i++)
      for (let j = Math.floor((top / unit + 5436) / 8); j < Math.ceil((bottom / unit + 5436) / 8); j++) {
        const key = 'r' + i + ',' + j;
        if (geo.blocks[key])
          block((i * 8 - 9976) * unit, (j * 8 - 5436) * unit, 8 * unit, 8 * unit, decode(key, status));
      }
  }
  for (const args of detail) block(...args);
  // The georeferenced historic street lines are part of the local catalogue.
  // They can anchor names while the city detail request is still in flight.
  if (extended && painted && s * 64 >= 3) {
    extraStreets ??= compile({
      data: [],
      labels: geo.streetGeometry.features.map((f) => f.label),
    }).streets;
    streets.push(...extraStreets);
  }
  return painted ? streets.sort((a, b) => b.big - a.big || b.len - a.len) : null;
}
