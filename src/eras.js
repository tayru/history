// The symbol and its name are shared by the canvas and the catalogue.
export const eras = {
  Имперский: {
    name: 'Империя',
    color: '#865600',
    soft: '#faedc8',
    shape: 'M-11 -7 L-5 -2 0 -10 5 -2 11 -7 8 4 H-8 Z M-8 6 H8 V9 H-8 Z',
  },
  Советский: {
    name: 'Советская эпоха',
    color: '#ac372b',
    soft: '#fae8df',
    shape: 'M0 -11 L3 -3.4 11 -3 4.7 2.1 6.7 10 0 5.5 -6.7 10 -4.7 2.1 -11 -3 -3 -3.4Z',
  },
};
export const neutral = '#756d5c';
export function mark(ctx, era, x, y, radius) {
  const item = eras[era];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius / 10, radius / 10);
  const glyph = item ? new Path2D(item.shape) : new Path2D();
  if (!item) glyph.arc(0, 0, 6.4, 0, Math.PI * 2);
  ctx.fillStyle = item?.color || neutral;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fffcf2';
  ctx.stroke(glyph);
  ctx.fill(glyph);
  ctx.restore();
}
export const leadPlaces = [
  ['3600047000', 'Каменный мост'],
  ['3630023000', 'Управление ЮВЖД', 46],
  ['3610021000', 'Памятник Петру I', 19],
  ['3640045000', 'Дом «Гармошка»'],
  ['3610026000', 'Гостиница «Бристоль»', 49],
  ['3630027000', 'Дом «Утюжок»'],
  ['3610016000', 'Памятник И. С. Никитину', 5],
  ['3610022000', 'Воронежский дворец', 32],
  ['3620001000', 'Синагога', 6],
  ['3610025000', 'Дом Тулиновых', 47],
];
export const featured = new Map(
  leadPlaces.map(([id, title, photo], rank) => [id, { title, photo, rank }])
);
