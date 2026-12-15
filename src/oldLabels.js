import { geographicPoint } from './nearby.mjs';
import { formerNames } from './data';
import { streetKeyForMap } from './address.mjs';
import { streetView } from './streetLines.mjs';

// Keep names on the actual street, even if its midpoint is outside the viewport.
export function paintOldLabels(ctx, layer, occupied, width, height, paired = false, selected) {
  const { x, y, s, streets, historic, modern: singles } = layer;
  if (s * 64 < 3) return;
  const small = width < 500;
  const names = new Set();
  const displaced = new Map();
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
  // Replay accepted placements first. A collision can temporarily hide a name,
  // but must never slide it along the road or flip it to the other side.
  for (const [label, pin] of historic) {
    if (pin.callout) continue;
    if (!place(label, pin) && layer.zoomingIn) {
      // A marker may have split, or the text may now cross the viewport edge.
      // Let the normal placement pass find another visible part of this road.
      displaced.set(pin.road, { label, pin });
      historic.delete(label);
    } else if (paired) modern.add(pin.name);
  }
  // Nearby candidates on the same road come before unrelated segments at the
  // far end of a long street. Keep the historical boundary checks below.
  for (const road of displaced.keys()) draw([road], true);
  if (selected) {
    const priority = streetKeyForMap(selected.after);
    const first = [],
      rest = [];
    for (const r of streets) (streetKeyForMap(r.name) === priority ? first : rest).push(r);
    draw(first);
    if (
      !names.has(selected.before) &&
      (!historic.has(selected.before) || historic.get(selected.before).callout)
    )
      drawShortName();
    draw(rest);
  } else draw(streets);
  ctx.restore();
  return modern;

  function draw(ordered, retry = false) {
    for (const r of ordered) {
      if (!r.line || r.len * s < 48 || (paired && singles.has(r.name))) continue;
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
      const previous = retry ? displaced.get(r) : null;
      const center = previous ? previous.pin.distance * s : length / 2;
      const step = retry ? 8 : 16;
      for (let k = 0; retry ? k <= 16 : k * 8 < length - 32; k++) {
        const t = center + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step;
        if (t < 0 || t > length) continue;
        const [cx, cy] = at(t);
        if (cx < 0 || cx > width || cy < 0 || cy > height) continue;
        const { lat, lon } = geographicPoint(3584 + (cx - x) / s / 64, 7936 + (cy - y) / s / 64);
        if (lat < 51.626 || lat > 51.714 || lon < 39.14 || lon > 39.25) continue;
        const candidates = formerNames(r.name, lat, lon);
        if (candidates?.length !== 1) continue;
        const label = candidates[0].before;
        if (historic.has(label) || (retry && label !== previous.label)) continue;
        const half = Math.max(modernWidth, ctx.measureText(label).width) / 2 + 3;
        if (t < half || length - t < half) continue;
        const [ax, ay] = at(t - half),
          [bx, by] = at(t + half);
        if (Math.hypot(bx - ax, by - ay) < half * 1.93) continue;
        const angle = Math.atan((by - ay) / (bx - ax));
        // Check the thin strip occupied by the rotated text, not its bounding square.
        for (const offset of [0, 14, -14, 23, -23]) {
          const pin = {
            x: (cx - x) / s,
            y: (cy - y) / s,
            offset,
            angle,
            half,
            today,
            name: r.name,
            road: r,
            distance: t / s,
          };
          if (place(label, pin)) {
            historic.set(label, pin);
            if (retry) return;
            break;
          }
        }
      }
    }
  }
  function place(label, pin) {
    const { angle, half, today } = pin;
    const cos = Math.cos(angle),
      sin = Math.sin(angle),
      tx = x + pin.x * s - sin * pin.offset,
      ty = y + pin.y * s + cos * pin.offset;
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
            a + padding > box[0] && a - padding < box[2] && b + padding > box[1] && b - padding < box[3]
        )
      )
        return false;
      cells.push([a - padding, b - padding, a + padding, b + padding]);
    }
    occupied.push(...cells);
    names.add(label);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(angle);
    ctx.strokeText(label, 0, paired ? -7 : 0);
    ctx.fillText(label, 0, paired ? -7 : 0);
    if (paired) {
      modern.add(pin.name);
      ctx.font = modernFont;
      ctx.fillStyle = '#655e51';
      ctx.strokeText(today, 0, 7);
      ctx.fillText(today, 0, 7);
    }
    ctx.restore();
    return true;
  }
  // Give short lanes room for a callout before placing neighbouring labels.
  function drawShortName() {
    const point = streetView(selected.paths);
    const ax = x + (point.X - 3584) * 64 * s;
    const ay = y + (point.Y - 7936) * 64 * s;
    const half = ctx.measureText(selected.before).width / 2 + 5;
    if (ax >= 0 && ax <= width && ay >= 0 && ay <= height) {
      const saved = historic.get(selected.before);
      const tx = saved ? x + saved.x * s : Math.min(width - half - 6, Math.max(half + 6, ax));
      for (const delta of saved ? [saved.delta] : [-22, 22, -42, 42, -64, 64, -86, 86]) {
        const ty = ay + delta;
        if (
          ty < 14 ||
          ty > height - 14 ||
          occupied.some(([l, t, r, b]) => tx + half > l && tx - half < r && ty + 11 > t && ty - 11 < b)
        )
          continue;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(tx, ty);
        ctx.strokeStyle = '#792234';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        ctx.strokeText(selected.before, tx, ty);
        ctx.fillText(selected.before, tx, ty);
        occupied.push([tx - half, ty - 11, tx + half, ty + 11]);
        names.add(selected.before);
        historic.set(selected.before, { callout: true, x: (tx - x) / s, y: (ty - y) / s, delta });
        break;
      }
    }
  }
}
