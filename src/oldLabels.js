import { geographicPoint } from './nearby.mjs';
import { formerNames } from './data';

// Keep names on the actual street, even if its midpoint is outside the viewport.
export function paintOldLabels(ctx, layer, occupied, width, height) {
  const { x, y, s, streets } = layer;
  if (s * 64 < 3) return;
  const small = width < 500;
  const names = new Set();
  ctx.save();
  ctx.font = small ? 'bold 13px Georgia, serif' : 'bold 15px Georgia, serif';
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
      const half = ctx.measureText(label).width / 2 + 3;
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
            a < 10 ||
            a > width - 10 ||
            b < 10 ||
            b > height - 10 ||
            occupied.some((box) => a + 8 > box[0] && a - 8 < box[2] && b + 8 > box[1] && b - 8 < box[3])
          )
            break;
          cells.push([a - 8, b - 8, a + 8, b + 8]);
        }
        if (cells.length < Math.floor((half * 2) / 7) + 1) continue;
        occupied.push(...cells);
        names.add(label);
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(angle);
        ctx.strokeText(label, 0, 0);
        ctx.fillText(label, 0, 0);
        ctx.restore();
        break;
      }
    }
  }
  ctx.restore();
}
