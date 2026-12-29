// Natural Earth, public domain. Physical layers at 1:50m, populated places and
// additional boundaries at 1:10m. See docs/BOUNDARIES.md for the regional view.
import { inflateSync, strFromU8 } from 'fflate';
import packed from './natural-earth.json';
import country from '../data/country.json';
export const countryBounds = __VORONEZH_ONLY__ ? null : country[0];
let earth;
export function overview(ctx, w, h, scale, left, top) {
  if (__VORONEZH_ONLY__) return;
  if (!earth) {
    const [paths, towns, boundaries] = JSON.parse(
      strFromU8(inflateSync(Uint8Array.from(atob(packed), (c) => c.charCodeAt(0))))
    );
    earth = {
      outline: new Path2D(country[1]),
      paths: paths.map((p) => new Path2D(p)),
      internal: new Path2D(boundaries.internal),
      perimeter: new Path2D(boundaries.external),
      towns,
    };
  }
  const world = 1048576 * scale;
  ctx.save();
  // Only one copy of the country. No wrapped continents below a tall viewport.
  if (scale < 0.013) {
    ctx.fillStyle = '#efece3';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(155 * 4096 * scale - left, 83 * 4096 * scale - top);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#fffdf3';
    ctx.fill(earth.outline, 'evenodd');
    ctx.save();
    ctx.clip(earth.outline, 'evenodd');
    const [, water, streams, divisions] = earth.paths;
    ctx.translate(-155 * 4096, -83 * 4096);
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = ctx.strokeStyle = '#a7cdd7';
      ctx.fill(water, 'evenodd');
      ctx.lineWidth = 1.05 / scale;
      ctx.stroke(streams);
      ctx.strokeStyle = '#baaf97';
      ctx.lineWidth = 0.85 / scale;
      ctx.stroke(divisions);
      ctx.stroke(earth.internal);
      ctx.translate(1048576, 0);
    }
    ctx.restore();
    ctx.strokeStyle = '#958466';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.2 / scale;
    ctx.stroke(earth.outline);
    ctx.restore();
    return;
  }
  ctx.fillStyle = '#bdd8e4';
  ctx.fillRect(0, 0, w, h);
  const [land, lakes, rivers, lines] = earth.paths;
  for (let i = Math.floor(left / world); i < (left + w) / world; i++) {
    const offset = i * world - left;
    ctx.save();
    ctx.translate(offset, -top);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#f6f4ee';
    ctx.fill(land, 'evenodd');
    ctx.fillStyle = ctx.strokeStyle = '#9fc5d6';
    ctx.fill(lakes, 'evenodd');
    ctx.lineWidth = 1.2 / scale;
    ctx.stroke(rivers);
    ctx.strokeStyle = '#bfb49a';
    ctx.lineWidth = 0.85 / scale;
    ctx.stroke(lines);
    ctx.stroke(earth.internal);
    ctx.strokeStyle = '#695b45';
    ctx.lineWidth = 1.35 / scale;
    ctx.stroke(earth.perimeter);
    ctx.restore();
    if (scale > 0.12) {
      const step = 2 ** Math.ceil(Math.log2(128 / scale));
      ctx.fillStyle = '#695b4528';
      ctx.font = '11px Arial';
      ctx.textAlign = 'left';
      for (let x = Math.ceil(-offset / (step * scale)) * step; x * scale + offset < w; x += step) {
        const a = x * scale + offset;
        ctx.fillRect(a, 0, 1, h);
        ctx.fillStyle = '#796f60';
        ctx.fillText(((x * 360) / 1048576 - 180).toFixed(3) + '°', a + 4, h - 42);
        ctx.fillStyle = '#695b4528';
      }
      for (let y = Math.ceil(top / (step * scale)) * step; y * scale - top < h; y += step) {
        const b = y * scale - top;
        ctx.fillRect(0, b, w, 1);
        ctx.fillStyle = '#796f60';
        ctx.fillText(
          ((Math.atan(Math.sinh(Math.PI * (1 - y / 524288))) * 180) / Math.PI).toFixed(3) + '°',
          6,
          b - 4
        );
        ctx.fillStyle = '#695b4528';
      }
    }
    if (scale < 0.013) continue;
    ctx.fillStyle = '#585542';
    ctx.strokeStyle = '#fffaf1';
    ctx.lineWidth = 3;
    ctx.font = '600 11px Manrope,Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const used = [];
    for (const [x, y, name, pop] of earth.towns) {
      if (pop * scale < 1100) break;
      const a = x * scale + offset,
        b = y * scale - top;
      if (
        a < 0 ||
        b < 0 ||
        a > w ||
        b > h ||
        used.some(([u, v]) => Math.abs(u - a) < 105 && Math.abs(v - b) < 25)
      )
        continue;
      used.push([a, b]);
      ctx.fillRect(a - 2, b - 2, 4, 4);
      ctx.strokeText(name, a + 5, b);
      ctx.fillText(name, a + 5, b);
    }
  }
  ctx.restore();
}

