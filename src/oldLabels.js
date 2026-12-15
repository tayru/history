import { geographicPoint } from './nearby.mjs';
import { formerNames } from './data';

// Keep names on the actual street, even if its midpoint is outside the viewport.
export function paintOldLabels(ctx, layer, occupied, width, height, paired = false) {
  const { x, y, s, streets } = layer;
  if (s * 64 < 3) return;
  const small = width < 500;
  const names = new Set();
  const modern = new Set();
  const padding = paired ? 14 : 8;
  const modernFont = '600 11px Manrope,Arial';
  ctx.save();
  ctx.font =
    small && paired
      ? 'bold 12px Georgia, serif'
      : small || paired
        ? 'bold 13px Georgia, serif'
        : 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#fffcf4';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#792234';
  for (const r of streets) {
    if (!r.line || r.len * s < 48) continue;
    const pad = (r.len * s) / 2 + 25;
    if (
      x + r.x * s < -pad ||
      x + r.x * s > width + pad ||
      y + r.y * s < -pad ||
      y + r.y * s > height + pad
    )
      continue;
    if (formerNames(r.name) === null) continue;
    const today = small ? r.name.replace(/^проспект /, 'пр-т ') : r.name;
    let modernWidth = 0;
    if (paired) {
      ctx.save();
      ctx.font = modernFont;
      modernWidth = ctx.measureText(today).width;
      ctx.restore();
    }
    const pts = r.line;
    const segments = [];
    let length = 0;
    for (let i = 2; i < pts.length; i += 2) {
      const dx = (pts[i] - pts[i - 2]) * s,
        dy = (pts[i + 1] - pts[i - 1]) * s;
      const len = Math.hypot(dx, dy);
      if (!len) continue;
      length += len;
      segments.push({
        end: length,
        x: x + pts[i] * s,
        y: y + pts[i + 1] * s,
        dx: dx / len,
        dy: dy / len,
      });
    }
    const at = (d) => {
      const p = segments.find((v) => v.end >= d) || segments.at(-1);
      return [p.x + (d - p.end) * p.dx, p.y + (d - p.end) * p.dy];
    };
    for (let k = 0; k * 8 < length - 32; k++) {
      const t = length / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 16;
      const [cx, cy] = at(t);
      if (cx < 0 || cx > width || cy < 0 || cy > height) continue;
      const { lat, lon } = geographicPoint(3584 + (cx - x) / s / 64, 7936 + (cy - y) / s / 64);
      if (lat < 51.626 || lat > 51.71 || lon < 39.14 || lon > 39.24) continue;
      const candidates = formerNames(r.name, lat, lon);
      if (candidates?.length !== 1) continue;
      const label = candidates[0].before;
      if (names.has(label)) continue;
      const half = Math.max(modernWidth, ctx.measureText(label).width) / 2 + 3;
      if (t < half || length - t < half) continue;
      const [ax, ay] = at(t - half),
        [bx, by] = at(t + half);
      if (Math.hypot(bx - ax, by - ay) < half * 1.93) continue;
      const angle = Math.atan((by - ay) / (bx - ax)),
        cos = Math.cos(angle),
        sin = Math.sin(angle);
      // Check the thin strip occupied by the rotated text, not its bounding square.
      for (const offset of [0, 14, -14, 23, -23]) {
        const tx = cx - sin * offset,
          ty = cy + cos * offset;
        const cells = [];
        for (let v = -half; v <= half; v += 7) {
          const a = tx + v * cos,
            b = ty + v * sin;
          if (
            a < padding + 2 ||
            a > width - padding - 2 ||
            b < padding + 2 ||
            b > height - padding - 2 ||
            occupied.some(
              (box) =>
                a + padding > box[0] &&
                a - padding < box[2] &&
                b + padding > box[1] &&
                b - padding < box[3]
            )
          )
            break;
          cells.push([a - padding, b - padding, a + padding, b + padding]);
        }
        if (cells.length < Math.floor((half * 2) / 7) + 1) continue;
        occupied.push(...cells);
        names.add(label);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(angle);
        ctx.strokeText(label, 0, paired ? -7 : 0);
        ctx.fillText(label, 0, paired ? -7 : 0);
        if (paired) {
          modern.add(r.name);
          ctx.font = modernFont;
          ctx.fillStyle = '#655e51';
          ctx.strokeText(today, 0, 7);
          ctx.fillText(today, 0, 7);
        }
        ctx.restore();
        break;
      }
    }
  }
  ctx.restore();
  return modern;
}
