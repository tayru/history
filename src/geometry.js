import { geo } from './data';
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
      const x = l[0],
        y = l[1],
        dx = l.at(-2) - x,
        dy = l.at(-1) - y;
      return {
        name,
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
const core = compile(geo);
const cache = new Map();
const central = (x, y) => x >= -2 && x < 3 && y >= -3 && y < 3;
export function covered(x, y) {
  const i = Math.floor(x - 3584) >> 6,
    j = Math.floor(y - 7936) >> 6;
  return central(i, j) || !!geo.blocks[i + ',' + j];
}
const pending = new Map(),
  retryAfter = new Map(),
  listeners = new Set();
export function watchTiles(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
const external = (path) => /^tiles\/[a-f0-9]{20}\.js$/.test(path);
function requestGroup(path) {
  if (pending.has(path)) return pending.get(path);
  const job = new Promise((resolve, reject) => {
    // A local script also works when opening a web export directly from disk.
    const script = document.createElement('script');
    script.src = path;
    script.onload = () => {
      if (!script.tiles) {
        script.remove();
        reject(new Error(path));
        return;
      }
      Object.assign(geo.blocks, script.tiles);
      script.remove();
      resolve();
      for (const listener of listeners) listener();
    };
    script.onerror = () => {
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
  await Promise.all([...groups].map(requestGroup));
  return geo;
}
function decode(key) {
  let b = cache.get(key);
  if (b) cache.delete(key);
  else {
    const source = geo.blocks[key];
    if (external(source)) {
      if (!pending.has(source) && !(retryAfter.get(source) > Date.now())) {
        requestGroup(source).catch(() => {
          const previous = retryAfter.has(source);
          retryAfter.set(source, Date.now() + 2500);
          if (!previous)
            setTimeout(() => {
              for (const listener of listeners) listener();
            }, 2600);
        });
      }
      return null;
    }
    const packed = Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
    b = compile(JSON.parse(new TextDecoder().decode(inflateSync(packed))));
    if (cache.size >= 128) cache.delete(cache.keys().next().value);
  }
  cache.set(key, b);
  return b;
}
export function paintTiles(ctx, x, y, s, w, h, paint) {
  const left = -x / s,
    top = -y / s,
    right = (w - x) / s,
    bottom = (h - y) / s;
  const streets = [];
  let painted = false;
  function block(a, b, width, height, tile) {
    if (!tile) return;
    const x0 = Math.round(x + a * s),
      y0 = Math.round(y + b * s);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, Math.round(x + (a + width) * s) - x0, Math.round(y + (b + height) * s) - y0);
    ctx.clip();
    ctx.translate(x, y);
    ctx.scale(s, s);
    paint(tile.paths);
    ctx.restore();
    painted = true;
    for (const r of tile.streets)
      if (r.x >= left && r.x <= right && r.y >= top && r.y <= bottom) streets.push(r);
  }
  if (left < 3 * unit && right > -2 * unit && top < 3 * unit && bottom > -3 * unit)
    block(-2 * unit, -3 * unit, 5 * unit, 6 * unit, core);
  for (let i = Math.floor(left / unit); i < Math.ceil(right / unit); i++)
    for (let j = Math.floor(top / unit); j < Math.ceil(bottom / unit); j++) {
      const key = i + ',' + j;
      if (geo.blocks[key]) block(i * unit, j * unit, unit, unit, decode(key));
    }
  return painted ? streets.sort((a, b) => b.big - a.big || b.len - a.len) : null;
}