// Draw small-scale names after the markers, leaving each marker clickable.
const anchors = new Set([
  'Москва',
  'Санкт-Петербург',
  'Казань',
  'Воронеж',
  'Екатеринбург',
  'Новосибирск',
  'Владивосток',
  'Красноярск',
  'Магадан',
  'Иркутск',
  'Мурманск',
  'Архангельск',
  'Якутск',
  'Хабаровск',
  'Калининград',
  'Сочи',
  'Самара',
  'Пермь',
  'Омск',
  'Уфа',
  'Тюмень',
  'Анадырь',
  'Салехард',
  'Ханты-Мансийск',
  'Норильск',
  'Чита',
  'Петропавловск-Камчатский',
]);
export function overviewNames(ctx, w, h, scale, left, top, boxes) {
  if (!earth || scale >= 0.013) return;
  const world = 1048576 * scale;
  const m = ctx.getTransform();
  const fits = ([x, y, r, b]) =>
    x > 9 &&
    y > 8 &&
    r < w - 9 &&
    b < h - 10 &&
    boxes.every(([a, c, d, e]) => x > d + 3 || y > e + 3 || r < a - 3 || b < c - 3);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 2; i++) {
    const offset = i * world - left;
    if (w > 630) {
      ctx.font = 'italic 13px "PT Serif",Georgia';
      ctx.fillStyle = '#386462';
      for (const [lon, lat, text] of [
        [121, 82, 'С Е В Е Р Н Ы Й    Л Е Д О В И Т Ы Й    О К Е А Н'],
        [164, 44, 'Т И Х И Й    О К Е А Н'],
        [149, 54, 'Охотское море'],
        [45, 74, 'Баренцево море'],
      ]) {
        if (i !== 0) continue;
        const x = offset + (world * (lon + 180)) / 360,
          y = (world * (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI)) / 2 - top;
        const half = ctx.measureText(text).width / 2;
        const box = [x - half, y - 8, x + half, y + 8];
        if (fits(box)) {
          ctx.fillText(text, x, y);
          boxes.push(box);
        }
      }
    }
    for (const [x, y, name, pop] of earth.towns) {
      if (x < 524288 !== !!i) continue;
      const px = x * scale + offset,
        py = y * scale - top;
      if (px < 4 || py < 4 || px > w - 4 || py > h - 4) continue;
      if (!anchors.has(name)) {
        if (scale < 0.003 || pop * scale < 1400) continue;
        if (
          !ctx.isPointInPath(
            earth.outline,
            (x + 1048576 * i - 155 * 4096) * m.a + m.e,
            (y - 83 * 4096) * m.d + m.f,
            'evenodd'
          )
        )
          continue;
      }
      ctx.font = w > 630 ? 'bold 13px "PT Serif",Georgia' : '600 10px Manrope,Arial';
      const half = ctx.measureText(name).width / 2;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#fffdf1f0';
      ctx.fillStyle = '#3c493d';
      for (const [dx, dy] of [
        [half + 6, 0],
        [-half - 6, 0],
        [0, -14],
        [0, 14],
        [0, -33],
        [0, -45],
        [0, 45],
        [0, 33],
        [half + 26, 0],
        [-half - 26, 0],
      ]) {
        const cx = px + dx,
          cy = py + dy;
        const box = [cx - half - 2, cy - 8, cx + half + 2, cy + 8];
        if (!fits(box)) continue;
        if (fits([px - 1, py - 1, px + 1, py + 1])) ctx.fillRect(px - 1.6, py - 1.6, 3.2, 3.2);
        ctx.strokeText(name, cx, cy);
        ctx.fillText(name, cx, cy);
        boxes.push(box);
        break;
      }
    }
  }
  ctx.restore();
}
