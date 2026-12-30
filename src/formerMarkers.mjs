// Both the map canvas and the filter legend use these 24 × 24 paths.
export const formerTypes = [
  {
    kind: 'Упразднение', label: 'Сняты с учёта', color: '#963d33',
    hint: 'Есть решение об упразднении',
    body: 'M12 1a11 11 0 1 1 0 22 11 11 0 1 1 0-22',
    mark: 'M8.5 8.5l7 7m0-7-7 7',
  },
  {
    kind: 'Исчезнувшее поселение', label: 'Исчезли', color: '#955800',
    hint: 'По рассказам и публикациям. Дата упразднения неизвестна',
    body: 'M12 0 24 12 12 24 0 12Z',
    mark: 'M12 9a3 3 0 1 1 0 6 3 3 0 1 1 0-6',
  },
  {
    kind: 'Присоединение', label: 'Присоединены', color: '#00686b',
    hint: 'Вошли в другое село, посёлок или город',
    body: 'M5 2h14q3 0 3 3v14q0 3-3 3H5q-3 0-3-3V5q0-3 3-3Z',
    mark: 'M10 8H8a4 4 0 1 0 0 8h2m4-8h2a4 4 0 1 1 0 8h-2M9 12h6',
  },
];
export const formerType = new Map(formerTypes.map(type => [type.kind, type]));
const shapes = new Map();

export function paintFormer(ctx, row, x, y, count = 1) {
  const style = formerType.get(row.kind);
  if (!shapes.has(style)) shapes.set(style, [new Path2D(style.body), new Path2D(style.mark)]);
  const [body, mark] = shapes.get(style);
  ctx.save();
  ctx.translate(x, y);
  if (count > 1) {
    const scale = (row.kind === 'Исчезнувшее поселение' ? 1.36 : 1.19) + (count > 99 ? 0.21 : 0);
    ctx.scale(scale, scale);
  }
  ctx.translate(-12, -12);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3.5;
  ctx.stroke(body);
  ctx.fillStyle = style.color;
  ctx.fill(body);
  ctx.lineWidth = 2.2;
  if (count === 1) ctx.stroke(mark);
  else {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold ' + (count > 99 ? 8 : 10) + 'px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(count, 12, 12.5);
  }
  ctx.restore();
}
