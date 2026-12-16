// Natural Earth, public domain. 1:50m physical layers and administrative lines,
// 1:10m populated places. Web Mercator with 2^20 units per world.
import { inflateSync, strFromU8 } from 'fflate';
import packed from './natural-earth.json';
let earth;
export function overview(ctx, w, h, scale, left, top) {
  if (!earth) {
    const [paths, towns] = JSON.parse(
      strFromU8(inflateSync(Uint8Array.from(atob(packed), (c) => c.charCodeAt(0))))
    );
    earth = { paths: paths.map((p) => new Path2D(p)), towns };
  }
  const world = 1048576 * scale;
  ctx.save();
  ctx.fillStyle = '#bad6dd';
  ctx.fillRect(0, 0, w, h);
  const [land, lakes, rivers, lines] = earth.paths;
  for (let i = Math.floor(left / world); i < (left + w) / world; i++) {
    const offset = i * world - left;
    ctx.save();
    ctx.translate(offset, -top);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#f9f4e7';
    ctx.fill(land, 'evenodd');
    ctx.fillStyle = ctx.strokeStyle = '#a5cbd6';
    ctx.fill(lakes, 'evenodd');
    ctx.lineWidth = 1.2 / scale;
    ctx.stroke(rivers);
    ctx.strokeStyle = '#c9bca5';
    ctx.lineWidth = 0.85 / scale;
    ctx.stroke(lines);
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
    ctx.fillStyle = '#584737';
    ctx.strokeStyle = '#fffaf1';
    ctx.lineWidth = 3;
    ctx.font = '600 12px Arial';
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
