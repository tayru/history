import { geo } from './data';
export const paths = Array.from({ length: 9 }, () => new Path2D());
for (const [id, x, y, ...p] of geo.data) {
  const d = paths[id];
  d.moveTo(x, y);
  for (let i = 0; i < p.length; i += 2) d.lineTo(p[i], p[i + 1]);
}
export const streets = geo.labels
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
