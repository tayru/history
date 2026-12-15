import { oldNamesIndex } from './address.mjs';
import { geographicPoint } from './nearby.mjs';

// Keep the geometry in the same units as the city map. Split long segments at
// short intervals so two different historic streets can share a modern road.
export function streetLines(rows, labels) {
  const former = oldNamesIndex(rows);
  const lines = rows.map(() => []);
  const index = new Map(rows.map((row, i) => [row, i]));
  for (const [name, type, points] of labels) {
    if (type === 'place' || !former(name)) continue;
    let active, path;
    for (let i = 2; i < points.length; i += 2) {
      const x = points[i - 2],
        y = points[i - 1];
      const dx = points[i] - x,
        dy = points[i + 1] - y;
      const steps = Math.ceil(Math.hypot(dx, dy) / 32);
      for (let j = 0; j < steps; j++) {
        const t = (j + 0.5) / steps;
        const { lat, lon } = geographicPoint(3584 + (x + t * dx) / 64, 7936 + (y + t * dy) / 64);
        const matches = former(name, lat, lon);
        if (matches.length > 1) throw Error('Пересечение участков: ' + name);
        const row = matches[0];
        if (!row) {
          active = null;
          continue;
        }
        const continuing = active === row && j > 0;
        if (active !== row) {
          active = row;
          path = [Math.round(x + (j * dx) / steps), Math.round(y + (j * dy) / steps)];
          lines[index.get(row)].push(path);
        }
        if (continuing) path.length -= 2;
        path.push(Math.round(x + ((j + 1) * dx) / steps), Math.round(y + ((j + 1) * dy) / steps));
      }
    }
  }
  return lines;
}

export function streetView(paths) {
  let length = 0,
    line;
  for (const path of paths) {
    let size = 0;
    for (let i = 2; i < path.length; i += 2)
      size += Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]);
    if (size > length) {
      length = size;
      line = path;
    }
  }
  if (!line) return null;
  let offset = length / 2;
  for (let i = 2; i < line.length; i += 2) {
    const dx = line[i] - line[i - 2],
      dy = line[i + 1] - line[i - 1],
      step = Math.hypot(dx, dy);
    if (step && offset <= step)
      return {
        X: 3584 + (line[i - 2] + (dx * offset) / step) / 64,
        Y: 7936 + (line[i - 1] + (dy * offset) / step) / 64,
        S: 18,
      };
    offset -= step;
  }
}
